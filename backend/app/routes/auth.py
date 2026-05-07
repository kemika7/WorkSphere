from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, HTTPException, Request, status
from fastapi.responses import RedirectResponse
from jose import JWTError
from sqlalchemy import select

from app.auth.jwt import (
    create_access_token,
    create_refresh_token,
    create_state_token,
    decode_token,
)
from app.auth.password import hash_password, verify_password
from app.config import settings
from app.deps import CurrentUser, DbSession, get_current_user, oauth2_scheme
from app.integrations.github import GitHubError, github
from app.models.social_account import SocialAccount
from app.models.user import User
from app.schemas.auth import AuthResponse, LoginIn, RefreshIn, RegisterIn, TokenPair
from app.schemas.user import UserOut
from app.services.workspaces import create_personal_workspace

router = APIRouter(prefix="/auth", tags=["auth"])


def _github_redirect_uri(request: Request) -> str:
    return str(request.url_for("github_callback"))


def _tokens_for(user_id: str) -> TokenPair:
    return TokenPair(
        access_token=create_access_token(user_id),
        refresh_token=create_refresh_token(user_id),
    )


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
async def register(payload: RegisterIn, db: DbSession) -> AuthResponse:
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
    await db.commit()
    await db.refresh(user)
    return AuthResponse(user=UserOut.model_validate(user), tokens=_tokens_for(user.id))


@router.post("/login", response_model=AuthResponse)
async def login(payload: LoginIn, db: DbSession) -> AuthResponse:
    user = (
        await db.execute(select(User).where(User.email == payload.email))
    ).scalar_one_or_none()
    if not user or not user.password_hash or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid credentials")
    return AuthResponse(user=UserOut.model_validate(user), tokens=_tokens_for(user.id))


@router.post("/refresh", response_model=TokenPair)
async def refresh(payload: RefreshIn, db: DbSession) -> TokenPair:
    try:
        data = decode_token(payload.refresh_token)
    except JWTError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid refresh token")
    if data.get("type") != "refresh":
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid refresh token")
    user_id = data.get("sub")
    user = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if not user:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "User not found")
    return _tokens_for(user.id)


@router.get("/me", response_model=UserOut)
async def me(current: CurrentUser) -> UserOut:
    return UserOut.model_validate(current)


# ──────────────────────────── GitHub OAuth ────────────────────────────


@router.get("/github/start")
async def github_start(
    request: Request,
    db: DbSession,
    link: bool = False,
    token: str | None = None,
) -> dict[str, str]:
    """Returns the GitHub authorize URL.

    If `link=true` and a valid bearer token is supplied (?token= or Authorization),
    the resulting connection is attached to that user. Otherwise the callback
    will sign in (or create) a user from the GitHub profile.
    """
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
        link_user_id=link_user_id,
        provider_user_id=provider_user_id,
        email=email,
        name=name,
        avatar_url=avatar_url,
    )

    await _upsert_social_account(
        db,
        user_id=user.id,
        provider_user_id=provider_user_id,
        handle=handle,
        access_token=access_token,
    )
    await db.commit()

    qs = urlencode(
        {
            "token": create_access_token(user.id),
            "refresh": create_refresh_token(user.id),
        }
    )
    return RedirectResponse(f"{front}/auth/callback?{qs}", status_code=status.HTTP_302_FOUND)


async def _resolve_or_create_user(
    db: DbSession,
    *,
    link_user_id: str | None,
    provider_user_id: str,
    email: str | None,
    name: str,
    avatar_url: str | None,
) -> User:
    if link_user_id:
        user = (
            await db.execute(select(User).where(User.id == link_user_id))
        ).scalar_one_or_none()
        if not user:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Linking user not found")
        if avatar_url and not user.avatar_url:
            user.avatar_url = avatar_url
        return user

    existing_link = (
        await db.execute(
            select(SocialAccount).where(
                SocialAccount.provider == "github",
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
            return existing

    fallback_email = email or f"{provider_user_id}@users.noreply.github.com"
    user = User(
        email=fallback_email,
        password_hash=None,
        name=name,
        avatar_url=avatar_url,
        role="member",
    )
    db.add(user)
    await db.flush()
    await create_personal_workspace(db, user)
    return user


async def _upsert_social_account(
    db: DbSession,
    *,
    user_id: str,
    provider_user_id: str,
    handle: str | None,
    access_token: str,
) -> None:
    existing = (
        await db.execute(
            select(SocialAccount).where(
                SocialAccount.provider == "github",
                SocialAccount.provider_user_id == provider_user_id,
            )
        )
    ).scalar_one_or_none()
    if existing:
        existing.user_id = user_id
        existing.handle = handle
        existing.access_token = access_token
        return
    db.add(
        SocialAccount(
            user_id=user_id,
            provider="github",
            provider_user_id=provider_user_id,
            handle=handle,
            access_token=access_token,
        )
    )


