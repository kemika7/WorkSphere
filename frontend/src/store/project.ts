import { create } from "zustand";

const PROJECT_KEY = "ws.selected_project_id";
const TIMEFRAME_KEY = "ws.timeframe_days";

export const TIMEFRAMES = [7, 14, 30, 90] as const;
export type TimeframeDays = (typeof TIMEFRAMES)[number];

// localStorage access can throw in private mode / strict CSP / SSR.
// Wrap so a single bad call never breaks the whole bundle.
function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

function readTimeframe(fallback: TimeframeDays): TimeframeDays {
  const raw = safeGet(TIMEFRAME_KEY);
  const n = raw ? Number.parseInt(raw, 10) : NaN;
  return (TIMEFRAMES as readonly number[]).includes(n) ? (n as TimeframeDays) : fallback;
}

interface ProjectState {
  selectedProjectId: string | null;
  timeframeDays: TimeframeDays;
  setSelectedProject: (id: string | null) => void;
  setTimeframe: (days: TimeframeDays) => void;
}

export const useProjectStore = create<ProjectState>((set) => ({
  selectedProjectId: safeGet(PROJECT_KEY),
  timeframeDays: readTimeframe(14),
  setSelectedProject: (id) => {
    safeSet(PROJECT_KEY, id);
    set({ selectedProjectId: id });
  },
  setTimeframe: (days) => {
    safeSet(TIMEFRAME_KEY, String(days));
    set({ timeframeDays: days });
  },
}));
