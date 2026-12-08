import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { db } from "../db";
import { courses, videos } from "../db/schema";
import { AppError } from "../errors";
import type { SessionUser } from "../auth/session";
import { enforceRateLimit } from "../security/rate-limit";
import { createPlayback } from "../video/providers";
import { assertCourseAccess } from "./access";
import { audit } from "./audit";

async function loadPlayableVideo(userId: string, videoId: string) {
  const [video] = await db
    .select({
      id: videos.id,
      courseId: videos.courseId,
      courseTitle: courses.title,
      title: videos.title,
      description: videos.description,
      provider: videos.provider,
      providerVideoId: videos.providerVideoId,
      isPublished: videos.isPublished,
      isDisabled: videos.isDisabled,
    })
    .from(videos)
    .innerJoin(courses, eq(courses.id, videos.courseId))
    .where(eq(videos.id, videoId))
    .limit(1);
  if (!video || !video.isPublished) throw new AppError("This class is not available.", "NOT_FOUND");
  if (video.isDisabled) throw new AppError("This class has been turned off by your institute.", "FORBIDDEN");
  await assertCourseAccess(userId, video.courseId);
  return video;
}

/** Page data for the player screen (no playback credentials). */
export async function getVideoPage(userId: string, videoId: string) {
  const video = await loadPlayableVideo(userId, videoId);
  const playlist = await db
    .select({ id: videos.id, title: videos.title, durationSec: videos.durationSec })
    .from(videos)
    .where(and(eq(videos.courseId, video.courseId), eq(videos.isPublished, true), eq(videos.isDisabled, false)))
    .orderBy(asc(videos.position), asc(videos.createdAt));
  return {
    id: video.id,
    title: video.title,
    description: video.description,
    courseId: video.courseId,
    courseTitle: video.courseTitle,
    provider: video.provider,
    playlist,
  };
}

/**
 * Issues a short-lived, single-viewer playback URL. Access is re-checked on every issue,
 * so the kill switch / expiry takes effect at the next token refresh at the latest.
 */
export async function issuePlayback(user: SessionUser, videoId: string) {
  await enforceRateLimit(`playback:${user.id}`, 30, 60);
  const video = await loadPlayableVideo(user.id, videoId);
  const playback = await createPlayback(video.provider, video.providerVideoId, {
    name: user.name ?? user.email,
    email: user.email,
  });
  await audit({ action: "video.play", actorId: user.id, subjectUserId: user.id, targetType: "video", targetId: video.id });
  return playback;
}
