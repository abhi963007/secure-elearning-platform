"use client";

import { useActionState, useState } from "react";
import { Field, Input, Textarea, Toggle } from "../ui/field";
import { FormMessage } from "../ui/form-message";
import { SubmitButton } from "../ui/submit-button";
import { saveCourseAction } from "@/server/actions/admin";

const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

export function CourseForm({
  course,
}: {
  course?: { id: string; title: string; slug: string; description: string; isPublished: boolean };
}) {
  const [state, action] = useActionState(saveCourseAction, null);
  const [slug, setSlug] = useState(course?.slug ?? "");
  const [touched, setTouched] = useState(Boolean(course));

  return (
    <form action={action} className="flex flex-col gap-5">
      {course ? <input type="hidden" name="id" value={course.id} /> : null}
      <Field label="Course title" htmlFor="c-title">
        <Input
          id="c-title"
          name="title"
          required
          maxLength={160}
          defaultValue={course?.title}
          onChange={(e) => !touched && setSlug(slugify(e.target.value))}
        />
      </Field>
      <Field label="Short name for links" htmlFor="c-slug" hint="Lowercase letters, numbers and hyphens.">
        <Input
          id="c-slug"
          name="slug"
          required
          value={slug}
          onChange={(e) => {
            setTouched(true);
            setSlug(e.target.value);
          }}
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
        />
      </Field>
      <Field label="Description" htmlFor="c-desc">
        <Textarea id="c-desc" name="description" rows={3} maxLength={4000} defaultValue={course?.description} />
      </Field>
      <Toggle name="isPublished" label="Visible to students" hint="Students with access see the course only when this is on." defaultChecked={course?.isPublished ?? false} />
      <FormMessage state={state} success="Course saved." />
      <div>
        <SubmitButton>{course ? "Save course" : "Create course"}</SubmitButton>
      </div>
    </form>
  );
}
