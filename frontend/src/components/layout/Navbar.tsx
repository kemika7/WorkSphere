import { LogOut, Search } from "lucide-react";

import { NotificationDropdown } from "../notifications/NotificationDropdown";
import { useAuthStore } from "../../store/auth";
import { ProjectSelector } from "./ProjectSelector";

export default function Navbar() {
  const { user, logout } = useAuthStore();
  const initials = user?.name
    ?.split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-white/5 bg-bg/70 px-4 backdrop-blur-xl md:px-6">
      <ProjectSelector />
      <div className="relative flex-1 max-w-lg">
        <Search
          size={14}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
        />
        <input
          type="search"
          placeholder="Search tasks, projects, people…"
          className="h-9 w-full rounded-xl border border-white/5 bg-surface/60 pl-9 pr-3 text-sm placeholder:text-text-muted/60 focus:border-primary/40 focus:outline-none focus:ring-2 focus:ring-primary/20"
        />
      </div>

      <NotificationDropdown />

      <div className="flex items-center gap-3 rounded-xl border border-white/5 bg-surface/60 px-2 py-1.5">
        <div className="grid h-7 w-7 place-items-center rounded-lg bg-primary-grad text-xs font-semibold">
          {initials ?? "?"}
        </div>
        <div className="hidden text-left sm:block">
          <div className="text-xs font-medium leading-none">{user?.name}</div>
          <div className="text-[11px] leading-none text-text-muted">{user?.title ?? user?.role}</div>
        </div>
        <button
          onClick={() => logout()}
          className="ml-1 grid h-7 w-7 place-items-center rounded-lg text-text-muted hover:text-white"
          aria-label="Sign out"
        >
          <LogOut size={14} />
        </button>
      </div>
    </header>
  );
}
