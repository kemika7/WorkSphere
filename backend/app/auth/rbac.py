from typing import Iterable

from fastapi import HTTPException, status

from app.models.user import User

ROLE_ORDER = {"member": 0, "admin": 1, "owner": 2}


def require_role(*allowed: str):
    """FastAPI-style dependency factory: pass to Depends() or call inline.

    Usage in a route body:
        require_role("owner", "admin")(current)

    or as a Depends:
        Depends(require_role("owner"))  # treats as a callable that takes CurrentUser
    """

    def _check(user: User) -> User:
        if user.role not in allowed:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Insufficient role")
        return user

    return _check


def at_least(role: str):
    """Allow this role or higher (member < admin < owner)."""
    threshold = ROLE_ORDER.get(role, 0)

    def _check(user: User) -> User:
        if ROLE_ORDER.get(user.role, 0) < threshold:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Insufficient role")
        return user

    return _check


def has_role(user: User, allowed: Iterable[str]) -> bool:
    return user.role in set(allowed)
