import type { ReactNode } from "react";

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-[var(--radius-panel)] border border-dashed border-rule-strong bg-surface/60 px-6 py-8">
      <h3 className="text-lg font-semibold">{title}</h3>
      {children ? <div className="max-w-prose text-graphite">{children}</div> : null}
      {action}
    </div>
  );
}
