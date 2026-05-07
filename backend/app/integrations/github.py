"""GitHub OAuth + REST integration.

Setup (one-time per environment):
  1. Register an OAuth app: https://github.com/settings/developers
  2. Authorization callback URL: {BACKEND_URL}/auth/github/callback
     (e.g. http://localhost:8000/auth/github/callback)
  3. Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in your env.

We request scopes: read:user user:email public_repo (override via
GITHUB_OAUTH_SCOPES).
"""
from typing import Any
from urllib.parse import urlencode

import httpx

from app.config import settings

GITHUB_AUTHORIZE_URL = "https://github.com/login/oauth/authorize"
GITHUB_TOKEN_URL = "https://github.com/login/oauth/access_token"
GITHUB_API = "https://api.github.com"


class GitHubError(RuntimeError):
    pass


class GitHubProvider:
    name = "github"

    def __init__(self) -> None:
        self.client_id = settings.github_client_id
        self.client_secret = settings.github_client_secret
        self.scopes = settings.github_oauth_scopes

    @property
    def configured(self) -> bool:
        return bool(self.client_id and self.client_secret)

    def authorize_url(self, state: str, redirect_uri: str) -> str:
        params = {
            "client_id": self.client_id,
            "redirect_uri": redirect_uri,
            "scope": self.scopes,
            "state": state,
            "allow_signup": "true",
        }
        return f"{GITHUB_AUTHORIZE_URL}?{urlencode(params)}"

    async def exchange_code(self, code: str, redirect_uri: str) -> str:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.post(
                GITHUB_TOKEN_URL,
                headers={"Accept": "application/json"},
                data={
                    "client_id": self.client_id,
                    "client_secret": self.client_secret,
                    "code": code,
                    "redirect_uri": redirect_uri,
                },
            )
        if r.status_code != 200:
            raise GitHubError(f"token exchange failed: {r.status_code}")
        body = r.json()
        token = body.get("access_token")
        if not token:
            raise GitHubError(body.get("error_description") or "no access_token")
        return token

    async def fetch_profile(self, access_token: str) -> dict[str, Any]:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.get(
                f"{GITHUB_API}/user",
                headers=_auth_headers(access_token),
            )
            r.raise_for_status()
            profile = r.json()

            email = profile.get("email")
            if not email:
                er = await client.get(
                    f"{GITHUB_API}/user/emails",
                    headers=_auth_headers(access_token),
                )
                if er.status_code == 200:
                    primary = next(
                        (e for e in er.json() if e.get("primary") and e.get("verified")),
                        None,
                    )
                    if primary:
                        email = primary["email"]
            profile["__resolved_email"] = email
            return profile

    async def list_repos(self, access_token: str, *, per_page: int = 50) -> list[dict[str, Any]]:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.get(
                f"{GITHUB_API}/user/repos",
                headers=_auth_headers(access_token),
                params={"per_page": per_page, "sort": "pushed", "affiliation": "owner,collaborator,organization_member"},
            )
            r.raise_for_status()
            return r.json()

    async def list_commits(
        self, access_token: str, full_name: str, *, per_page: int = 50
    ) -> list[dict[str, Any]]:
        async with httpx.AsyncClient(timeout=20) as client:
            r = await client.get(
                f"{GITHUB_API}/repos/{full_name}/commits",
                headers=_auth_headers(access_token),
                params={"per_page": per_page},
            )
            if r.status_code == 409:  # empty repo
                return []
            r.raise_for_status()
            return r.json()

    async def list_pulls(
        self, access_token: str, full_name: str, *, per_page: int = 30
    ) -> list[dict[str, Any]]:
        async with httpx.AsyncClient(timeout=20) as client:
            r = await client.get(
                f"{GITHUB_API}/repos/{full_name}/pulls",
                headers=_auth_headers(access_token),
                params={"state": "all", "per_page": per_page, "sort": "updated", "direction": "desc"},
            )
            r.raise_for_status()
            return r.json()


def _auth_headers(access_token: str) -> dict[str, str]:
    return {
        "Authorization": f"Bearer {access_token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }


github = GitHubProvider()
