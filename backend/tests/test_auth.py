import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app


@pytest.mark.asyncio
async def test_register_login_me() -> None:
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        email = "smoketest@worksphere.dev"
        r = await client.post(
            "/auth/register",
            json={"email": email, "password": "supersecret1", "name": "Smoke"},
        )
        if r.status_code == 409:
            r = await client.post(
                "/auth/login", json={"email": email, "password": "supersecret1"}
            )
        assert r.status_code in (200, 201), r.text
        token = r.json()["tokens"]["access_token"]

        me = await client.get("/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert me.status_code == 200
        assert me.json()["email"] == email
