"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, BookOpen, LayoutDashboard, Smartphone, Users } from "lucide-react";
import { cn } from "../ui/cn";

const items = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/admin/students", label: "Students", icon: Users },
  { href: "/admin/device-requests", label: "Device requests", icon: Smartphone, badge: "devices" as const },
  { href: "/admin/courses", label: "Courses & tests", icon: BookOpen },
  { href: "/admin/activity", label: "Activity log", icon: Activity },
];

export function AdminNav({ pendingDevices }: { pendingDevices: number }) {
  const path = usePathname();
  return (
    <nav aria-label="Admin" className="flex gap-1 overflow-x-auto lg:flex-col">
      {items.map((it) => {
        const active = it.exact ? path === it.href : path.startsWith(it.href) || (it.href === "/admin/courses" && path.startsWith("/admin/tests"));
        const Icon = it.icon;
        return (
          <Link
            key={it.href}
            href={it.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex shrink-0 items-center gap-3 rounded-[var(--radius-control)] px-3 py-2 text-[0.9375rem] transition-colors",
              active ? "bg-white/10 font-medium text-white" : "text-white/65 hover:bg-white/5 hover:text-white",
            )}
          >
            <Icon className="size-[18px]" aria-hidden />
            <span className="flex-1">{it.label}</span>
            {it.badge && pendingDevices > 0 ? (
              <span className="rounded-full bg-marker px-2 text-xs font-semibold leading-5 text-ink tabular">{pendingDevices}</span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
