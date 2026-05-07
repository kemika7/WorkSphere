import { type ReactNode } from "react";
import { Navigate } from "react-router-dom";

import { useAuthStore } from "../../store/auth";

export default function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, hydrated } = useAuthStore();

  if (!hydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center text-text-muted">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}
