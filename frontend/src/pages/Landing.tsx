import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Activity,
  ArrowRight,
  BrainCircuit,
  GitBranch,
  KanbanSquare,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";

import { Button } from "../components/ui/Button";
import { useAuthStore } from "../store/auth";

const FEATURES = [
  {
    icon: KanbanSquare,
    title: "Kanban that flows",
    body: "Drag-and-drop boards with real-time sync, optimistic updates, and per-project scoping.",
  },
  {
    icon: GitBranch,
    title: "Git-native insights",
    body: "Pull commits and PRs from GitHub so analytics reflect real engineering, not vibes.",
  },
  {
    icon: BrainCircuit,
    title: "AI productivity score",
    body: "Heuristic scoring grounded in completed work, code activity, and overdue load.",
  },
  {
    icon: Users,
    title: "Team collaboration",
    body: "Roles, mentions, chat, and notifications — wired through a single websocket bus.",
  },
  {
    icon: Activity,
    title: "Project-aware analytics",
    body: "Every metric, chart, and AI signal is scoped to the project you're looking at.",
  },
  {
    icon: ShieldCheck,
    title: "Enterprise auth",
    body: "JWT with refresh-token rotation, Google OAuth, email OTP, and full session control.",
  },
] as const;

const TIMELINE = [
  { label: "Tasks", icon: KanbanSquare, hue: "from-primary/60 to-accent/40" },
  { label: "Commits", icon: GitBranch, hue: "from-accent/60 to-primary/40" },
  { label: "Insights", icon: Sparkles, hue: "from-success/60 to-primary/30" },
];

export default function Landing() {
  const user = useAuthStore((s) => s.user);

  return (
    <div className="relative min-h-screen overflow-hidden">
      <BackgroundGlow />

      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Link to="/" className="flex items-center gap-2">
          <div className="h-7 w-7 rounded-lg bg-primary-grad shadow-glow" />
          <span className="font-display text-base font-semibold">WorkSphere</span>
        </Link>
        <nav className="flex items-center gap-2">
          {user ? (
            <Link to="/dashboard">
              <Button size="sm">
                Open dashboard <ArrowRight size={14} />
              </Button>
            </Link>
          ) : (
            <>
              <Link to="/login">
                <Button variant="ghost" size="sm">
                  Sign in
                </Button>
              </Link>
              <Link to="/register">
                <Button size="sm">Get started</Button>
              </Link>
            </>
          )}
        </nav>
      </header>

      <section className="relative z-10 mx-auto max-w-6xl px-6 pt-12 pb-20 md:pt-20">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <span className="pill mb-4 bg-primary/15 text-primary">
              <Sparkles size={12} className="mr-1.5" /> Project intelligence, in one workspace
            </span>
            <h1 className="font-display text-4xl font-semibold leading-tight tracking-tight md:text-6xl">
              The workspace that{" "}
              <span className="bg-gradient-to-br from-primary to-accent bg-clip-text text-transparent">
                understands your work
              </span>
              .
            </h1>
            <p className="mt-5 max-w-xl text-base text-text-muted md:text-lg">
              Tasks, Git activity, and AI productivity insights — synced in real-time and scoped
              to whichever project you're shipping today. No fake analytics, no demo data.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              {user ? (
                <Link to="/dashboard">
                  <Button size="md">
                    Open your dashboard <ArrowRight size={14} />
                  </Button>
                </Link>
              ) : (
                <>
                  <Link to="/register">
                    <Button size="md">
                      Create your workspace <ArrowRight size={14} />
                    </Button>
                  </Link>
                  <Link to="/login">
                    <Button variant="ghost" size="md">
                      Try the demo account
                    </Button>
                  </Link>
                </>
              )}
            </div>
            <p className="mt-4 text-xs text-text-muted">
              Demo:{" "}
              <code className="font-mono text-text">demo@worksphere.dev</code> /{" "}
              <code className="font-mono text-text">demo1234</code>
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="relative"
          >
            <HeroPreview />
          </motion.div>
        </div>
      </section>

      <section className="relative z-10 mx-auto max-w-6xl px-6 pb-20">
        <div className="mb-8 text-center">
          <h2 className="font-display text-2xl font-semibold md:text-3xl">
            One spine, every signal.
          </h2>
          <p className="mt-2 text-sm text-text-muted">
            Six surfaces, the same shared real-time state.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-80px" }}
              transition={{ duration: 0.35, delay: i * 0.04 }}
              className="glass-card transition-colors hover:border-white/10"
            >
              <div className="mb-3 grid h-9 w-9 place-items-center rounded-xl bg-white/5 text-primary">
                <f.icon size={16} />
              </div>
              <h3 className="font-display text-base font-semibold">{f.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-text-muted">{f.body}</p>
            </motion.div>
          ))}
        </div>
      </section>

      <section className="relative z-10 mx-auto max-w-3xl px-6 pb-24 text-center">
        <div className="glass-card">
          <h2 className="font-display text-xl font-semibold md:text-2xl">
            Ready to ship with clarity?
          </h2>
          <p className="mt-2 text-sm text-text-muted">
            Spin up a workspace in seconds. Your data, your analytics, your project.
          </p>
          <div className="mt-5 flex justify-center gap-2">
            {user ? (
              <Link to="/dashboard">
                <Button>Open dashboard</Button>
              </Link>
            ) : (
              <>
                <Link to="/register">
                  <Button>Get started free</Button>
                </Link>
                <Link to="/login">
                  <Button variant="ghost">Sign in</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </section>

      <footer className="relative z-10 border-t border-white/5 py-6 text-center text-xs text-text-muted">
        © WorkSphere · Built for teams who ship.
      </footer>
    </div>
  );
}

function BackgroundGlow() {
  return (
    <>
      <div className="pointer-events-none absolute -left-40 -top-40 h-96 w-96 rounded-full bg-primary/20 blur-[120px]" />
      <div className="pointer-events-none absolute -right-40 top-60 h-96 w-96 rounded-full bg-accent/20 blur-[120px]" />
      <div className="pointer-events-none absolute left-1/3 top-[120%] h-96 w-96 rounded-full bg-primary/10 blur-[120px]" />
    </>
  );
}

function HeroPreview() {
  return (
    <div className="glass relative overflow-hidden p-5">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs uppercase tracking-wide text-text-muted">WorkSphere v1</p>
          <p className="mt-1 font-display text-base font-semibold">Today's pulse</p>
        </div>
        <span className="pill bg-success/15 text-success">▲ +12%</span>
      </div>

      <div className="mt-5 grid grid-cols-3 gap-3">
        {[
          { label: "Completed", value: 27, hint: "/14d" },
          { label: "Commits", value: 64, hint: "/14d" },
          { label: "Productivity", value: 82, hint: "/100" },
        ].map((s) => (
          <div key={s.label} className="rounded-xl border border-white/5 bg-bg/40 p-3">
            <p className="text-[10px] uppercase tracking-wide text-text-muted">{s.label}</p>
            <p className="mt-1 font-mono text-xl font-medium tracking-tight">
              {s.value}
              <span className="ml-1 text-xs text-text-muted">{s.hint}</span>
            </p>
          </div>
        ))}
      </div>

      <div className="mt-5">
        <p className="mb-2 text-[10px] uppercase tracking-wide text-text-muted">Velocity</p>
        <FauxChart />
      </div>

      <div className="mt-5 flex items-center gap-2">
        {TIMELINE.map((t) => (
          <div
            key={t.label}
            className={`flex items-center gap-1.5 rounded-full bg-gradient-to-r px-2.5 py-1 text-[10px] font-medium ${t.hue}`}
          >
            <t.icon size={11} />
            {t.label}
          </div>
        ))}
      </div>
    </div>
  );
}

function FauxChart() {
  const bars = [12, 18, 14, 22, 28, 24, 32, 26, 30, 36, 30, 40, 34, 44];
  const max = Math.max(...bars);
  return (
    <div className="flex h-24 items-end gap-1.5">
      {bars.map((b, i) => (
        <motion.div
          key={i}
          initial={{ height: 0 }}
          animate={{ height: `${(b / max) * 100}%` }}
          transition={{ duration: 0.6, delay: i * 0.04, ease: "easeOut" }}
          className="flex-1 rounded-t bg-gradient-to-t from-primary/30 to-accent/80"
        />
      ))}
    </div>
  );
}
