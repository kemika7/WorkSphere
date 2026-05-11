"""One-time-passcode generation, hashing, send, and verification.

OTPs are stored hashed (sha256 + JWT_SECRET pepper). Each ``purpose`` (e.g.
``register``, ``password_reset``, ``2fa``) is scoped independently. Sending is
abstracted: when SMTP isn't configured we log to stdout so dev still works.
"""
import asyncio
import hashlib
import hmac
import logging
import secrets
from datetime import datetime, timedelta, timezone
from email.mime.text import MIMEText

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.models.otp_code import OtpCode
from app.models.user import User

log = logging.getLogger("worksphere.otp")


def _now() -> datetime:
    return datetime.now(timezone.utc)


def generate_code() -> str:
    n = settings.otp_length
    upper = 10**n
    return str(secrets.randbelow(upper)).zfill(n)


def _hash_code(code: str) -> str:
    # HMAC with JWT secret as pepper — cheap and constant-time-comparable.
    return hmac.new(
        settings.jwt_secret.encode("utf-8"),
        code.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()


async def issue_otp(
    db: AsyncSession,
    *,
    user: User,
    purpose: str,
) -> OtpCode:
    """Invalidate any active OTPs for this purpose and issue a fresh one."""
    await db.execute(
        update(OtpCode)
        .where(
            OtpCode.user_id == user.id,
            OtpCode.purpose == purpose,
            OtpCode.verified.is_(False),
        )
        .values(verified=True)
    )

    code = generate_code()
    row = OtpCode(
        user_id=user.id,
        purpose=purpose,
        code_hash=_hash_code(code),
        expires_at=_now() + timedelta(minutes=settings.otp_ttl_minutes),
    )
    db.add(row)
    await db.flush()
    await _deliver(user.email, purpose, code)
    return row


async def can_resend(db: AsyncSession, user_id: str, purpose: str) -> bool:
    """Return ``False`` if the most recent OTP is within cooldown."""
    row = (
        await db.execute(
            select(OtpCode)
            .where(OtpCode.user_id == user_id, OtpCode.purpose == purpose)
            .order_by(OtpCode.created_at.desc())
            .limit(1)
        )
    ).scalar_one_or_none()
    if not row:
        return True
    cooldown = timedelta(seconds=settings.otp_resend_cooldown_seconds)
    return _now() - row.created_at >= cooldown


async def verify_otp(
    db: AsyncSession,
    *,
    user_id: str,
    purpose: str,
    code: str,
) -> bool:
    """Returns True on success; increments attempt counter on failure."""
    row = (
        await db.execute(
            select(OtpCode)
            .where(
                OtpCode.user_id == user_id,
                OtpCode.purpose == purpose,
                OtpCode.verified.is_(False),
            )
            .order_by(OtpCode.created_at.desc())
            .limit(1)
        )
    ).scalar_one_or_none()
    if not row:
        return False
    if row.expires_at < _now():
        return False
    if row.attempts >= settings.otp_max_attempts:
        return False

    if not hmac.compare_digest(row.code_hash, _hash_code(code)):
        row.attempts += 1
        return False

    row.verified = True
    return True


# ─── delivery ────────────────────────────────────────────────────────────────


async def _deliver(email: str, purpose: str, code: str) -> None:
    if not settings.smtp_host:
        log.warning("OTP[%s] for %s: %s", purpose, email, code)
        return
    # SMTP is blocking; run in a thread so we don't stall the event loop.
    await asyncio.to_thread(_smtp_send, email, purpose, code)


def _smtp_send(email: str, purpose: str, code: str) -> None:
    import smtplib

    subject_map = {
        "register": "Verify your WorkSphere account",
        "password_reset": "Reset your WorkSphere password",
        "2fa": "Your WorkSphere sign-in code",
    }
    subject = subject_map.get(purpose, "Your WorkSphere code")
    body = (
        f"Your code is {code}\n\nIt expires in "
        f"{settings.otp_ttl_minutes} minutes."
    )
    msg = MIMEText(body)
    msg["Subject"] = subject
    msg["From"] = settings.smtp_from
    msg["To"] = email

    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as s:
            s.starttls()
            if settings.smtp_username:
                s.login(settings.smtp_username, settings.smtp_password)
            s.sendmail(settings.smtp_from, [email], msg.as_string())
    except Exception:
        log.exception("SMTP delivery failed for %s", email)
