"use client";

import { useEffect } from "react";

const BLOCKED_COMBOS = (e: KeyboardEvent) => {
  const k = e.key.toLowerCase();
  const mod = e.ctrlKey || e.metaKey;
  if (k === "f12" || k === "printscreen") return true;
  if (mod && e.shiftKey && ["i", "j", "c", "k", "s", "3", "4", "5"].includes(k)) return true; // devtools + macOS screenshots
  if (mod && ["u", "s", "p", "c", "x", "a"].includes(k)) {
    const t = e.target as HTMLElement | null;
    // Let people copy/select inside form fields they type into.
    if ((k === "c" || k === "x" || k === "a") && t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return false;
    return true;
  }
  return false;
};

/**
 * Browser-level deterrents for protected screens. These raise the effort needed to copy content;
 * they are not a substitute for DRM (which protects video) and cannot stop OS-level screenshots.
 */
export function ContentGuard() {
  useEffect(() => {
    const root = document.documentElement;
    const stop = (e: Event) => {
      const t = e.target as HTMLElement | null;
      if (e.type !== "contextmenu" && t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
      e.preventDefault();
    };
    const onKey = (e: KeyboardEvent) => {
      if (BLOCKED_COMBOS(e)) {
        e.preventDefault();
        e.stopPropagation();
        if (e.key.toLowerCase() === "printscreen") {
          navigator.clipboard?.writeText("").catch(() => undefined);
          shield(true);
          setTimeout(() => shield(document.hasFocus() ? false : true), 1200);
        }
      }
    };
    const shield = (on: boolean) => root.setAttribute("data-shielded", on ? "true" : "false");
    const onBlur = () => shield(true);
    const onFocus = () => shield(false);
    const onVis = () => shield(document.visibilityState !== "visible");

    document.addEventListener("contextmenu", stop);
    document.addEventListener("copy", stop);
    document.addEventListener("cut", stop);
    document.addEventListener("dragstart", stop);
    document.addEventListener("selectstart", stop);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("keyup", onKey, true);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("contextmenu", stop);
      document.removeEventListener("copy", stop);
      document.removeEventListener("cut", stop);
      document.removeEventListener("dragstart", stop);
      document.removeEventListener("selectstart", stop);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKey, true);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVis);
      shield(false);
    };
  }, []);
  return null;
}
