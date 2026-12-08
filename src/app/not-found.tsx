import { LinkButton } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[70dvh] max-w-xl flex-col justify-center px-6">
      <p className="font-display text-6xl font-semibold text-mist">404</p>
      <h1 className="mt-4 text-3xl font-semibold">This page doesn&apos;t exist</h1>
      <p className="mt-3 text-lg text-graphite">The link may be old, or the item was removed.</p>
      <LinkButton href="/" variant="secondary" className="mt-8 self-start">
        Go home
      </LinkButton>
    </main>
  );
}
