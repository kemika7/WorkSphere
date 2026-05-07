"""OAuth provider abstraction. Phase 2 will fill this in for GitHub/GitLab."""
from typing import Protocol


class OAuthProvider(Protocol):
    name: str

    async def authorize_url(self, state: str) -> str: ...

    async def exchange_code(self, code: str) -> dict: ...

    async def fetch_profile(self, access_token: str) -> dict: ...
