"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-[70dvh] max-w-xl flex-col justify-center px-6">
      <h1 className="text-3xl font-semibold">Something went wrong</h1>
      <p className="mt-3 text-lg text-graphite">
        The page couldn&apos;t load. Try again — if it keeps happening, share this code with support:{" "}
        <code className="rounded bg-surface px-1.5 py-0.5 text-base">{error.digest ?? "n/a"}</code>
      </p>
      <Button onClick={reset} className="mt-8 self-start">
        Try again
      </Button>
    </main>
  );
}
