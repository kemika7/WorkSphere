"""Roles and permissions catalog (read-only)."""
from fastapi import APIRouter, Depends

from app.auth.rbac import (
    PERMISSIONS,
    ROLES,
    ROLE_PERMISSIONS,
    at_least,
    permissions_for,
)
from app.deps import CurrentUser
from app.models.user import User

router = APIRouter(prefix="/roles", tags=["roles"])


@router.get("")
async def list_roles(_: CurrentUser) -> list[dict]:
    return [
        {
            "name": name,
            "permissions": sorted(ROLE_PERMISSIONS.get(name, set())),
        }
        for name in ROLES
    ]


@router.get("/permissions")
async def list_permissions(
    _: User = Depends(at_least("admin")),
) -> dict[str, str]:
    return dict(PERMISSIONS)


@router.get("/me")
async def my_permissions(current: CurrentUser) -> dict:
    return {
        "role": current.role,
        "permissions": sorted(permissions_for(current.role)),
    }
