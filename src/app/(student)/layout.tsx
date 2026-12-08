import { LogOut } from "lucide-react";
import { Wordmark } from "@/components/brand/wordmark";
import { ContentGuard } from "@/components/protection/content-guard";
import { Avatar } from "@/components/ui/avatar";
import { requireStudent } from "@/server/auth/guards";
import { logoutAction } from "@/server/actions/student";

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireStudent();
  return (
    <div className="flex min-h-dvh flex-col">
      <ContentGuard />
      <header className="sticky top-0 z-30 border-b border-rule bg-surface/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Wordmark href="/dashboard" />
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium leading-tight">{user.name ?? user.email}</p>
              <p className="text-[0.8125rem] leading-tight text-graphite">{user.email}</p>
            </div>
            <Avatar name={user.name} email={user.email} image={user.image} />
            <form action={logoutAction}>
              <button
                type="submit"
                className="inline-flex h-9 items-center gap-2 rounded-[var(--radius-control)] px-2.5 text-sm text-graphite hover:bg-paper hover:text-ink"
              >
                <LogOut className="size-4" aria-hidden />
                <span className="hidden sm:inline">Sign out</span>
                <span className="sr-only sm:hidden">Sign out</span>
              </button>
            </form>
          </div>
        </div>
      </header>
      <div data-protected className="flex-1">
        {children}
      </div>
    </div>
  );
}
