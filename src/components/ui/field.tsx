import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";

const control =
  "w-full rounded-[var(--radius-control)] border border-rule-strong bg-surface px-3 text-[0.9375rem] text-ink placeholder:text-mist transition-colors hover:border-graphite focus:border-pen focus:outline-none focus:ring-3 focus:ring-pen/15 disabled:bg-paper";

export function Field({
  label,
  hint,
  children,
  className,
  htmlFor,
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
  htmlFor?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-sm font-medium text-ink-soft">
        {label}
      </label>
      {children}
      {hint ? <p className="text-[0.8125rem] leading-snug text-graphite">{hint}</p> : null}
    </div>
  );
}

export function Input({ className, ...p }: ComponentProps<"input">) {
  return <input className={cn(control, "h-10", className)} {...p} />;
}

export function Textarea({ className, ...p }: ComponentProps<"textarea">) {
  return <textarea className={cn(control, "min-h-24 py-2 leading-relaxed", className)} {...p} />;
}

export function Select({ className, ...p }: ComponentProps<"select">) {
  return <select className={cn(control, "h-10 pr-8", className)} {...p} />;
}

export function Toggle({ label, hint, ...p }: ComponentProps<"input"> & { label: string; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-[var(--radius-control)] py-1">
      <input type="checkbox" className="peer sr-only" {...p} />
      <span
        aria-hidden
        className="relative mt-0.5 h-5 w-9 shrink-0 rounded-full bg-rule-strong transition-colors peer-checked:bg-pen peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-pen after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-4"
      />
      <span className="flex flex-col">
        <span className="text-[0.9375rem] text-ink">{label}</span>
        {hint ? <span className="text-[0.8125rem] text-graphite">{hint}</span> : null}
      </span>
    </label>
  );
}
