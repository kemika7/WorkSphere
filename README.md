# WorkSphere

> AI-powered work tracking, team productivity, and project intelligence — auth, tasks,
> Git activity, AI scoring, real-time chat and notifications in one stack.

WorkSphere is a full-stack SaaS app: a FastAPI + PostgreSQL backend with native
WebSockets, an async SQLAlchemy data layer, a heuristic-and-ML hybrid scoring engine,
and a React + TypeScript dashboard with a dark glassmorphism UI. All five planned
phases are wired end-to-end; the system runs from a single `docker compose up`.

---

## Features

**Authentication**
- Email + password (JWT access + refresh, bcrypt)
- "Sign in with GitHub" (OAuth) — auto-hides when not configured
- Linked-account flow for already-signed-in users
- OAuth-ready architecture (`social_accounts` table + provider abstraction)

**Tasks & Kanban**
- Drag-and-drop Kanban (To Do / In Progress / Done) with `@dnd-kit`
- Optimistic updates via React Query; server move endpoint dedicated to reorders
- Click-to-open detail drawer with comment thread
- CSV export per project

**Real-time**
- Native FastAPI WebSocket hub with user-aware connections
- Live broadcast on task create / update / move / delete
- Live comment + chat + notification push, scoped to the right user

**Git intelligence (Phase 2)**
- GitHub OAuth, repo listing, manual "Sync now"
- Pulls recent commits + PRs + branches into `git_activity`
- Dedupes on `(repo, sha, activity_type)` — re-runnable safely
- Attribution: matches GitHub author email back to a WorkSphere user

**AI scoring (Phase 3)**
- Heuristic engine: productivity, collaboration, efficiency, burnout risk, trend
- Weekly snapshots written into `ai_scores` (idempotent on `(user, period)`)
- Optional **XGBoost** path for trend classification + next-week productivity
  regression (auto-engages once ≥30 weekly snapshots accumulate; heuristic fallback
  otherwise)
- Personal weekly digest, team burnout view, 90-day activity heatmap, score history

**Collaboration (Phase 4)**
- Task comments with `@mentions` → notifications + WS push
- Multi-channel chat (`#general`, `#engineering`, `#design`, `#product` + custom)
- Notification dropdown with unread badge, mark-all-read, real-time updates

**Enterprise (Phase 5)**
- Audit log (`audit_logs` table + `audit()` helper)
- RBAC primitives: `require_role`, `at_least`, enforced on sensitive routes
- Workspace switcher (multi-team users)
- CSV exports for tasks and Git activity
- Profile page with linked accounts

**UI polish**
- Dark glass theme on `#0B1220` / `#111A2E`
- Inter / Poppins / Roboto Mono typography
- Framer Motion microinteractions, animated counters, gradient stat cards
- Recharts area + bar + line charts; calendar-style activity heatmap

---

## Stack

| Layer        | Tech                                                                 |
| ------------ | -------------------------------------------------------------------- |
| Frontend     | Vite, React 18, TypeScript, Tailwind, Zustand, TanStack Query        |
| Charts / UI  | Recharts, Framer Motion, Lucide, `@dnd-kit`                          |
| Backend      | FastAPI, async SQLAlchemy 2.0, Alembic, PostgreSQL 16                |
| Auth         | python-jose (JWT), passlib + bcrypt                                  |
| Realtime     | FastAPI WebSockets (user-aware connection map)                       |
| HTTP client  | httpx (GitHub API)                                                   |
| ML (opt)     | XGBoost + scikit-learn + numpy via `[ml]` extras                     |
| Infra        | Docker Compose, GitHub Actions CI                                    |

---

## Quickstart

```bash
git clone <this-repo> worksphere
cd worksphere
cp .env.example .env
docker compose up --build
```

First boot takes ~2–3 minutes (image build, `pip install`, `pnpm install`).
The backend container automatically runs `alembic upgrade head` and seeds a demo
workspace on first run.

| Service   | URL                          | Notes                              |
| --------- | ---------------------------- | ---------------------------------- |
| Frontend  | http://localhost:5173        | Vite dev server with HMR           |
| Backend   | http://localhost:8000        | API root                           |
| API docs  | http://localhost:8000/docs   | Swagger UI for every endpoint      |
| Postgres  | localhost:5432               | user/pass/db: `worksphere`         |

**Demo login**

```
email:    demo@worksphere.dev
password: demo1234
```

The seed creates 5 users, 1 team, 1 project, 12 tasks across the three columns,
~14 days of synthetic Git activity, and 3 notifications.

Stop with Ctrl+C. `docker compose down` removes containers; data persists in the
`pgdata` volume. `docker compose down -v` wipes the database too.

---

## Local dev (no Docker)

Requires Python 3.11, Node 20 + pnpm 9, Postgres 16 reachable on `localhost:5432`.

```bash
# 1) Backend
cd backend
python3.11 -m venv .venv && source .venv/bin/activate
pip install -e .

export DATABASE_URL="postgresql+asyncpg://worksphere:worksphere@localhost:5432/worksphere"
export JWT_SECRET="dev-secret"
export FRONTEND_URL="http://localhost:5173"

alembic upgrade head
python -m app.seed
uvicorn app.main:app --reload
```

```bash
# 2) Frontend (second terminal)
cd frontend
pnpm install
pnpm dev
```

---

## Project layout

```
worksphere/
├── backend/
│   ├── app/
│   │   ├── auth/            JWT, password hashing, RBAC, OAuth abstraction
│   │   ├── integrations/    GitHub provider (httpx)
│   │   ├── models/          SQLAlchemy 2.0 models (11 tables)
│   │   ├── routes/          FastAPI routers (15 modules)
│   │   ├── services/        AI scoring, ML pipeline, snapshots, sync, mentions, audit
│   │   ├── websocket/       User-aware connection manager
│   │   ├── config.py        pydantic-settings
│   │   ├── database.py      Async engine + session factory
│   │   ├── deps.py          CurrentUser / DbSession FastAPI deps
│   │   ├── main.py          FastAPI app, CORS, router registration
│   │   └── seed.py          Idempotent demo seed
│   ├── alembic/             Migrations (0001 → 0003)
│   ├── tests/               Pytest smoke tests
│   ├── Dockerfile
│   └── pyproject.toml
├── frontend/
│   ├── src/
│   │   ├── components/      ai/ analytics/ auth/ comments/ git/ kanban/ layout/
│   │   │                    notifications/ team/ ui/
│   │   ├── hooks/           useTasks, useChat, useComments, useNotifications
│   │   ├── lib/             api client, WS client, query client
│   │   ├── pages/           Dashboard, Tasks, Insights, Chat, Team, GitActivity,
│   │   │                    Login, Register, AuthCallback, Profile
│   │   ├── store/           Zustand auth store
│   │   ├── types/           Shared TypeScript types
│   │   ├── App.tsx          Router
│   │   ├── main.tsx         Entry
│   │   └── index.css        Tailwind base + glass utilities
│   ├── Dockerfile
│   ├── package.json
│   ├── tailwind.config.js
│   └── vite.config.ts
├── .github/workflows/ci.yml
├── .env.example
├── docker-compose.yml
└── README.md
```

---

## API surface

Key routes (all under `http://localhost:8000`, see `/docs` for full schemas):

| Group             | Route                                       | Notes                                  |
| ----------------- | ------------------------------------------- | -------------------------------------- |
| Auth              | `POST /auth/register` `POST /auth/login`    | JWT access + refresh                   |
|                   | `POST /auth/refresh` `GET /auth/me`         |                                        |
|                   | `GET /auth/github/start`                    | `?link=true` for already-signed-in     |
|                   | `GET /auth/github/callback`                 | Redirects to `${FRONTEND_URL}/auth/callback` |
| Tasks             | `GET POST /tasks` `PATCH DELETE /tasks/:id` | Live WS broadcast on every mutation    |
|                   | `POST /tasks/:id/move`                      | Status + position                      |
| Comments          | `GET POST /tasks/:id/comments`              | Mentions parsed, notifications fired   |
| Git               | `GET /git/me/connection`                    | Connection status + handle             |
|                   | `GET /git/repos`                            | User's GitHub repos                    |
|                   | `POST /git/sync`                            | Manual sync                            |
|                   | `POST /git/projects/:id/repo`               | Set tracked repo                       |
| AI                | `GET /ai/score/me` `GET /ai/scores/team`    | Heuristic                              |
|                   | `GET /ai/heatmap` `GET /ai/summary/weekly`  |                                        |
|                   | `GET /ai/burnout` `GET /ai/history/me`      |                                        |
|                   | `GET /ai/predict/me`                        | XGBoost when trained, heuristic else   |
|                   | `POST /ai/snapshot/run` `POST /ai/train`    | Owner/admin                            |
| Notifications     | `GET /notifications` `POST /:id/read`       | Real-time delivery via WS              |
|                   | `POST /notifications/read-all`              |                                        |
| Chat              | `GET /chat/channels` `GET /chat/:channel`   |                                        |
|                   | `POST /chat`                                | Broadcasts `chat.message`              |
| Workspaces        | `GET /workspaces/me`                        | List teams + role                      |
| Exports           | `GET /exports/tasks.csv`                    | `?project_id=` optional                |
|                   | `GET /exports/git_activity.csv`             |                                        |
| Audit             | `GET /audit`                                | Owner/admin only                       |
| Integrations      | `GET /integrations/status`                  | Public — UI feature flagging           |
| WebSocket         | `ws://…/ws?token=<jwt>`                     | Events: `task.*`, `comment.*`,         |
|                   |                                             | `chat.message`, `notification.*`       |

---

## Configuration

All settings via env (read by `pydantic-settings`):

| Var                            | Default                                                                | Purpose                          |
| ------------------------------ | ---------------------------------------------------------------------- | -------------------------------- |
| `DATABASE_URL`                 | `postgresql+asyncpg://worksphere:worksphere@localhost:5432/worksphere` | Async DSN                        |
| `JWT_SECRET`                   | `dev-secret-change-me`                                                 | **Change in production**         |
| `JWT_ALGORITHM`                | `HS256`                                                                |                                  |
| `ACCESS_TOKEN_EXPIRE_MINUTES`  | `60`                                                                   |                                  |
| `REFRESH_TOKEN_EXPIRE_DAYS`    | `14`                                                                   |                                  |
| `CORS_ORIGINS`                 | `http://localhost:5173`                                                | CSV list                         |
| `FRONTEND_URL`                 | `http://localhost:5173`                                                | Used by OAuth callback redirect  |
| `GITHUB_CLIENT_ID`             | `""`                                                                   | OAuth disabled when empty        |
| `GITHUB_CLIENT_SECRET`         | `""`                                                                   |                                  |
| `GITHUB_OAUTH_SCOPES`          | `read:user user:email public_repo`                                     | Override for private-repo access |
| `WS_MODEL_DIR` (env only)      | `/tmp/worksphere-models`                                               | Where trained ML models persist  |
| `VITE_API_URL` (frontend)      | `http://localhost:8000`                                                |                                  |
| `VITE_WS_URL` (frontend)       | `ws://localhost:8000`                                                  |                                  |

---

## GitHub OAuth setup

1. Create an OAuth app at <https://github.com/settings/developers>.
2. **Authorization callback URL**: `http://localhost:8000/auth/github/callback`
   (or your backend URL in production).
3. Put the client ID + secret into `.env`, restart the backend.
4. From the dashboard's GitHub card, click **Connect GitHub**, pick a repo, hit
   **Sync now**. Real commits + PRs feed the productivity chart, activity panel, and
   AI scores.

When `GITHUB_CLIENT_ID` is empty the GitHub button is hidden and
`/auth/github/start` returns 400 — the rest of the app works normally.

> Security note: `social_accounts.access_token` is currently stored in plaintext.
> Encrypt at rest before any production deployment.

---

## XGBoost AI (optional)

The heuristic scorer works out of the box. To turn on the ML path:

```bash
# locally
cd backend && pip install -e .[ml]

# or bake into the image — add to backend/Dockerfile:
#   RUN pip install -e .[ml]
```

Then accumulate weekly snapshots and train:

```bash
# accumulate one snapshot per week — call this from cron / Actions
curl -XPOST -H "Authorization: Bearer $TOKEN" http://localhost:8000/ai/snapshot/run

# once you have ≥30 rows, train
curl -XPOST -H "Authorization: Bearer $TOKEN" http://localhost:8000/ai/train
```

`/ai/predict/me` will report `source: "xgboost"` once a model exists on disk
(`$WS_MODEL_DIR/trend_cls.json`). It falls back to heuristic if the model is
missing or the extras aren't installed.

---

## Common operations

```bash
# Run tests
docker compose exec backend pytest -q

# Create a new migration after editing models
docker compose exec backend alembic revision --autogenerate -m "add foo"
docker compose exec backend alembic upgrade head

# Re-seed (drops nothing — only inserts if demo user is missing)
docker compose exec backend python -m app.seed

# Tail logs
docker compose logs -f backend
docker compose logs -f frontend

# Open a psql shell
docker compose exec db psql -U worksphere

# TypeScript typecheck / build
cd frontend && pnpm typecheck && pnpm build

# Lint backend
cd backend && ruff check .
```

---

## Roadmap status

| Phase | Status | Scope                                                                     |
| ----- | ------ | ------------------------------------------------------------------------- |
| 1     | done   | Auth, tasks, dashboard, real-time sync, demo seed                          |
| 2     | done   | GitHub OAuth, repo listing, manual sync, dedupe, sign-in-with-GitHub       |
| 3     | done   | Heuristic + XGBoost ML, weekly snapshots, heatmap, summary, burnout, forecast |
| 4     | done   | Comments, `@mentions`, multi-channel chat, real-time notifications          |
| 5     | done   | Workspaces, RBAC primitives, audit log, CSV exports, profile               |

**Hardening backlog (deliberately deferred)**
- Encrypt `social_accounts.access_token` at rest
- GitHub webhooks (currently manual sync)
- GitLab integration
- Redis-backed pub/sub for multi-instance WebSocket fan-out
- Per-team data scoping driven by the workspace switcher
- Trained-model storage outside `/tmp` (S3/GCS) for production
- Token refresh interceptor in the frontend (currently re-login on expiry)

---

## CI

`.github/workflows/ci.yml` runs on push and PR:
- Backend: spins up Postgres service, applies migrations, runs `pytest`
- Frontend: `pnpm typecheck && pnpm build`

---

## License

Proprietary — all rights reserved unless otherwise stated.
# WorkSphere
