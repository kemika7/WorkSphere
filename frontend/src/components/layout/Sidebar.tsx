import {
  GitBranch,
  KanbanSquare,
  LayoutDashboard,
  MessageSquare,
  Sparkles,
  User,
  Users,
} from "lucide-react";
import { NavLink } from "react-router-dom";
import clsx from "clsx";

import { TeamSwitcher } from "../team/TeamSwitcher";

const NAV = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/tasks", label: "Tasks", icon: KanbanSquare },
  { to: "/insights", label: "AI Insights", icon: Sparkles },
  { to: "/git", label: "Git Activity", icon: GitBranch },
  { to: "/team", label: "Team", icon: Users },
  { to: "/chat", label: "Chat", icon: MessageSquare },
  { to: "/profile", label: "Profile", icon: User },
];

export default function Sidebar() {
  return (
    <aside className="hidden w-60 shrink-0 border-r border-white/5 bg-surface/40 px-4 py-6 backdrop-blur-xl md:flex md:flex-col">
      <div className="mb-6 flex items-center gap-2 px-2">
        <Logo />
        <div className="font-display text-lg font-semibold tracking-tight">WorkSphere</div>
      </div>

      <TeamSwitcher />

      <nav className="flex-1 space-y-1">
        {NAV.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              clsx(
                "group flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors",
                isActive
                  ? "bg-white/5 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]"
                  : "text-text-muted hover:bg-white/5 hover:text-white",
              )
            }
          >
            <Icon size={16} className="opacity-80 group-hover:opacity-100" />
            {label}
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}

function Logo() {
  return (
    <div className="relative h-8 w-8">
      <div className="absolute inset-0 rounded-full bg-primary-grad opacity-90" />
      <div className="absolute inset-[3px] rounded-full bg-bg" />
      <div className="absolute inset-0 flex items-center justify-center font-display text-[13px] font-bold text-white">
        W
      </div>
    </div>
  );
}
