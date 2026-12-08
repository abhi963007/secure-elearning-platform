import Link from "next/link";
import { cn } from "../ui/cn";

/** Brand mark: a filled answer bubble — the one shape every student knows from an OMR sheet. */
export function Wordmark({ href = "/", className, tone = "ink" }: { href?: string; className?: string; tone?: "ink" | "light" }) {
  const name = process.env.APP_NAME ?? "Secure Classroom";
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2.5 font-display text-lg font-semibold tracking-tight", tone === "light" ? "text-white" : "text-ink", className)}>
      <span aria-hidden className="relative inline-flex size-6 items-center justify-center rounded-full border-2 border-current">
        <span className="size-3 rounded-full bg-marker" />
      </span>
      {name}
    </Link>
  );
}
