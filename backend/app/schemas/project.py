from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class ProjectBase(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    slug: str = Field(min_length=1, max_length=160)
    description: str | None = None
    repo_url: str | None = None


class ProjectCreate(ProjectBase):
    team_id: str


class ProjectOut(ProjectBase):
    model_config = ConfigDict(from_attributes=True)

    id: str
    team_id: str
    status: str
    created_at: datetime
