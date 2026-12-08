"use client";

import { useActionState } from "react";
import { Field, Input, Select, Textarea, Toggle } from "../ui/field";
import { FormMessage } from "../ui/form-message";
import { SubmitButton } from "../ui/submit-button";
import { saveVideoAction } from "@/server/actions/admin";

type Video = {
  id: string;
  title: string;
  description: string;
  provider: "BUNNY" | "VDOCIPHER";
  providerVideoId: string;
  durationSec: number | null;
  position: number;
  isPublished: boolean;
};

export function VideoForm({ courseId, video, nextPosition = 0 }: { courseId: string; video?: Video; nextPosition?: number }) {
  const [state, action] = useActionState(saveVideoAction, null);
  const p = video?.id ?? "new";
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="courseId" value={courseId} />
      {video ? <input type="hidden" name="id" value={video.id} /> : null}
      <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
        <Field label="Class title" htmlFor={`v-title-${p}`}>
          <Input id={`v-title-${p}`} name="title" required maxLength={200} defaultValue={video?.title} />
        </Field>
        <Field label="Order" htmlFor={`v-pos-${p}`}>
          <Input id={`v-pos-${p}`} name="position" type="number" min={0} defaultValue={video?.position ?? nextPosition} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-[200px_1fr_120px]">
        <Field label="Video service" htmlFor={`v-prov-${p}`}>
          <Select id={`v-prov-${p}`} name="provider" defaultValue={video?.provider ?? "BUNNY"}>
            <option value="BUNNY">Bunny Stream</option>
            <option value="VDOCIPHER">VdoCipher (DRM)</option>
          </Select>
        </Field>
        <Field label="Video ID" htmlFor={`v-id-${p}`} hint="Copy it from the video's page in your library.">
          <Input id={`v-id-${p}`} name="providerVideoId" required defaultValue={video?.providerVideoId} autoComplete="off" spellCheck={false} />
        </Field>
        <Field label="Minutes" htmlFor={`v-dur-${p}`}>
          <Input id={`v-dur-${p}`} name="durationMin" type="number" min={0} defaultValue={video?.durationSec ? Math.round(video.durationSec / 60) : ""} />
        </Field>
      </div>
      <Field label="Description (optional)" htmlFor={`v-desc-${p}`}>
        <Textarea id={`v-desc-${p}`} name="description" rows={2} maxLength={4000} defaultValue={video?.description} />
      </Field>
      <Toggle name="isPublished" label="Visible to students" defaultChecked={video?.isPublished ?? true} />
      <FormMessage state={state} success="Class saved." />
      <div>
        <SubmitButton>{video ? "Save class" : "Add class"}</SubmitButton>
      </div>
    </form>
  );
}
