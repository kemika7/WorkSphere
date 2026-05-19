import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";

import { GitHubButton } from "../components/auth/GitHubButton";
import { OtpModal } from "../components/auth/OtpModal";
import { PasswordStrength, evaluatePassword } from "../components/auth/PasswordStrength";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { ApiError } from "../lib/api";
import { useAuthStore } from "../store/auth";

export default function Register() {
  const { user, register, loading } = useAuthStore();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [showOtp, setShowOtp] = useState(false);

  if (user && !showOtp) return <Navigate to="/dashboard" replace />;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (evaluatePassword(password).score < 3) {
      setError("Please choose a stronger password");
      return;
    }
    try {
      await register(email, password, name);
      // Server already issued a session AND sent a verification OTP.
      setShowOtp(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Could not create account");
    }
  }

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
          <h1 className="font-display text-2xl font-semibold">Create your workspace</h1>
          <p className="mt-1 text-sm text-text-muted">Free during the beta</p>
        </div>

        <div className="space-y-4">
          <GitHubButton prominent label="Sign in with GitHub" />
          <p className="text-center text-[11px] text-text-muted">
            Recommended — WorkSphere syncs with your repos, commits, and PRs.
          </p>

          <div className="flex items-center gap-3 py-1 text-[11px] uppercase tracking-wide text-text-muted">
            <span className="h-px flex-1 bg-white/10" />
            or sign up with email
            <span className="h-px flex-1 bg-white/10" />
          </div>

          <Input
            label="Full name"
            name="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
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
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={8}
            required
            hint="At least 8 chars, with uppercase, number, and symbol"
            error={error ?? undefined}
          />
          <PasswordStrength value={password} />
          <Button type="submit" variant="ghost" className="w-full" disabled={loading}>
            {loading ? "Creating…" : "Create account with email"}
          </Button>
        </div>

        <p className="mt-6 text-center text-xs text-text-muted">
          Already have an account?{" "}
          <Link to="/login" className="text-primary hover:underline">
            Sign in
          </Link>
        </p>
      </motion.form>

      <OtpModal
        email={email}
        purpose="register"
        open={showOtp}
        onClose={() => {
          setShowOtp(false);
          navigate("/dashboard");
        }}
        onSuccess={() => {
          setShowOtp(false);
          navigate("/dashboard");
        }}
        title="Verify your email"
        description="We sent a 6-digit code to confirm your address. You can also do this later from Profile."
      />
    </div>
  );
}
