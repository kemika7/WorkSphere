import { useEffect } from "react";
import { Outlet } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";

import { useNotificationsRealtime } from "../../hooks/useNotifications";
import { useProjectAnalyticsRealtime } from "../../hooks/useProjectAnalytics";
import { useTaskWebsocketSync } from "../../hooks/useTasks";
import { api } from "../../lib/api";
import { useProjectStore } from "../../store/project";
import type { Project } from "../../types";
import Navbar from "./Navbar";
import Sidebar from "./Sidebar";

export default function DashboardLayout() {
  useTaskWebsocketSync();
  useNotificationsRealtime();
  useProjectAnalyticsRealtime();

  // Auto-select a project (used to live in <ProjectSelector>, which was removed
  // from the navbar). Without this, the dashboard sits on its empty state even
  // when projects exist.
  const { data: projects } = useQuery({
    queryKey: ["projects"],
    queryFn: () => api.get<Project[]>("/projects"),
  });
  const selectedId = useProjectStore((s) => s.selectedProjectId);
  const setSelected = useProjectStore((s) => s.setSelectedProject);
  useEffect(() => {
    if (!projects || projects.length === 0) return;
    if (!selectedId || !projects.some((p) => p.id === selectedId)) {
      setSelected(projects[0].id);
    }
  }, [projects, selectedId, setSelected]);

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Navbar />
        <main className="flex-1 px-4 py-6 md:px-8 md:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
