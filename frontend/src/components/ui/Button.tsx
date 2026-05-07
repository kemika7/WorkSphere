import clsx from "clsx";
import { forwardRef, type ButtonHTMLAttributes } from "react";

type Variant = "primary" | "ghost" | "danger";

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: "sm" | "md";
}

const VARIANTS: Record<Variant, string> = {
  primary:
    "bg-primary-grad text-white shadow-glow hover:opacity-90 disabled:opacity-50",
  ghost:
    "bg-white/5 text-text hover:bg-white/10 border border-white/5 disabled:opacity-50",
  danger:
    "bg-danger/90 text-white hover:bg-danger disabled:opacity-50",
};

export const Button = forwardRef<HTMLButtonElement, Props>(function Button(
  { className, variant = "primary", size = "md", ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      className={clsx(
        "inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-all duration-150 active:scale-[0.98]",
        size === "sm" ? "h-8 px-3 text-xs" : "h-10 px-4 text-sm",
        VARIANTS[variant],
        className,
      )}
      {...rest}
    />
  );
});
