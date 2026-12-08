import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Wordmark } from "@/components/brand/wordmark";
import { getCurrentSession } from "@/server/auth/session";

export const metadata: Metadata = { title: "Sign in" };

const ERRORS: Record<string, string> = {
  blocked: "This account has been turned off by your institute. Contact them to get access back.",
  account_conflict: "This email is already linked to a different Google account. Contact your institute.",
  invalid_state: "Your sign-in took too long or was opened in another tab. Try signing in again.",
  google_failed: "Google didn't complete the sign-in. Try again.",
  rate_limited: "Too many sign-in attempts. Wait a minute and try again.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const s = await getCurrentSession();
  if (s) redirect(s.user.role === "ADMIN" ? "/admin" : "/dashboard");
  const { error } = await searchParams;
  const message = error ? (ERRORS[error] ?? "Sign-in failed. Try again.") : null;

  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.15fr_1fr]">
      <section className="relative flex flex-col justify-between overflow-hidden bg-ink px-6 py-8 text-white sm:px-12 lg:py-12">
        <Wordmark tone="light" />
        <div className="relative z-10 my-14 max-w-xl">
          <h1 className="text-[2.5rem] font-semibold leading-[1.05] sm:text-6xl">
            Your classes and tests, kept safe on <span className="rounded-md bg-marker px-2 text-ink [box-decoration-break:clone]">one device</span>.
          </h1>
          <p className="mt-6 max-w-md text-lg text-white/75">
            Watch recorded lessons, take timed papers and see your marks the moment you submit.
          </p>
        </div>
        <AnswerRow />
      </section>

      <section className="flex items-center justify-center px-6 py-14 sm:px-12">
        <div className="w-full max-w-sm">
          <h2 className="text-2xl font-semibold">Sign in</h2>
          <p className="mt-2 text-graphite">Use the Google account your institute registered.</p>

          {message ? (
            <p role="alert" className="mt-6 rounded-[var(--radius-control)] border border-danger/25 bg-danger-wash px-4 py-3 text-sm text-danger">
              {message}
            </p>
          ) : null}

          {/* Plain link: the OAuth flow starts with a server redirect, so no client JS is involved. */}
          <a
            href="/api/auth/google"
            className="mt-8 flex h-12 w-full items-center justify-center gap-3 rounded-[var(--radius-control)] border border-rule-strong bg-surface font-medium text-ink shadow-[var(--shadow-lift)] transition-colors hover:border-ink-soft"
          >
            <GoogleIcon />
            Continue with Google
          </a>

          <div className="mt-10 border-t border-rule pt-6 text-sm leading-relaxed text-graphite">
            <p>
              Your account works on one phone or one computer. The first device you sign in on becomes your device.
            </p>
            <p className="mt-3">Changing phones? Sign in on the new one and send a request — your institute will approve it.</p>
          </div>
        </div>
      </section>
    </main>
  );
}

/** A row of answer bubbles along the bottom of the panel, one marked — the OMR sheet motif. */
function AnswerRow() {
  const letters = ["A", "B", "C", "D"];
  return (
    <div aria-hidden className="flex items-center gap-3 text-white/50">
      <span className="font-display text-sm tabular">Q.01</span>
      {letters.map((l) => (
        <span
          key={l}
          className={
            l === "C"
              ? "flex size-9 items-center justify-center rounded-full bg-marker font-semibold text-ink"
              : "flex size-9 items-center justify-center rounded-full border border-white/30 text-sm"
          }
        >
          {l}
        </span>
      ))}
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
