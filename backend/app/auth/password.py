"""Password hashing and strength validation."""
import re
import unicodedata

from passlib.context import CryptContext

_pwd_ctx = CryptContext(schemes=["bcrypt"], deprecated="auto")


def hash_password(plain: str) -> str:
    return _pwd_ctx.hash(plain)


def verify_password(plain: str, hashed: str) -> bool:
    return _pwd_ctx.verify(plain, hashed)


_MIN_LENGTH = 8
_UPPER = re.compile(r"[A-Z]")
_LOWER = re.compile(r"[a-z]")
_DIGIT = re.compile(r"\d")
_SPECIAL = re.compile(r"[^A-Za-z0-9]")


def validate_password_strength(password: str) -> None:
    """Raise ValueError with a user-facing message if password is weak."""
    pw = unicodedata.normalize("NFKC", password or "")
    if len(pw) < _MIN_LENGTH:
        raise ValueError(f"Password must be at least {_MIN_LENGTH} characters")
    if not _UPPER.search(pw):
        raise ValueError("Password must include an uppercase letter")
    if not _LOWER.search(pw):
        raise ValueError("Password must include a lowercase letter")
    if not _DIGIT.search(pw):
        raise ValueError("Password must include a number")
    if not _SPECIAL.search(pw):
        raise ValueError("Password must include a special character")
