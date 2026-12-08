"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { deviceRequestSchema } from "@/lib/validators";
import { cookieNames } from "../auth/cookies";
import { assertStudent } from "../auth/guards";
import { destroyCurrentSession, getCurrentSession } from "../auth/session";
import { runAction, type ActionResult } from "../errors";
import { audit } from "../services/audit";
import { submitDeviceChangeRequest } from "../services/device-requests";
import { saveAnswer, startAttempt, submitAttempt } from "../services/tests";
import { issuePlayback } from "../services/videos";

const id = z.uuid();

export async function logoutAction() {
  const s = await getCurrentSession();
  await destroyCurrentSession();
  if (s) await audit({ action: "auth.logout", actorId: s.user.id, subjectUserId: s.user.id });
  redirect("/login");
}

export async function requestDeviceChangeAction(
  _prev: ActionResult | null,
  formData: FormData,
): Promise<ActionResult> {
  return runAction(async () => {
    const { reason } = deviceRequestSchema.parse({ reason: formData.get("reason") });
    await submitDeviceChangeRequest(reason);
    return undefined;
  });
}

export async function cancelPendingDeviceAction() {
  (await cookies()).delete(cookieNames.pendingDevice());
  redirect("/login");
}

export async function getPlaybackAction(videoId: string) {
  return runAction(async () => {
    const s = await assertStudent();
    const p = await issuePlayback(s.user, id.parse(videoId));
    return { embedUrl: p.embedUrl, expiresAt: p.expiresAt };
  });
}

export async function startAttemptAction(testId: string): Promise<ActionResult> {
  const result = await runAction(async () => {
    const s = await assertStudent();
    return startAttempt(s.user.id, id.parse(testId));
  });
  if (result.ok) redirect(`/attempts/${result.data}`);
  return result;
}

export async function saveAnswerAction(attemptId: string, questionId: string, optionId: string | null) {
  return runAction(async () => {
    const s = await assertStudent();
    const opt = optionId === null ? null : z.string().regex(/^[A-Za-z0-9-]{1,40}$/).parse(optionId);
    return saveAnswer(s.user.id, id.parse(attemptId), id.parse(questionId), opt);
  });
}

export async function submitAttemptAction(attemptId: string): Promise<ActionResult> {
  const result = await runAction(async () => {
    const s = await assertStudent();
    await submitAttempt(s.user.id, id.parse(attemptId));
    return attemptId;
  });
  if (result.ok) redirect(`/attempts/${attemptId}/result`);
  return result;
}
