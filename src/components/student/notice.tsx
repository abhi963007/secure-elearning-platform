import { LinkButton } from "../ui/button";

export function AccessNotice({ message }: { message: string }) {
  return (
    <main className="mx-auto max-w-xl px-6 py-20">
      <h1 className="text-3xl font-semibold">Not available</h1>
      <p className="mt-3 text-lg text-graphite">{message}</p>
      <LinkButton href="/dashboard" variant="secondary" className="mt-8">
        Go to my courses
      </LinkButton>
    </main>
  );
}
