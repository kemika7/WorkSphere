import clsx from "clsx";
import { useMemo } from "react";

interface Props {
  value: string;
  className?: string;
}

interface Result {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  hint: string;
}

export function evaluatePassword(pw: string): Result {
  let score = 0;
  const checks = [
    pw.length >= 8,
    /[A-Z]/.test(pw),
    /[a-z]/.test(pw),
    /\d/.test(pw),
    /[^A-Za-z0-9]/.test(pw),
  ];
  score = checks.filter(Boolean).length;
  // Boost slightly for length; cap at 4.
  if (pw.length >= 12 && score >= 4) score = 5;
  const final = Math.min(score, 4) as Result["score"];

  if (!pw) return { score: 0, label: "—", hint: "" };
  const meta: Record<number, { label: string; hint: string }> = {
    0: { label: "Too weak", hint: "Add length and variety" },
    1: { label: "Weak", hint: "Mix in uppercase, numbers, symbols" },
    2: { label: "Fair", hint: "Almost there — add one more class" },
    3: { label: "Good", hint: "Nice — consider a longer phrase" },
    4: { label: "Strong", hint: "Looks solid" },
  };
  return { score: final, ...meta[final] };
}

const COLORS = [
  "bg-white/10",
  "bg-danger/80",
  "bg-warning/80",
  "bg-primary/80",
  "bg-success/80",
];

export function PasswordStrength({ value, className }: Props) {
  const { score, label, hint } = useMemo(() => evaluatePassword(value), [value]);

  return (
    <div className={clsx("space-y-1", className)} aria-live="polite">
      <div className="flex gap-1">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className={clsx(
              "h-1 flex-1 rounded-full transition-colors duration-150",
              i <= score ? COLORS[score] : "bg-white/10",
            )}
          />
        ))}
      </div>
      {value && (
        <p className="text-[11px] text-text-muted">
          <span className="font-medium text-text">{label}</span>
          {hint && <> — {hint}</>}
        </p>
      )}
    </div>
  );
}
