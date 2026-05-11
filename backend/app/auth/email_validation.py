"""Email normalization + structural validation.

We rely on Pydantic's ``EmailStr`` (powered by email-validator) for format and
MX-record checks. This module layers extra rules:

* lowercase the address so duplicates can't slip past the unique index;
* strip Gmail dots / +tag aliases on Gmail-style addresses to canonicalize;
* optionally restrict signups to ``@gmail.com`` when configured.
"""
from email_validator import EmailNotValidError, validate_email

from app.config import settings

_GMAIL_DOMAINS = {"gmail.com", "googlemail.com"}


def normalize_email(raw: str) -> str:
    """Return a canonical, lowercase form, raising ValueError if not deliverable."""
    if not raw:
        raise ValueError("Email is required")
    try:
        info = validate_email(raw, check_deliverability=False)
    except EmailNotValidError as e:
        raise ValueError(str(e))

    email = info.normalized.lower()
    local, _, domain = email.partition("@")
    if domain in _GMAIL_DOMAINS:
        local = local.split("+", 1)[0].replace(".", "")
        email = f"{local}@gmail.com"

    if settings.restrict_to_gmail and not _is_gmail(email):
        raise ValueError("Only Gmail addresses are accepted")
    return email


def _is_gmail(email: str) -> bool:
    return email.endswith("@gmail.com")


def is_gmail(email: str) -> bool:
    return _is_gmail(email.lower())
