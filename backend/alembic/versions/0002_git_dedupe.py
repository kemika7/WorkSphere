"""git_activity dedupe index

Revision ID: 0002_git_dedupe
Revises: 0001_initial
Create Date: 2026-05-07
"""
from typing import Sequence, Union

from alembic import op

revision: str = "0002_git_dedupe"
down_revision: Union[str, None] = "0001_initial"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_index(
        "ux_git_activity_commit_dedupe",
        "git_activity",
        ["repo", "sha", "activity_type"],
        unique=True,
        postgresql_where="sha IS NOT NULL",
    )


def downgrade() -> None:
    op.drop_index("ux_git_activity_commit_dedupe", table_name="git_activity")
