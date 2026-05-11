import { useEffect, useRef, useState, type FormEvent } from "react";
import { motion } from "framer-motion";

import { Button } from "../ui/Button";
import { ApiError, api } from "../../lib/api";
import type { OtpPurpose, OtpVerifyResponse } from "../../types";

interface Props {
  email: string;
  purpose: OtpPurpose;
  open: boolean;
  onClose: () => void;
  onSuccess: (res: OtpVerifyResponse) => void;
  title?: string;
  description?: string;
}

export function OtpModal({
  email,
  purpose,
  open,
  onClose,
  onSuccess,
  title = "Verify your email",
  description,
}: Props) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setCode("");
      setError(null);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function send() {
    setError(null);
    setLoading(true);
    try {
      await api.post("/auth/send-otp", { email, purpose }, { auth: false });
      setCooldown(30);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Could not send code");
    } finally {
      setLoading(false);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.post<OtpVerifyResponse>(
        "/auth/verify-otp",
        { email, purpose, code },
        { auth: false },
      );
      onSuccess(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Invalid or expired code");
    } finally {
      setLoading(false);
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-bg/70 px-4 backdrop-blur-sm">
      <motion.form
        onSubmit={submit}
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.18 }}
        className="glass w-full max-w-sm p-6"
      >
        <h2 className="font-display text-lg font-semibold">{title}</h2>
        <p className="mt-1 text-xs text-text-muted">
          {description ?? <>We sent a 6-digit code to <span className="text-text">{email}</span>.</>}
        </p>

        <input
          ref={inputRef}
          name="otp"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 8))}
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="123456"
          className="mt-4 w-full rounded-xl border border-white/5 bg-surface/70 px-3 py-3 text-center font-mono text-lg tracking-widest focus:border-primary/60 focus:outline-none focus:ring-2 focus:ring-primary/30"
        />

        {error && <p className="mt-2 text-xs text-danger">{error}</p>}

        <div className="mt-4 flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={send}
            disabled={loading || cooldown > 0}
          >
            {cooldown > 0 ? `Resend in ${cooldown}s` : "Send / resend code"}
          </Button>
          <div className="ml-auto flex gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={loading || code.length < 4}>
              {loading ? "Verifying…" : "Verify"}
            </Button>
          </div>
        </div>
      </motion.form>
    </div>
  );
}
