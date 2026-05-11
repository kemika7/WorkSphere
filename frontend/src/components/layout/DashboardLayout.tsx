import { Outlet } from "react-router-dom";

import { useNotificationsRealtime } from "../../hooks/useNotifications";
import { useProjectAnalyticsRealtime } from "../../hooks/useProjectAnalytics";
import { useTaskWebsocketSync } from "../../hooks/useTasks";
import Navbar from "./Navbar";
import Sidebar from "./Sidebar";

export default function DashboardLayout() {
  useTaskWebsocketSync();
  useNotificationsRealtime();
  useProjectAnalyticsRealtime();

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
