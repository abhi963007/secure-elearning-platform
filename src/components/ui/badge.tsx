import type { ReactNode } from "react";
import { cn } from "./cn";

type Tone = "neutral" | "good" | "bad" | "warn" | "info";
const tones: Record<Tone, string> = {
  neutral: "bg-paper text-graphite ring-rule-strong",
  good: "bg-success-wash text-success ring-success/25",
  bad: "bg-danger-wash text-danger ring-danger/25",
  warn: "bg-marker-wash text-[#8a5a00] ring-marker/60",
  info: "bg-pen-wash text-pen-dark ring-pen/25",
};

export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[0.8125rem] font-medium ring-1 ring-inset whitespace-nowrap",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
