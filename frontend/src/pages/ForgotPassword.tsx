import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";

import { OtpModal } from "../components/auth/OtpModal";
import { PasswordStrength, evaluatePassword } from "../components/auth/PasswordStrength";
import { Button } from "../components/ui/Button";
import { Input } from "../components/ui/Input";
import { ApiError, api } from "../lib/api";

type Step = "email" | "otp" | "reset" | "done";

export default function ForgotPassword() {
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resetToken, setResetToken] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const navigate = useNavigate();

  async function requestCode(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await api.post(
        "/auth/forgot-password",
        { email },
        { auth: false },
      );
      setStep("otp");
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Could not send code");
    } finally {
      setLoading(false);
    }
  }

  async function submitReset(e: FormEvent) {
    e.preventDefault();
    if (!resetToken) return;
    if (evaluatePassword(newPassword).score < 3) {
      setError("Please choose a stronger password");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await api.post(
        "/auth/reset-password",
        { reset_token: resetToken, new_password: newPassword },
        { auth: false },
      );
      setStep("done");
      setTimeout(() => navigate("/login"), 1500);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Could not reset password");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-screen place-items-center px-4">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="glass w-full max-w-md p-8"
      >
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 h-10 w-10 rounded-full bg-primary-grad shadow-glow" />
          <h1 className="font-display text-2xl font-semibold">Forgot password</h1>
          <p className="mt-1 text-sm text-text-muted">
            {step === "reset"
              ? "Choose a new password"
              : "We'll email you a one-time code"}
          </p>
        </div>

        {step === "email" && (
          <form onSubmit={requestCode} className="space-y-4">
            <Input
              label="Email"
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              error={error ?? undefined}
            />
            <Button type="submit" className="w-full" disabled={loading || !email}>
              {loading ? "Sending…" : "Send code"}
            </Button>
          </form>
        )}

        {step === "reset" && (
          <form onSubmit={submitReset} className="space-y-4">
            <Input
              label="New password"
              name="new_password"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              error={error ?? undefined}
            />
            <PasswordStrength value={newPassword} />
            <Button type="submit" className="w-full" disabled={loading || !newPassword}>
              {loading ? "Updating…" : "Reset password"}
            </Button>
          </form>
        )}

        {step === "done" && (
          <p className="text-center text-sm text-success">
            Password updated. Redirecting to sign-in…
          </p>
        )}

        <p className="mt-6 text-center text-xs text-text-muted">
          Remembered it?{" "}
          <Link to="/login" className="text-primary hover:underline">
            Back to sign in
          </Link>
        </p>
      </motion.div>

      <OtpModal
        email={email}
        purpose="password_reset"
        open={step === "otp"}
        onClose={() => setStep("email")}
        onSuccess={(res) => {
          if (res.reset_token) {
            setResetToken(res.reset_token);
            setStep("reset");
          }
        }}
        title="Enter reset code"
      />
    </div>
  );
}
