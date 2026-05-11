"""Role-Based Access Control.

Roles are stored as a flat string column on ``users.role`` for fast checks; the
``roles``/``permissions`` tables hold the canonical role→permission catalog and
are seeded at startup. The pipeline is:

    user.role  ──►  ROLE_PERMISSIONS[role]  ──►  set of permission names

``require_role`` and ``require_permission`` are FastAPI-friendly dependency
factories that raise 403 when the caller falls short.
"""
from typing import Iterable

from fastapi import Depends, HTTPException, status

from app.deps import CurrentUser
from app.models.user import User


# ─── Role hierarchy ──────────────────────────────────────────────────────────
# Higher number = more authority. Legacy "member" maps to developer for
# backwards compatibility with existing rows.
ROLES = ("viewer", "developer", "manager", "admin", "owner")
ROLE_ORDER: dict[str, int] = {name: idx for idx, name in enumerate(ROLES)}
ROLE_ORDER["member"] = ROLE_ORDER["developer"]


# ─── Permission catalog ──────────────────────────────────────────────────────
PERMISSIONS: dict[str, str] = {
    "users.manage": "Invite, suspend, or delete workspace users",
    "users.read": "View workspace members",
    "roles.manage": "Create or modify roles and assignments",
    "projects.create": "Create new projects",
    "projects.delete": "Delete projects",
    "projects.read": "View projects",
    "tasks.create": "Create tasks",
    "tasks.update": "Edit task fields, status, assignee",
    "tasks.delete": "Delete tasks",
    "tasks.read": "View tasks",
    "analytics.read": "View analytics dashboards",
    "git.sync": "Trigger Git syncs and manage repository integrations",
    "ai.train": "Train or retune AI models",
    "ai.read": "Use AI features",
    "audit.read": "View audit logs",
    "workspace.settings": "Edit workspace-level settings",
}


ROLE_PERMISSIONS: dict[str, set[str]] = {
    "viewer": {
        "projects.read",
        "tasks.read",
        "users.read",
        "analytics.read",
        "ai.read",
    },
    "developer": {
        "projects.read",
        "tasks.read",
        "tasks.create",
        "tasks.update",
        "users.read",
        "analytics.read",
        "ai.read",
    },
    "manager": {
        "projects.read",
        "projects.create",
        "tasks.read",
        "tasks.create",
        "tasks.update",
        "tasks.delete",
        "users.read",
        "analytics.read",
        "ai.read",
    },
    "admin": {
        "projects.read",
        "projects.create",
        "projects.delete",
        "tasks.read",
        "tasks.create",
        "tasks.update",
        "tasks.delete",
        "users.read",
        "users.manage",
        "roles.manage",
        "analytics.read",
        "git.sync",
        "ai.read",
        "audit.read",
        "workspace.settings",
    },
    "owner": set(PERMISSIONS.keys()),
}
ROLE_PERMISSIONS["member"] = ROLE_PERMISSIONS["developer"]


def permissions_for(role: str) -> set[str]:
    return ROLE_PERMISSIONS.get(role, set())


def has_permission(user: User, permission: str) -> bool:
    return permission in permissions_for(user.role)


def has_role(user: User, allowed: Iterable[str]) -> bool:
    return user.role in set(allowed)


# ─── FastAPI dependency factories ────────────────────────────────────────────


def require_role(*allowed: str):
    """Allow only callers whose ``user.role`` is in ``allowed``."""

    def _dep(user: CurrentUser) -> User:
        if user.role not in allowed:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Insufficient role")
        return user

    return _dep


def at_least(role: str):
    """Allow ``role`` or higher in the role hierarchy."""
    threshold = ROLE_ORDER.get(role, 0)

    def _dep(user: CurrentUser) -> User:
        if ROLE_ORDER.get(user.role, 0) < threshold:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Insufficient role")
        return user

    return _dep


def require_permission(*needed: str):
    """Allow callers who hold *all* listed permissions."""

    def _dep(user: CurrentUser) -> User:
        granted = permissions_for(user.role)
        missing = [p for p in needed if p not in granted]
        if missing:
            raise HTTPException(
                status.HTTP_403_FORBIDDEN,
                f"Missing permission: {missing[0]}",
            )
        return user

    return _dep


# Convenience pre-bound deps for common cases
RequireAdmin = Depends(at_least("admin"))
RequireOwner = Depends(require_role("owner"))
