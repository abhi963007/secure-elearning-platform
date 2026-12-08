"use client";

import { useEffect, useRef } from "react";

/**
 * Moving identity watermark (name + email + time). It drifts to a new random spot every few seconds,
 * so a phone-camera recording or screenshot always carries the viewer's identity.
 * Positioned with the CSSOM (allowed under our CSP) and ignored by pointer events and assistive tech.
 */
export function Watermark({
  name,
  email,
  density = 2,
  tone = "light",
}: {
  name: string;
  email: string;
  density?: number;
  /** light: over video; dark: over a white page */
  tone?: "light" | "dark";
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = ref.current;
    if (!host) return;
    const marks = Array.from(host.querySelectorAll<HTMLSpanElement>("[data-mark]"));
    const stamp = host.querySelectorAll<HTMLSpanElement>("[data-time]");
    const move = () => {
      const now = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date());
      stamp.forEach((s) => (s.textContent = now));
      marks.forEach((m, i) => {
        const band = 100 / marks.length;
        const top = band * i + Math.random() * (band - 12) + 4;
        const left = Math.random() * 62 + 4;
        m.style.top = `${top}%`;
        m.style.left = `${left}%`;
        m.style.transform = `rotate(${Math.random() * 14 - 7}deg)`;
      });
    };
    move();
    const t = setInterval(move, 4500);
    return () => clearInterval(t);
  }, []);

  return (
    <div ref={ref} aria-hidden className="pointer-events-none absolute inset-0 z-20 overflow-hidden select-none">
      {Array.from({ length: density }).map((_, i) => (
        <span
          key={i}
          data-mark
          className={`absolute flex flex-col text-[11px] ${tone === "light" ? "text-white/45 mix-blend-difference" : "text-ink/[0.13]"} leading-tight font-semibold transition-[top,left,transform] duration-[2500ms] ease-in-out sm:text-[13px]`}
        >
          <span>{name}</span>
          <span>{email}</span>
          <span data-time />
        </span>
      ))}
    </div>
  );
}
