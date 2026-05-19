import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";

import { GitHubButton } from "../components/auth/GitHubButton";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { ApiError } from "../lib/api";
import { useAuthStore } from "../store/auth";

export default function Login() {
  const user = useAuthStore((s) => s.user);
  const login = useAuthStore((s) => s.login);
  const loading = useAuthStore((s) => s.loading);
  const navigate = useNavigate();
  const [email, setEmail] = useState("demo@worksphere.dev");
  const [password, setPassword] = useState("demo1234");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to="/dashboard" replace />;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate("/dashboard");
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) setError("Wrong email or password.");
        else if (err.status === 0)
          setError("Could not reach the server. Is the backend running?");
        else setError(err.detail || `Sign-in failed (HTTP ${err.status}).`);
      } else {
        setError("Unexpected error. Open the console for details.");
        // eslint-disable-next-line no-console
        console.error("login error", err);
      }
    } finally {
      setSubmitting(false);
    }
  }

  const disabled = loading || submitting;

  return (
    <div className="grid min-h-screen place-items-center px-4">
      <motion.form
        onSubmit={onSubmit}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="glass w-full max-w-md p-8"
      >
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 h-10 w-10 rounded-full bg-primary-grad shadow-glow" />
          <h1 className="font-display text-2xl font-semibold">Welcome back</h1>
          <p className="mt-1 text-sm text-text-muted">Sign in to your WorkSphere</p>
        </div>

        <div className="space-y-4">
          <GitHubButton prominent />
          <p className="text-center text-[11px] text-text-muted">
            Recommended — WorkSphere syncs with your GitHub activity.
          </p>

          <div className="flex items-center gap-3 py-1 text-[11px] uppercase tracking-wide text-text-muted">
            <span className="h-px flex-1 bg-white/10" />
            or sign in with email
            <span className="h-px flex-1 bg-white/10" />
          </div>

          <Input
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <Input
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          {error && (
            <p className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
              {error}
            </p>
          )}
          <div className="text-right">
            <Link to="/forgot-password" className="text-xs text-primary hover:underline">
              Forgot password?
            </Link>
          </div>
          <Button type="submit" variant="ghost" className="w-full" disabled={disabled}>
            {disabled ? "Signing in…" : "Sign in with email"}
          </Button>
        </div>

        <p className="mt-6 text-center text-xs text-text-muted">
          New here?{" "}
          <Link to="/register" className="text-primary hover:underline">
            Create an account
          </Link>
        </p>
      </motion.form>
    </div>
  );
}
