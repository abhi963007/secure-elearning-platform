import { count, eq } from "drizzle-orm";
import { LogOut } from "lucide-react";
import { AdminNav } from "@/components/admin/nav";
import { Wordmark } from "@/components/brand/wordmark";
import { Avatar } from "@/components/ui/avatar";
import { requireAdmin } from "@/server/auth/guards";
import { logoutAction } from "@/server/actions/student";
import { db } from "@/server/db";
import { deviceChangeRequests } from "@/server/db/schema";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireAdmin();
  const [pending] = await db
    .select({ n: count() })
    .from(deviceChangeRequests)
    .where(eq(deviceChangeRequests.status, "PENDING"));

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="bg-ink text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col">
        <div className="flex items-center justify-between px-4 py-4 lg:px-5 lg:py-6">
          <Wordmark href="/admin" tone="light" />
          <span className="rounded-full border border-white/25 px-2 text-xs text-white/70 lg:hidden">Admin</span>
        </div>
        <div className="px-3 pb-3 lg:flex-1">
          <AdminNav pendingDevices={pending?.n ?? 0} />
        </div>
        <div className="hidden items-center gap-3 border-t border-white/10 px-5 py-4 lg:flex">
          <Avatar name={user.name} email={user.email} image={user.image} size={32} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{user.name ?? "Admin"}</p>
            <p className="truncate text-xs text-white/60">{user.email}</p>
          </div>
          <form action={logoutAction}>
            <button type="submit" className="rounded-md p-1.5 text-white/60 hover:bg-white/10 hover:text-white">
              <LogOut className="size-4" aria-hidden />
              <span className="sr-only">Sign out</span>
            </button>
          </form>
        </div>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
