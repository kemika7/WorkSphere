"""Google OAuth 2.0 integration (sign-in only).

Setup (one-time per environment):
  1. Console: https://console.cloud.google.com/apis/credentials
  2. Authorized redirect URI: {BACKEND_URL}/auth/google/callback
  3. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in env.

Scopes default to ``openid email profile`` — enough to identify the user.
"""
from typing import Any
from urllib.parse import urlencode

import httpx

from app.config import settings

GOOGLE_AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_USERINFO = "https://openidconnect.googleapis.com/v1/userinfo"


class GoogleError(RuntimeError):
    pass


class GoogleProvider:
    name = "google"

    def __init__(self) -> None:
        self.client_id = settings.google_client_id
        self.client_secret = settings.google_client_secret
        self.scopes = settings.google_oauth_scopes

    @property
    def configured(self) -> bool:
        return bool(self.client_id and self.client_secret)

    def authorize_url(self, state: str, redirect_uri: str) -> str:
        params = {
            "client_id": self.client_id,
            "redirect_uri": redirect_uri,
            "scope": self.scopes,
            "state": state,
            "response_type": "code",
            "access_type": "offline",
            "prompt": "consent",
            "include_granted_scopes": "true",
        }
        return f"{GOOGLE_AUTHORIZE_URL}?{urlencode(params)}"

    async def exchange_code(self, code: str, redirect_uri: str) -> dict[str, Any]:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.post(
                GOOGLE_TOKEN_URL,
                data={
                    "client_id": self.client_id,
                    "client_secret": self.client_secret,
                    "code": code,
                    "redirect_uri": redirect_uri,
                    "grant_type": "authorization_code",
                },
            )
        if r.status_code != 200:
            raise GoogleError(f"token exchange failed: {r.status_code}")
        body = r.json()
        if not body.get("access_token"):
            raise GoogleError(body.get("error_description") or "no access_token")
        return body

    async def fetch_profile(self, access_token: str) -> dict[str, Any]:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.get(
                GOOGLE_USERINFO,
                headers={"Authorization": f"Bearer {access_token}"},
            )
        if r.status_code != 200:
            raise GoogleError(f"userinfo failed: {r.status_code}")
        return r.json()


google = GoogleProvider()
