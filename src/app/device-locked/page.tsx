import type { Metadata } from "next";
import { Smartphone } from "lucide-react";
import { Wordmark } from "@/components/brand/wordmark";
import { LinkButton } from "@/components/ui/button";
import { readPendingDevice } from "@/server/services/device-requests";
import { formatRelative } from "@/lib/format";
import { DeviceRequestForm } from "./request-form";

export const metadata: Metadata = { title: "New device" };

export default async function DeviceLockedPage() {
  const ctx = await readPendingDevice();

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col px-6 py-8">
      <Wordmark href="/login" />
      <div className="mt-16 flex-1">
        <span className="inline-flex size-12 items-center justify-center rounded-full bg-marker-wash text-[#8a5a00]">
          <Smartphone className="size-6" aria-hidden />
        </span>
        <h1 className="mt-5 text-3xl font-semibold sm:text-4xl">This isn&apos;t your registered device</h1>

        {!ctx ? (
          <>
            <p className="mt-4 text-lg text-graphite">
              This page has expired. Sign in again from the device you want to use, then send your request.
            </p>
            <LinkButton href="/login" className="mt-8">
              Back to sign in
            </LinkButton>
          </>
        ) : (
          <>
            <p className="mt-4 text-lg text-graphite">
              <strong className="font-semibold text-ink">{ctx.user.email}</strong> is set up on another phone or computer.
              To use this <strong className="font-semibold text-ink">{ctx.pending.label}</strong> instead, ask your institute
              to switch your device. Your old device will stop working once they approve.
            </p>

            {ctx.existingRequest ? (
              <p className="mt-6 rounded-[var(--radius-control)] border border-pen/25 bg-pen-wash px-4 py-3 text-sm text-pen-dark">
                You sent a request {formatRelative(ctx.existingRequest.createdAt)}. It&apos;s waiting for approval — sending
                again replaces it.
              </p>
            ) : null}

            <DeviceRequestForm />
          </>
        )}
      </div>
    </main>
  );
}
