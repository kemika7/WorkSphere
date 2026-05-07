import clsx from "clsx";
import { forwardRef, type InputHTMLAttributes } from "react";

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export const Input = forwardRef<HTMLInputElement, Props>(function Input(
  { label, hint, error, className, id, ...rest },
  ref,
) {
  const inputId = id ?? rest.name;
  return (
    <label htmlFor={inputId} className="block">
      {label && (
        <span className="mb-1 block text-xs font-medium text-text-muted">{label}</span>
      )}
      <input
        ref={ref}
        id={inputId}
        className={clsx(
          "w-full rounded-xl border border-white/5 bg-surface/70 px-3 py-2.5 text-sm",
          "placeholder:text-text-muted/60",
          "focus:border-primary/60 focus:outline-none focus:ring-2 focus:ring-primary/30",
          error && "border-danger/60 focus:border-danger focus:ring-danger/30",
          className,
        )}
        {...rest}
      />
      {(hint || error) && (
        <span
          className={clsx(
            "mt-1 block text-xs",
            error ? "text-danger" : "text-text-muted",
          )}
        >
          {error ?? hint}
        </span>
      )}
    </label>
  );
});
