"use client";

import { useActionState, useRef, useState } from "react";
import Link from "next/link";
import { Field, Input, Select, Textarea } from "../ui/field";
import { FormMessage } from "../ui/form-message";
import { SubmitButton } from "../ui/submit-button";
import { grantAccessAction } from "@/server/actions/admin";

const todayIST = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
function addMonths(iso: string, months: number) {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  const dt = new Date(Date.UTC(y, m - 1 + months, d - 1)); // inclusive end date
  return dt.toISOString().slice(0, 10);
}

export function GrantAccessForm({
  courses,
  email,
  name,
  courseId,
  compact = false,
}: {
  courses: { id: string; title: string }[];
  email?: string;
  name?: string | null;
  courseId?: string;
  compact?: boolean;
}) {
  const [state, action] = useActionState(grantAccessAction, null);
  const [start, setStart] = useState(todayIST());
  const [end, setEnd] = useState(addMonths(todayIST(), 12));
  const formRef = useRef<HTMLFormElement>(null);

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-5">
      {email ? (
        <input type="hidden" name="email" value={email} />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Student's Gmail address" htmlFor="ga-email" hint="They must sign in with exactly this Google account.">
            <Input id="ga-email" name="email" type="email" required autoComplete="off" placeholder="student@gmail.com" />
          </Field>
          <Field label="Name (optional)" htmlFor="ga-name">
            <Input id="ga-name" name="name" defaultValue={name ?? ""} maxLength={120} />
          </Field>
        </div>
      )}

      <Field label="Course" htmlFor="ga-course">
        <Select id="ga-course" name="courseId" required defaultValue={courseId ?? ""}>
          <option value="" disabled>
            Choose a course
          </option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </Select>
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Access starts" htmlFor="ga-start">
          <Input id="ga-start" name="startsAt" type="date" required value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <Field label="Access ends (last day)" htmlFor="ga-end">
          <Input id="ga-end" name="expiresAt" type="date" required value={end} min={start} onChange={(e) => setEnd(e.target.value)} />
        </Field>
      </div>
      <div className="-mt-2 flex flex-wrap gap-2" aria-label="Quick durations">
        {[1, 3, 6, 12].map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setEnd(addMonths(start, m))}
            className="rounded-full border border-rule-strong px-3 py-1 text-sm text-ink-soft hover:border-pen hover:text-pen"
          >
            {m === 12 ? "1 year" : `${m} ${m === 1 ? "month" : "months"}`}
          </button>
        ))}
      </div>

      {!compact ? (
        <Field label="Note (optional)" htmlFor="ga-note" hint="For your records, e.g. “Paid ₹4,000 cash on 3 Dec”.">
          <Textarea id="ga-note" name="note" rows={2} maxLength={300} />
        </Field>
      ) : null}

      <FormMessage state={state} success="Access saved. The student can sign in now." />
      {state?.ok && !email ? (
        <Link href={`/admin/students/${state.data.userId}`} className="text-sm text-pen hover:underline">
          Open this student
        </Link>
      ) : null}
      <div>
        <SubmitButton pendingText="Saving…">{email ? "Save access" : "Give access"}</SubmitButton>
      </div>
    </form>
  );
}
