from datetime import datetime

from pydantic import BaseModel, EmailStr, Field, field_validator

from app.auth.email_validation import normalize_email
from app.auth.password import validate_password_strength
from app.schemas.user import UserOut


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    name: str = Field(min_length=1, max_length=120)

    @field_validator("email")
    @classmethod
    def _normalize(cls, v: str) -> str:
        return normalize_email(v)

    @field_validator("password")
    @classmethod
    def _strong(cls, v: str) -> str:
        validate_password_strength(v)
        return v


class LoginIn(BaseModel):
    email: EmailStr
    password: str

    @field_validator("email")
    @classmethod
    def _normalize(cls, v: str) -> str:
        # Login is lenient: just trim+lowercase. We do NOT run the full
        # normalize_email pipeline here because it can throw on edge cases
        # (e.g. domains without MX records in some environments) and we never
        # want the login form to 422 on a structurally-valid email.
        return (v or "").strip().lower()


class TokenPair(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    session_id: str | None = None


class RefreshIn(BaseModel):
    refresh_token: str


class LogoutIn(BaseModel):
    refresh_token: str | None = None
    all_devices: bool = False


class AuthResponse(BaseModel):
    user: UserOut
    tokens: TokenPair


class OtpSendIn(BaseModel):
    email: EmailStr
    purpose: str = Field(default="register", pattern=r"^(register|password_reset|2fa)$")

    @field_validator("email")
    @classmethod
    def _normalize(cls, v: str) -> str:
        return normalize_email(v)


class OtpVerifyIn(BaseModel):
    email: EmailStr
    purpose: str = Field(default="register", pattern=r"^(register|password_reset|2fa)$")
    code: str = Field(min_length=4, max_length=12)

    @field_validator("email")
    @classmethod
    def _normalize(cls, v: str) -> str:
        return normalize_email(v)


class OtpVerifyResponse(BaseModel):
    verified: bool
    # For password reset, returned only on success: short-lived token to allow
    # the next call to /auth/reset-password without re-authenticating.
    reset_token: str | None = None
    # For register flow we may auto-issue a session pair.
    tokens: TokenPair | None = None
    user: UserOut | None = None


class ForgotPasswordIn(BaseModel):
    email: EmailStr

    @field_validator("email")
    @classmethod
    def _normalize(cls, v: str) -> str:
        return normalize_email(v)


class ResetPasswordIn(BaseModel):
    reset_token: str
    new_password: str = Field(min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def _strong(cls, v: str) -> str:
        validate_password_strength(v)
        return v


class SessionOut(BaseModel):
    session_id: str
    user_agent: str | None = None
    ip: str | None = None
    created_at: datetime
    expires_at: datetime
    current: bool = False
