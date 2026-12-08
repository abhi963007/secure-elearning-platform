const LABELS: Record<string, string> = {
  "auth.login": "Signed in",
  "auth.logout": "Signed out",
  "auth.login_blocked_device": "Sign-in stopped: new device",
  "auth.login_blocked_user": "Sign-in stopped: account blocked",
  "device.bound": "Device registered",
  "device.revoked": "Device removed",
  "device.request_created": "Asked to change device",
  "device.request_approved": "Device change approved",
  "device.request_rejected": "Device change rejected",
  "user.blocked": "Account blocked",
  "user.unblocked": "Account unblocked",
  "user.created": "Student added",
  "enrollment.granted": "Course access given",
  "enrollment.revoked": "Course access removed",
  "course.saved": "Course saved",
  "course.deleted": "Course deleted",
  "video.saved": "Class saved",
  "video.deleted": "Class deleted",
  "video.disabled": "Class turned off",
  "video.enabled": "Class turned on",
  "video.play": "Watched a class",
  "test.saved": "Test saved",
  "test.deleted": "Test deleted",
  "question.saved": "Question saved",
  "question.deleted": "Question deleted",
  "questions.imported": "Questions imported",
  "attempt.started": "Started a test",
  "attempt.submitted": "Submitted a test",
};

export const activityLabel = (action: string) => LABELS[action] ?? action;
export const activityActions = Object.keys(LABELS);

export function activityTone(action: string): "bad" | "warn" | "good" | "neutral" {
  if (action.includes("blocked") || action === "user.blocked" || action.endsWith("revoked") || action.endsWith("rejected")) return "bad";
  if (action === "device.request_created" || action === "video.disabled") return "warn";
  if (action.endsWith("approved") || action === "enrollment.granted" || action === "user.unblocked") return "good";
  return "neutral";
}
