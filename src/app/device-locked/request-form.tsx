"use client";

import { useActionState } from "react";
import { Field, Textarea } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { cancelPendingDeviceAction, requestDeviceChangeAction } from "@/server/actions/student";

export function DeviceRequestForm() {
  const [state, action] = useActionState(requestDeviceChangeAction, null);

  if (state?.ok) {
    return (
      <div className="mt-8 rounded-[var(--radius-panel)] border border-success/25 bg-success-wash p-5">
        <h2 className="text-lg font-semibold text-success">Request sent</h2>
        <p className="mt-1 text-ink-soft">
          Your institute will review it. Once approved, sign in again on this device.
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="mt-8 flex flex-col gap-4">
      <Field label="Why are you changing device?" htmlFor="reason" hint="For example: “My old phone broke” or “Switching to my laptop for exams”.">
        <Textarea id="reason" name="reason" required minLength={5} maxLength={500} rows={3} />
      </Field>
      <FormMessage state={state} />
      <div className="flex flex-wrap gap-3">
        <SubmitButton pendingText="Sending…">Send request</SubmitButton>
        <button
          type="submit"
          formAction={cancelPendingDeviceAction}
          formNoValidate
          className="h-10 px-4 text-[0.9375rem] font-medium text-graphite hover:text-ink"
        >
          Use a different account
        </button>
      </div>
    </form>
  );
}
