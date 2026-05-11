import pytest

from app.auth.email_validation import normalize_email
from app.auth.password import validate_password_strength


def test_password_rules_reject_weak() -> None:
    for bad in ["short1!", "alllowercase1!", "ALLUPPER1!", "NoNumbers!", "NoSpecial1"]:
        with pytest.raises(ValueError):
            validate_password_strength(bad)


def test_password_rules_accept_strong() -> None:
    validate_password_strength("Str0ng!Pass")


def test_email_normalization_lowercases_and_canonicalizes_gmail() -> None:
    assert normalize_email("Foo.Bar+spam@gmail.com") == "foobar@gmail.com"
    assert normalize_email("Mixed@Example.COM") == "mixed@example.com"


def test_email_invalid_rejected() -> None:
    with pytest.raises(ValueError):
        normalize_email("not-an-email")
