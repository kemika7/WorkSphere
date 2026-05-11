import uuid

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app

PASSWORD = "Str0ng!Pass"


def _email() -> str:
    return f"user-{uuid.uuid4().hex[:8]}@worksphere.dev"


async def _client() -> AsyncClient:
    transport = ASGITransport(app=app)
    return AsyncClient(transport=transport, base_url="http://test")


@pytest.mark.asyncio
async def test_register_login_me() -> None:
    async with await _client() as client:
        email = _email()
        r = await client.post(
            "/auth/register",
            json={"email": email, "password": PASSWORD, "name": "Smoke"},
        )
        assert r.status_code in (200, 201), r.text
        token = r.json()["tokens"]["access_token"]

        me = await client.get("/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert me.status_code == 200
        assert me.json()["email"] == email


@pytest.mark.asyncio
async def test_weak_password_rejected_at_registration() -> None:
    async with await _client() as client:
        r = await client.post(
            "/auth/register",
            json={"email": _email(), "password": "weakpass", "name": "Weak"},
        )
        assert r.status_code == 422


@pytest.mark.asyncio
async def test_refresh_rotation_and_logout() -> None:
    async with await _client() as client:
        email = _email()
        reg = await client.post(
            "/auth/register",
            json={"email": email, "password": PASSWORD, "name": "Refresher"},
        )
        assert reg.status_code in (200, 201)
        refresh1 = reg.json()["tokens"]["refresh_token"]

        rot = await client.post("/auth/refresh", json={"refresh_token": refresh1})
        assert rot.status_code == 200
        refresh2 = rot.json()["refresh_token"]
        assert refresh2 != refresh1

        # The old token should now be revoked.
        reused = await client.post("/auth/refresh", json={"refresh_token": refresh1})
        assert reused.status_code == 401

        access2 = rot.json()["access_token"]
        logout = await client.post(
            "/auth/logout",
            json={"refresh_token": refresh2},
            headers={"Authorization": f"Bearer {access2}"},
        )
        assert logout.status_code == 204

        after = await client.post("/auth/refresh", json={"refresh_token": refresh2})
        assert after.status_code == 401


@pytest.mark.asyncio
async def test_protected_route_requires_token() -> None:
    async with await _client() as client:
        r = await client.get("/auth/me")
        assert r.status_code == 401


@pytest.mark.asyncio
async def test_send_otp_does_not_leak_existence() -> None:
    async with await _client() as client:
        # Unknown email — endpoint returns 202 either way.
        r = await client.post(
            "/auth/send-otp",
            json={"email": _email(), "purpose": "password_reset"},
        )
        assert r.status_code == 202
