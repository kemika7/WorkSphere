"""Authentication, OAuth, OTP, password reset, and session management.

The flow is intentionally explicit: every state change (login attempt, OTP
verify, refresh-token rotation, session revoke) writes a row so we can audit
and revoke without trusting the JWT alone.
"""
import logging
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import RedirectResponse
from jose import JWTError
from sqlalchemy import func, select

from app.auth.email_validation import normalize_email
from app.auth.jwt import (
    create_access_token,
    create_otp_session_token,
    create_refresh_token,
    create_state_token,
    decode_token,
)
from app.auth.password import hash_password, validate_password_strength, verify_password
from app.auth.rate_limit import rate_limit
from app.config import settings

log = logging.getLogger("worksphere.auth")
from app.deps import CurrentUser, DbSession, get_current_user, oauth2_scheme
from app.integrations.github import GitHubError, github
from app.integrations.google import GoogleError, google
from app.models.social_account import SocialAccount
from app.models.user import User
from app.schemas.auth import (
    AuthResponse,
    ForgotPasswordIn,
    LoginIn,
    LogoutIn,
    OtpSendIn,
    OtpVerifyIn,
    OtpVerifyResponse,
    RefreshIn,
    RegisterIn,
    ResetPasswordIn,
    SessionOut,
    TokenPair,
)
from app.schemas.user import UserOut
from app.services import otp as otp_service
from app.services import sessions as session_service
from app.services.workspaces import create_personal_workspace

router = APIRouter(prefix="/auth", tags=["auth"])


# ─── shared helpers ──────────────────────────────────────────────────────────


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _github_redirect_uri(request: Request) -> str:
    return str(request.url_for("github_callback"))


def _google_redirect_uri(request: Request) -> str:
    return str(request.url_for("google_callback"))


def _ua(request: Request) -> str | None:
    return request.headers.get("user-agent")


def _ip(request: Request) -> str | None:
    fwd = request.headers.get("x-forwarded-for")
    if fwd:
        return fwd.split(",")[0].strip()
    return request.client.host if request.client else None


async def _issue_token_pair(
    db: DbSession, request: Request, user: User
) -> TokenPair:
    """Best-effort session issuance.

    Falls back to plain JWT tokens (no session row) if the refresh_tokens
    table isn't present yet — that way a missing migration doesn't take down
    login. The user can still authenticate; rotation/logout will degrade
    gracefully until the migration runs.
    """
    try:
        access, refresh, sid = await session_service.issue_session(
            db, user, user_agent=_ua(request), ip=_ip(request)
        )
        return TokenPair(access_token=access, refresh_token=refresh, session_id=sid)
    except Exception:  # pragma: no cover - safety net
        log.exception("session issuance failed; falling back to plain JWT")
        await db.rollback()
        access = create_access_token(user.id, email=user.email, role=user.role)
        refresh = create_refresh_token(user.id, session_id="legacy")
        return TokenPair(access_token=access, refresh_token=refresh, session_id=None)


# ─── register / login / refresh / me / logout ────────────────────────────────


@router.post(
    "/register",
    response_model=AuthResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit(scope="register", limit=10, window_seconds=600))],
)
async def register(
    payload: RegisterIn, request: Request, db: DbSession
) -> AuthResponse:
    existing = (
        await db.execute(select(User).where(User.email == payload.email))
    ).scalar_one_or_none()
    if existing:
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already registered")

    user = User(
        email=payload.email,
        password_hash=hash_password(payload.password),
        name=payload.name,
    )
    db.add(user)
    await db.flush()
    await create_personal_workspace(db, user)

    # Kick off email verification — non-fatal if delivery fails.
    try:
        await otp_service.issue_otp(db, user=user, purpose="register")
    except Exception:
        pass

    tokens = await _issue_token_pair(db, request, user)
    await db.commit()
    await db.refresh(user)
    return AuthResponse(user=UserOut.model_validate(user), tokens=tokens)


@router.post(
    "/login",
    response_model=AuthResponse,
    dependencies=[Depends(rate_limit(scope="login", limit=20, window_seconds=60))],
)
async def login(
    payload: LoginIn, request: Request, db: DbSession
) -> AuthResponse:
    # Case-insensitive lookup so "Demo@worksphere.dev" matches "demo@worksphere.dev".
    user = (
        await db.execute(
            select(User).where(func.lower(User.email) == payload.email.lower())
        )
    ).scalar_one_or_none()
    if not user or not user.password_hash:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid credentials")

    # Lockout check — guarded so missing column doesn't break login.
    try:
        if user.locked_until and user.locked_until > _now():
            raise HTTPException(
                status.HTTP_423_LOCKED,
                "Account temporarily locked due to repeated failed sign-ins",
            )
    except HTTPException:
        raise
    except Exception:
        log.warning("locked_until check skipped (column missing?)", exc_info=True)

    if not verify_password(payload.password, user.password_hash):
        try:
            user.failed_login_count = (user.failed_login_count or 0) + 1
            if user.failed_login_count >= settings.login_max_failures:
                user.locked_until = _now() + timedelta(
                    minutes=settings.login_lockout_minutes
                )
                user.failed_login_count = 0
            await db.commit()
        except Exception:
            await db.rollback()
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid credentials")

    try:
        user.failed_login_count = 0
        user.locked_until = None
    except Exception:
        log.warning("failed_login_count reset skipped (column missing?)", exc_info=True)

    tokens = await _issue_token_pair(db, request, user)
    try:
        await db.commit()
    except Exception:
        await db.rollback()
    return AuthResponse(user=UserOut.model_validate(user), tokens=tokens)


@router.post("/refresh", response_model=TokenPair)
async def refresh(
    payload: RefreshIn, request: Request, db: DbSession
) -> TokenPair:
    try:
        data = decode_token(payload.refresh_token)
    except JWTError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid refresh token")
    if data.get("type") != "refresh":
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid refresh token")
    user = (
        await db.execute(select(User).where(User.id == data.get("sub")))
    ).scalar_one_or_none()
    if not user:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "User not found")
    try:
        access, new_refresh, sid = await session_service.rotate_refresh_token(
            db,
            user=user,
            old_token=payload.refresh_token,
            user_agent=_ua(request),
            ip=_ip(request),
        )
    except ValueError as e:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, str(e))
    await db.commit()
    return TokenPair(access_token=access, refresh_token=new_refresh, session_id=sid)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(
    payload: LogoutIn, current: CurrentUser, db: DbSession
) -> None:
    if payload.all_devices:
        await session_service.revoke_all_sessions(db, current.id)
    elif payload.refresh_token:
        await session_service.revoke_refresh_token(db, payload.refresh_token)
    await db.commit()


@router.get("/me", response_model=UserOut)
async def me(current: CurrentUser) -> UserOut:
    return UserOut.model_validate(current)


# ─── sessions ────────────────────────────────────────────────────────────────


@router.get("/sessions", response_model=list[SessionOut])
async def list_sessions(
    current: CurrentUser,
    db: DbSession,
    token: str | None = Depends(oauth2_scheme),
) -> list[SessionOut]:
    sid_self: str | None = None
    if token:
        try:
            sid_self = decode_token(token).get("sid")
        except JWTError:
            sid_self = None
    rows = await session_service.list_active_sessions(db, current.id)
    return [
        SessionOut(
            session_id=r["session_id"],
            user_agent=r["user_agent"],
            ip=r["ip"],
            created_at=r["created_at"],
            expires_at=r["expires_at"],
            current=r["session_id"] == sid_self,
        )
        for r in rows
    ]


@router.delete("/sessions/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_session(
    session_id: str, current: CurrentUser, db: DbSession
) -> None:
    n = await session_service.revoke_session(db, current.id, session_id)
    await db.commit()
    if not n:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Session not found")


# ─── OTP ─────────────────────────────────────────────────────────────────────


@router.post(
    "/send-otp",
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(rate_limit(scope="otp_send", limit=5, window_seconds=60))],
)
async def send_otp(payload: OtpSendIn, db: DbSession) -> dict[str, str]:
    user = (
        await db.execute(select(User).where(User.email == payload.email))
    ).scalar_one_or_none()
    # Always return the same shape to avoid email-enumeration leaks.
    if user:
        if not await otp_service.can_resend(db, user.id, payload.purpose):
            raise HTTPException(
                status.HTTP_429_TOO_MANY_REQUESTS,
                "Please wait before requesting another code",
            )
        await otp_service.issue_otp(db, user=user, purpose=payload.purpose)
        await db.commit()
    return {"status": "sent"}


@router.post("/verify-otp", response_model=OtpVerifyResponse)
async def verify_otp(
    payload: OtpVerifyIn, request: Request, db: DbSession
) -> OtpVerifyResponse:
    user = (
        await db.execute(select(User).where(User.email == payload.email))
    ).scalar_one_or_none()
    if not user:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid code")

    ok = await otp_service.verify_otp(
        db, user_id=user.id, purpose=payload.purpose, code=payload.code
    )
    if not ok:
        await db.commit()
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid or expired code")

    result = OtpVerifyResponse(verified=True)
    if payload.purpose == "register":
        user.email_verified = True
        tokens = await _issue_token_pair(db, request, user)
        result.tokens = tokens
        result.user = UserOut.model_validate(user)
    elif payload.purpose == "password_reset":
        result.reset_token = create_otp_session_token(user.id, "password_reset")
    elif payload.purpose == "2fa":
        tokens = await _issue_token_pair(db, request, user)
        result.tokens = tokens
        result.user = UserOut.model_validate(user)

    await db.commit()
    return result


@router.post(
    "/resend-otp",
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(rate_limit(scope="otp_resend", limit=3, window_seconds=60))],
)
async def resend_otp(payload: OtpSendIn, db: DbSession) -> dict[str, str]:
    user = (
        await db.execute(select(User).where(User.email == payload.email))
    ).scalar_one_or_none()
    if user:
        if not await otp_service.can_resend(db, user.id, payload.purpose):
            raise HTTPException(
                status.HTTP_429_TOO_MANY_REQUESTS,
                "Please wait before requesting another code",
            )
        await otp_service.issue_otp(db, user=user, purpose=payload.purpose)
        await db.commit()
    return {"status": "sent"}


# ─── password reset ──────────────────────────────────────────────────────────


@router.post(
    "/forgot-password",
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(rate_limit(scope="forgot", limit=5, window_seconds=600))],
)
async def forgot_password(payload: ForgotPasswordIn, db: DbSession) -> dict[str, str]:
    user = (
        await db.execute(select(User).where(User.email == payload.email))
    ).scalar_one_or_none()
    if user:
        try:
            await otp_service.issue_otp(db, user=user, purpose="password_reset")
            await db.commit()
        except Exception:
            await db.rollback()
    return {"status": "sent"}


@router.post("/reset-password", status_code=status.HTTP_204_NO_CONTENT)
async def reset_password(payload: ResetPasswordIn, db: DbSession) -> None:
    try:
        data = decode_token(payload.reset_token)
    except JWTError:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid or expired token")
    if data.get("type") != "otp_session" or data.get("purpose") != "password_reset":
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid reset token")

    try:
        validate_password_strength(payload.new_password)
    except ValueError as e:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(e))

    user = (
        await db.execute(select(User).where(User.id == data.get("sub")))
    ).scalar_one_or_none()
    if not user:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "User not found")
    if user.password_hash and verify_password(payload.new_password, user.password_hash):
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, "New password must differ from current"
        )
    user.password_hash = hash_password(payload.new_password)
    user.failed_login_count = 0
    user.locked_until = None
    # Revoke other sessions — a forgotten password is a sign something is off.
    await session_service.revoke_all_sessions(db, user.id)
    await db.commit()


# ─── GitHub OAuth (existing flow) ────────────────────────────────────────────


@router.get("/github/start")
async def github_start(
    request: Request,
    db: DbSession,
    link: bool = False,
    token: str | None = None,
) -> dict[str, str]:
    if not github.configured:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "GitHub OAuth is not configured on this server.",
        )

    link_user_id: str | None = None
    if link:
        bearer = token or await oauth2_scheme(request)
        if not bearer:
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Missing token for link flow")
        current = await get_current_user(bearer, db)
        link_user_id = current.id

    state = create_state_token("github", link_user_id=link_user_id)
    url = github.authorize_url(state, _github_redirect_uri(request))
    return {"url": url}


@router.get("/github/callback", name="github_callback")
async def github_callback(
    request: Request,
    db: DbSession,
    code: str | None = None,
    state: str | None = None,
    error: str | None = None,
) -> RedirectResponse:
    front = settings.frontend_url.rstrip("/")

    if error or not code or not state:
        return RedirectResponse(
            f"{front}/auth/callback?error={error or 'oauth_failed'}",
            status_code=status.HTTP_302_FOUND,
        )

    try:
        payload = decode_token(state)
        if payload.get("type") != "oauth_state" or payload.get("provider") != "github":
            raise JWTError("invalid state")
    except JWTError:
        return RedirectResponse(
            f"{front}/auth/callback?error=invalid_state", status_code=status.HTTP_302_FOUND
        )

    try:
        access_token = await github.exchange_code(code, _github_redirect_uri(request))
        profile = await github.fetch_profile(access_token)
    except (GitHubError, httpx.HTTPError) as e:
        return RedirectResponse(
            f"{front}/auth/callback?error=github_api&detail={str(e)[:80]}",
            status_code=status.HTTP_302_FOUND,
        )

    provider_user_id = str(profile["id"])
    handle = profile.get("login")
    email = profile.get("__resolved_email")
    name = profile.get("name") or handle or "GitHub User"
    avatar_url = profile.get("avatar_url")
    link_user_id: str | None = payload.get("link_user_id")

    user = await _resolve_or_create_user(
        db,
        provider="github",
        link_user_id=link_user_id,
        provider_user_id=provider_user_id,
        email=email,
        name=name,
        avatar_url=avatar_url,
        fallback_email=f"{provider_user_id}@users.noreply.github.com",
    )

    await _upsert_social_account(
        db,
        provider="github",
        user_id=user.id,
        provider_user_id=provider_user_id,
        handle=handle,
        access_token=access_token,
    )
    tokens = await _issue_token_pair(db, request, user)
    await db.commit()

    qs = urlencode(
        {
            "token": tokens.access_token,
            "refresh": tokens.refresh_token,
            "sid": tokens.session_id or "",
        }
    )
    return RedirectResponse(f"{front}/auth/callback?{qs}", status_code=status.HTTP_302_FOUND)


# ─── Google OAuth ────────────────────────────────────────────────────────────


@router.get("/google/start")
async def google_start(
    request: Request,
    db: DbSession,
    link: bool = False,
    token: str | None = None,
) -> dict[str, str]:
    if not google.configured:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Google OAuth is not configured on this server.",
        )

    link_user_id: str | None = None
    if link:
        bearer = token or await oauth2_scheme(request)
        if not bearer:
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Missing token for link flow")
        current = await get_current_user(bearer, db)
        link_user_id = current.id

    state = create_state_token("google", link_user_id=link_user_id)
    url = google.authorize_url(state, _google_redirect_uri(request))
    return {"url": url}


@router.get("/google/callback", name="google_callback")
async def google_callback(
    request: Request,
    db: DbSession,
    code: str | None = None,
    state: str | None = None,
    error: str | None = None,
) -> RedirectResponse:
    front = settings.frontend_url.rstrip("/")

    if error or not code or not state:
        return RedirectResponse(
            f"{front}/auth/callback?error={error or 'oauth_failed'}",
            status_code=status.HTTP_302_FOUND,
        )

    try:
        payload = decode_token(state)
        if payload.get("type") != "oauth_state" or payload.get("provider") != "google":
            raise JWTError("invalid state")
    except JWTError:
        return RedirectResponse(
            f"{front}/auth/callback?error=invalid_state", status_code=status.HTTP_302_FOUND
        )

    try:
        tokens_body = await google.exchange_code(code, _google_redirect_uri(request))
        profile = await google.fetch_profile(tokens_body["access_token"])
    except (GoogleError, httpx.HTTPError) as e:
        return RedirectResponse(
            f"{front}/auth/callback?error=google_api&detail={str(e)[:80]}",
            status_code=status.HTTP_302_FOUND,
        )

    provider_user_id = str(profile.get("sub"))
    raw_email = profile.get("email")
    email = normalize_email(raw_email) if raw_email else None
    name = profile.get("name") or (email.split("@")[0] if email else "Google User")
    avatar_url = profile.get("picture")
    email_verified = bool(profile.get("email_verified"))
    link_user_id: str | None = payload.get("link_user_id")

    user = await _resolve_or_create_user(
        db,
        provider="google",
        link_user_id=link_user_id,
        provider_user_id=provider_user_id,
        email=email,
        name=name,
        avatar_url=avatar_url,
        fallback_email=f"{provider_user_id}@users.noreply.google.com",
        mark_email_verified=email_verified,
    )

    await _upsert_social_account(
        db,
        provider="google",
        user_id=user.id,
        provider_user_id=provider_user_id,
        handle=email,
        access_token=tokens_body.get("access_token"),
        refresh_token=tokens_body.get("refresh_token"),
    )
    tokens = await _issue_token_pair(db, request, user)
    await db.commit()

    qs = urlencode(
        {
            "token": tokens.access_token,
            "refresh": tokens.refresh_token,
            "sid": tokens.session_id or "",
        }
    )
    return RedirectResponse(f"{front}/auth/callback?{qs}", status_code=status.HTTP_302_FOUND)


# ─── OAuth resolution helpers ────────────────────────────────────────────────


async def _resolve_or_create_user(
    db: DbSession,
    *,
    provider: str,
    link_user_id: str | None,
    provider_user_id: str,
    email: str | None,
    name: str,
    avatar_url: str | None,
    fallback_email: str,
    mark_email_verified: bool = False,
) -> User:
    if link_user_id:
        user = (
            await db.execute(select(User).where(User.id == link_user_id))
        ).scalar_one_or_none()
        if not user:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Linking user not found")
        if avatar_url and not user.avatar_url:
            user.avatar_url = avatar_url
        if mark_email_verified:
            user.email_verified = True
        return user

    existing_link = (
        await db.execute(
            select(SocialAccount).where(
                SocialAccount.provider == provider,
                SocialAccount.provider_user_id == provider_user_id,
            )
        )
    ).scalar_one_or_none()
    if existing_link:
        user = (
            await db.execute(select(User).where(User.id == existing_link.user_id))
        ).scalar_one_or_none()
        if user:
            return user

    if email:
        existing = (
            await db.execute(select(User).where(User.email == email))
        ).scalar_one_or_none()
        if existing:
            if avatar_url and not existing.avatar_url:
                existing.avatar_url = avatar_url
            if mark_email_verified:
                existing.email_verified = True
            return existing

    user = User(
        email=email or fallback_email,
        password_hash=None,
        name=name,
        avatar_url=avatar_url,
        role="member",
        email_verified=mark_email_verified,
    )
    db.add(user)
    await db.flush()
    await create_personal_workspace(db, user)
    return user


async def _upsert_social_account(
    db: DbSession,
    *,
    provider: str,
    user_id: str,
    provider_user_id: str,
    handle: str | None,
    access_token: str | None,
    refresh_token: str | None = None,
) -> None:
    existing = (
        await db.execute(
            select(SocialAccount).where(
                SocialAccount.provider == provider,
                SocialAccount.provider_user_id == provider_user_id,
            )
        )
    ).scalar_one_or_none()
    if existing:
        existing.user_id = user_id
        existing.handle = handle
        if access_token:
            existing.access_token = access_token
        if refresh_token:
            existing.refresh_token = refresh_token
        return
    db.add(
        SocialAccount(
            user_id=user_id,
            provider=provider,
            provider_user_id=provider_user_id,
            handle=handle,
            access_token=access_token,
            refresh_token=refresh_token,
        )
    )
