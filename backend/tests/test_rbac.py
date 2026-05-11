import pytest
from fastapi import HTTPException

from app.auth.rbac import (
    ROLE_PERMISSIONS,
    has_permission,
    permissions_for,
    require_permission,
    require_role,
)
from app.models.user import User


def _user(role: str) -> User:
    return User(id="u", email="x@y.z", name="X", role=role)


def test_owner_has_all_permissions() -> None:
    catalog = permissions_for("owner")
    for role in ("viewer", "developer", "manager", "admin"):
        assert ROLE_PERMISSIONS[role] <= catalog


def test_viewer_cannot_manage_users() -> None:
    assert not has_permission(_user("viewer"), "users.manage")
    assert has_permission(_user("viewer"), "tasks.read")


def test_require_role_rejects_others() -> None:
    dep = require_role("admin", "owner")
    dep(_user("admin"))
    with pytest.raises(HTTPException):
        dep(_user("viewer"))


def test_require_permission_rejects_missing() -> None:
    dep = require_permission("ai.train")
    with pytest.raises(HTTPException):
        dep(_user("admin"))
    dep(_user("owner"))


def test_legacy_member_role_maps_to_developer() -> None:
    assert permissions_for("member") == permissions_for("developer")
