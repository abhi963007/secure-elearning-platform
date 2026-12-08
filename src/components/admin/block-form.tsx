"use client";

import { useActionState } from "react";
import { Input } from "../ui/field";
import { FormMessage } from "../ui/form-message";
import { SubmitButton } from "../ui/submit-button";
import { blockStudentAction } from "@/server/actions/admin";

export function BlockForm({ userId, blocked }: { userId: string; blocked: boolean }) {
  const [state, action] = useActionState(blockStudentAction, null);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="block" value={blocked ? "false" : "true"} />
      {!blocked ? (
        <Input name="reason" placeholder="Reason (optional, only you see this)" maxLength={300} aria-label="Reason for blocking" />
      ) : null}
      <FormMessage state={state} />
      <div>
        <SubmitButton variant={blocked ? "secondary" : "danger"} pendingText={blocked ? "Unblocking…" : "Blocking…"}>
          {blocked ? "Unblock account" : "Block account now"}
        </SubmitButton>
      </div>
    </form>
  );
}
