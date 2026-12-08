"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  blockUserSchema,
  courseSchema,
  grantAccessSchema,
  questionSchema,
  testSchema,
  videoSchema,
} from "@/lib/validators";
import { assertAdmin } from "../auth/guards";
import { AppError, runAction, type ActionResult } from "../errors";
import {
  deleteCourse,
  deleteQuestion,
  deleteTest,
  deleteVideo,
  importQuestionsCsv,
  saveCourse,
  saveQuestion,
  saveTest,
  saveVideo,
  setVideoDisabled,
  type CsvImportResult,
} from "../services/admin-content";
import {
  decideDeviceRequest,
  grantAccess,
  revokeDevice,
  revokeEnrollment,
  setStudentBlocked,
} from "../services/admin-users";

const id = z.uuid();
const fd = (formData: FormData) => Object.fromEntries(formData.entries());
const refresh = () => revalidatePath("/admin", "layout");

/* Students & access ------------------------------------------------- */

export async function blockStudentAction(_p: ActionResult | null, formData: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const admin = await assertAdmin();
    const { userId, reason } = blockUserSchema.parse(fd(formData));
    const block = formData.get("block") === "true";
    await setStudentBlocked(admin.user.id, userId, block, reason);
    refresh();
    return undefined;
  });
}

export async function revokeDeviceAction(deviceId: string): Promise<ActionResult> {
  return runAction(async () => {
    const admin = await assertAdmin();
    await revokeDevice(admin.user.id, id.parse(deviceId));
    refresh();
    return undefined;
  });
}

export async function decideDeviceRequestAction(requestId: string, approve: boolean): Promise<ActionResult> {
  return runAction(async () => {
    const admin = await assertAdmin();
    await decideDeviceRequest(admin.user.id, id.parse(requestId), z.boolean().parse(approve));
    refresh();
    return undefined;
  });
}

export async function grantAccessAction(
  _p: ActionResult<{ userId: string }> | null,
  formData: FormData,
): Promise<ActionResult<{ userId: string }>> {
  return runAction(async () => {
    const admin = await assertAdmin();
    const input = grantAccessSchema.parse(fd(formData));
    const r = await grantAccess(admin.user.id, input);
    refresh();
    return { userId: r.userId };
  });
}

export async function revokeEnrollmentAction(enrollmentId: string): Promise<ActionResult> {
  return runAction(async () => {
    const admin = await assertAdmin();
    await revokeEnrollment(admin.user.id, id.parse(enrollmentId));
    refresh();
    return undefined;
  });
}

/* Courses ----------------------------------------------------------- */

export async function saveCourseAction(_p: ActionResult<string> | null, formData: FormData): Promise<ActionResult<string>> {
  const r = await runAction(async () => {
    const admin = await assertAdmin();
    const input = courseSchema.parse(fd(formData));
    const courseId = await saveCourse(admin.user.id, input);
    refresh();
    return courseId;
  });
  if (r.ok && !formData.get("id")) redirect(`/admin/courses/${r.data}`);
  return r;
}

export async function deleteCourseAction(courseId: string): Promise<ActionResult> {
  const r = await runAction(async () => {
    const admin = await assertAdmin();
    await deleteCourse(admin.user.id, id.parse(courseId));
    refresh();
    return undefined;
  });
  if (r.ok) redirect("/admin/courses");
  return r;
}

/* Videos ------------------------------------------------------------ */

export async function saveVideoAction(_p: ActionResult<string> | null, formData: FormData): Promise<ActionResult<string>> {
  return runAction(async () => {
    const admin = await assertAdmin();
    const input = videoSchema.parse(fd(formData));
    const videoId = await saveVideo(admin.user.id, input);
    refresh();
    return videoId;
  });
}

export async function toggleVideoAction(videoId: string, disabled: boolean): Promise<ActionResult> {
  return runAction(async () => {
    const admin = await assertAdmin();
    await setVideoDisabled(admin.user.id, id.parse(videoId), z.boolean().parse(disabled));
    refresh();
    return undefined;
  });
}

export async function deleteVideoAction(videoId: string): Promise<ActionResult> {
  return runAction(async () => {
    const admin = await assertAdmin();
    await deleteVideo(admin.user.id, id.parse(videoId));
    refresh();
    return undefined;
  });
}

/* Tests ------------------------------------------------------------- */

export async function saveTestAction(_p: ActionResult<string> | null, formData: FormData): Promise<ActionResult<string>> {
  const r = await runAction(async () => {
    const admin = await assertAdmin();
    const input = testSchema.parse(fd(formData));
    const testId = await saveTest(admin.user.id, input);
    refresh();
    return testId;
  });
  if (r.ok && !formData.get("id")) redirect(`/admin/tests/${r.data}`);
  return r;
}

export async function deleteTestAction(testId: string): Promise<ActionResult<string | undefined>> {
  const r = await runAction(async () => {
    const admin = await assertAdmin();
    const courseId = await deleteTest(admin.user.id, id.parse(testId));
    refresh();
    return courseId;
  });
  if (r.ok) redirect(r.data ? `/admin/courses/${r.data}` : "/admin/courses");
  return r;
}

export async function saveQuestionAction(_p: ActionResult<string> | null, formData: FormData): Promise<ActionResult<string>> {
  return runAction(async () => {
    const admin = await assertAdmin();
    const input = questionSchema.parse({ ...fd(formData), options: formData.getAll("options") });
    const qid = await saveQuestion(admin.user.id, input);
    refresh();
    return qid;
  });
}

export async function deleteQuestionAction(questionId: string): Promise<ActionResult> {
  return runAction(async () => {
    const admin = await assertAdmin();
    await deleteQuestion(admin.user.id, id.parse(questionId));
    refresh();
    return undefined;
  });
}

export async function importQuestionsAction(
  _p: ActionResult<CsvImportResult> | null,
  formData: FormData,
): Promise<ActionResult<CsvImportResult>> {
  return runAction(async () => {
    const admin = await assertAdmin();
    const testId = id.parse(formData.get("testId"));
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) throw new AppError("Choose a .csv file to import.");
    if (file.size > 2_000_000) throw new AppError("That file is too large (2 MB max).");
    if (!/\.csv$/i.test(file.name)) throw new AppError("Upload a .csv file.");
    const result = await importQuestionsCsv(admin.user.id, testId, await file.text());
    refresh();
    return result;
  });
}
