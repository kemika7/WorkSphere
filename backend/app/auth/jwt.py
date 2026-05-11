"""JWT helpers.

We embed extra claims (email, role) into the access token so RBAC checks can
short-circuit a DB lookup; the source of truth is still ``users.role`` in the
database, validated on every request through ``get_current_user``.
"""
from datetime import datetime, timedelta, timezone
from typing import Any

from jose import jwt

from app.config import settings


def _encode(payload: dict[str, Any], expires_delta: timedelta) -> str:
    to_encode = payload.copy()
    expire = datetime.now(timezone.utc) + expires_delta
    to_encode["exp"] = expire
    return jwt.encode(to_encode, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def create_access_token(
    user_id: str,
    *,
    email: str | None = None,
    role: str | None = None,
    session_id: str | None = None,
) -> str:
    payload: dict[str, Any] = {"sub": user_id, "type": "access"}
    if email:
        payload["email"] = email
    if role:
        payload["role"] = role
    if session_id:
        payload["sid"] = session_id
    return _encode(payload, timedelta(minutes=settings.access_token_expire_minutes))


def create_refresh_token(user_id: str, *, session_id: str) -> str:
    return _encode(
        {"sub": user_id, "type": "refresh", "sid": session_id},
        timedelta(days=settings.refresh_token_expire_days),
    )


def create_state_token(provider: str, link_user_id: str | None = None) -> str:
    return _encode(
        {
            "type": "oauth_state",
            "provider": provider,
            "link_user_id": link_user_id,
        },
        timedelta(minutes=10),
    )


def create_otp_session_token(user_id: str, purpose: str) -> str:
    """Short-lived token returned after OTP verification (e.g. for password reset)."""
    return _encode(
        {"sub": user_id, "type": "otp_session", "purpose": purpose},
        timedelta(minutes=15),
    )


def decode_token(token: str) -> dict[str, Any]:
    return jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
