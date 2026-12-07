"use client";

import { useActionState } from "react";
import { cancelExam, createExam, postponeExam, publishExam, updateExam, type ExamState } from "@/features/zec/examActions";
import { fieldClasses, primaryButtonClasses, secondaryButtonClasses } from "@/features/admin/ui";

type Opt = { id: string; name: string };
export type ExamValues = {
  id?: string;
  title: string;
  class_id: string;
  subject_id: string;
  category_id: string;
  instructions: string;
  opens: string;
  closes: string;
  duration_min: number;
};

function Msg({ s }: { s: ExamState }) {
  if (s?.error) return <p className="text-sm text-red-700">{s.error}</p>;
  if (s?.ok) return <p className="text-sm font-semibold text-green-800">{s.ok}</p>;
  return null;
}

export function ExamForm({ v, classes, subjects, categories }: { v: ExamValues; classes: Opt[]; subjects: Opt[]; categories: Opt[] }) {
  const [state, action, busy] = useActionState(v.id ? updateExam : createExam, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      {v.id && <input type="hidden" name="id" value={v.id} />}
      <label className="text-sm">
        Title
        <input name="title" defaultValue={v.title} required placeholder="Mock Examination 1" className={fieldClasses} />
      </label>
      <div className="grid gap-2 sm:grid-cols-3">
        {(
          [
            ["class", "Class", classes, v.class_id],
            ["subject", "Subject", subjects, v.subject_id],
            ["category", "Category", categories, v.category_id],
          ] as const
        ).map(([name, label, opts, val]) => (
          <label key={name} className="text-sm">
            {label}
            <select name={name} defaultValue={val} required className={fieldClasses}>
              {opts.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        <label className="text-sm">
          Opens (Ghana time)
          <input type="datetime-local" name="opens" defaultValue={v.opens} required className={fieldClasses} />
        </label>
        <label className="text-sm">
          Closes (Ghana time)
          <input type="datetime-local" name="closes" defaultValue={v.closes} required className={fieldClasses} />
        </label>
        <label className="text-sm">
          Time for each learner (minutes)
          <input type="number" name="duration" min={5} max={600} defaultValue={v.duration_min} required className={fieldClasses} />
        </label>
      </div>
      <label className="text-sm">
        Instructions to learners
        <textarea name="instructions" defaultValue={v.instructions} rows={4} className={fieldClasses} placeholder="Answer ALL questions in Section A and any THREE in Section B…" />
      </label>
      <Msg s={state} />
      <button disabled={busy} className={primaryButtonClasses}>
        {v.id ? "Save details" : "Create draft"}
      </button>
    </form>
  );
}

export function PublishForm({ id }: { id: string }) {
  const [state, action, busy] = useActionState(publishExam, undefined);
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <p className="text-sm text-foreground/70">Publishing freezes the questions (later bank edits will not change this paper), tells the class, and makes a backup.</p>
      <Msg s={state} />
      <button disabled={busy} className={primaryButtonClasses}>
        {busy ? "Publishing…" : "Publish examination"}
      </button>
    </form>
  );
}

export function PostponeForm({ id, opens, closes }: { id: string; opens: string; closes: string }) {
  const [state, action, busy] = useActionState(postponeExam, undefined);
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-sm">
          New opening time
          <input type="datetime-local" name="opens" defaultValue={opens} required className={fieldClasses} />
        </label>
        <label className="text-sm">
          New closing time
          <input type="datetime-local" name="closes" defaultValue={closes} required className={fieldClasses} />
        </label>
      </div>
      <Msg s={state} />
      <button disabled={busy} className={secondaryButtonClasses}>
        Postpone
      </button>
    </form>
  );
}

export function CancelForm({ id }: { id: string }) {
  const [state, action, busy] = useActionState(cancelExam, undefined);
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <label className="text-sm">
        Reason (shown to learners)
        <input name="reason" required minLength={3} className={fieldClasses} />
      </label>
      <Msg s={state} />
      <button disabled={busy} className="inline-flex items-center justify-center rounded-full bg-red-700 px-5 py-2 text-sm font-medium text-white disabled:opacity-50">
        Cancel examination
      </button>
    </form>
  );
}
