"""Idempotent demo seed. Re-runnable; only inserts if demo user is missing."""
import asyncio
import random
from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app.auth.password import hash_password
from app.database import SessionLocal
from app.models.git_activity import GitActivity
from app.models.notification import Notification
from app.models.project import Project
from app.models.task import Task
from app.models.team import Team, TeamMember
from app.models.user import User

DEMO_EMAIL = "demo@worksphere.dev"
DEMO_PASSWORD = "demo1234"

TEAMMATES = [
    ("Aria Chen", "aria@worksphere.dev", "Frontend Lead"),
    ("Marcus Patel", "marcus@worksphere.dev", "Backend Engineer"),
    ("Lena Okafor", "lena@worksphere.dev", "Designer"),
    ("Diego Ramos", "diego@worksphere.dev", "ML Engineer"),
]

TASK_SAMPLES = [
    ("Wire up Kanban drag-and-drop", "in_progress", "high"),
    ("Set up Postgres + Alembic baseline", "done", "medium"),
    ("Design landing dark theme", "done", "medium"),
    ("Connect WebSocket to dashboard", "in_progress", "high"),
    ("AI scoring v1 (heuristic)", "in_progress", "medium"),
    ("Write integration tests for auth", "todo", "medium"),
    ("Sketch GitHub OAuth flow", "todo", "low"),
    ("Burnout risk indicator", "todo", "high"),
    ("Notifications panel UI", "todo", "medium"),
    ("Dark/light mode toggle", "todo", "low"),
    ("Productivity weekly chart", "done", "medium"),
    ("Refactor task move endpoint", "done", "low"),
]

GIT_REPOS = ["worksphere/api", "worksphere/web", "worksphere/ml"]
COMMIT_MESSAGES = [
    "feat: kanban drag wiring",
    "fix: refresh token leak",
    "chore: bump fastapi",
    "feat(ai): heuristic scorer",
    "refactor: split task service",
    "test: auth happy path",
    "feat(ws): broadcast task events",
    "perf: index tasks by status",
]


async def run() -> None:
    rng = random.Random(42)
    now = datetime.now(timezone.utc)

    async with SessionLocal() as db:
        existing = (
            await db.execute(select(User).where(User.email == DEMO_EMAIL))
        ).scalar_one_or_none()
        if existing:
            print("[seed] demo user already present, skipping")
            return

        demo = User(
            email=DEMO_EMAIL,
            password_hash=hash_password(DEMO_PASSWORD),
            name="Demo Operator",
            role="owner",
            title="Engineering Lead",
        )
        db.add(demo)
        await db.flush()

        members: list[User] = [demo]
        for name, email, title in TEAMMATES:
            u = User(
                email=email,
                password_hash=hash_password(DEMO_PASSWORD),
                name=name,
                role="member",
                title=title,
            )
            db.add(u)
            members.append(u)
        await db.flush()

        team = Team(name="Core Platform", slug="core-platform", owner_id=demo.id)
        db.add(team)
        await db.flush()
        for u in members:
            db.add(TeamMember(team_id=team.id, user_id=u.id, role="member"))

        project = Project(
            team_id=team.id,
            name="WorkSphere v1",
            slug="worksphere-v1",
            description="Phase 1 vertical slice — auth, tasks, dashboard.",
            repo_url="https://github.com/worksphere/web",
        )
        db.add(project)
        await db.flush()

        position_by_status: dict[str, int] = {"todo": 0, "in_progress": 0, "done": 0}
        for title, status_v, priority in TASK_SAMPLES:
            assignee = rng.choice(members)
            due = now + timedelta(days=rng.randint(-2, 10))
            task = Task(
                project_id=project.id,
                title=title,
                description=None,
                status=status_v,
                priority=priority,
                assignee_id=assignee.id,
                reporter_id=demo.id,
                due_date=due,
                position=position_by_status[status_v],
            )
            position_by_status[status_v] += 1
            db.add(task)

        # synthetic git activity over the last 14 days
        for u in members:
            for _ in range(rng.randint(6, 22)):
                when = now - timedelta(
                    days=rng.randint(0, 13), hours=rng.randint(0, 23)
                )
                kind = rng.choices(["commit", "pr", "branch"], weights=[8, 2, 1])[0]
                db.add(
                    GitActivity(
                        user_id=u.id,
                        project_id=project.id,
                        activity_type=kind,
                        repo=rng.choice(GIT_REPOS),
                        branch="main" if kind != "branch" else f"feat/{rng.randint(100, 999)}",
                        sha=f"{rng.randrange(16**7):07x}" if kind == "commit" else None,
                        title=rng.choice(COMMIT_MESSAGES) if kind == "commit" else None,
                        url=None,
                        occurred_at=when,
                    )
                )

        for title, body, kind in [
            ("Welcome to WorkSphere", "Your demo workspace is ready.", "info"),
            ("Burnout risk: Diego", "Burnout risk score elevated this week.", "warning"),
            ("PR merged", "feat(ai): heuristic scorer was merged.", "success"),
        ]:
            db.add(
                Notification(
                    user_id=demo.id, type=kind, title=title, body=body, read=False
                )
            )

        await db.commit()
        print(f"[seed] inserted demo workspace. Login: {DEMO_EMAIL} / {DEMO_PASSWORD}")


if __name__ == "__main__":
    asyncio.run(run())
