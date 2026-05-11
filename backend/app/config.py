from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+asyncpg://worksphere:worksphere@localhost:5432/worksphere"
    jwt_secret: str = "dev-secret-change-me"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60
    refresh_token_expire_days: int = 14
    cors_origins: str = "http://localhost:5173"
    frontend_url: str = "http://localhost:5173"

    github_client_id: str = ""
    github_client_secret: str = ""
    github_oauth_scopes: str = "read:user user:email public_repo"

    google_client_id: str = ""
    google_client_secret: str = ""
    google_oauth_scopes: str = "openid email profile"

    # OTP / email-verification policy
    otp_length: int = 6
    otp_ttl_minutes: int = 10
    otp_max_attempts: int = 5
    otp_resend_cooldown_seconds: int = 30

    # Login lockout policy
    login_max_failures: int = 5
    login_lockout_minutes: int = 15

    # Gmail-only restriction (off by default)
    restrict_to_gmail: bool = False

    # OTP delivery — when SMTP is unconfigured we log instead of sending
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_from: str = "no-reply@worksphere.dev"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
