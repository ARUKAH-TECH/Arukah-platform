"use client";

import { PasswordInput } from "@/features/PasswordInput";
import { photoAsJpeg, uploadSigned } from "@/features/zec/uploadFile";
import { HEARD_FROM } from "@/features/zec/heardFrom";
import { useActionState, useRef, useState } from "react";
import Link from "next/link";
import {
  answerInfoRequest,
  applyAsTeacher,
  saveSubmission,
  teacherChangePassword,
  teacherFileLink,
  teacherLogin,
  teacherUploadTicket,
  type TState,
} from "@/features/zec/teacherActions";
import { button, field } from "@/features/zec/forms";
import { ROLE_LABEL, TEACHER_POLICY, TEACHER_POLICY_TITLE, TEACHER_POLICY_VERSION } from "@/features/zec/teacherPolicy";

function Problem({ state }: { state: TState }) {
  return state?.error ? (
    <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-300">
      {state.error}
    </p>
  ) : null;
}

const lab = "text-sm font-semibold";

export function TeacherLoginForm() {
  const [state, action, busy] = useActionState(teacherLogin, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <label className={lab}>
        Gmail address
        <input name="email" type="text" inputMode="email" autoCapitalize="none" required autoComplete="username" placeholder="yourname@gmail.com" className={field} />
      </label>
      <label className={lab}>
        Password
        <PasswordInput name="password" required autoComplete="current-password" className={field} />
      </label>
      <Problem state={state} />
      <button disabled={busy} className={button}>
        {busy ? "Signing in…" : "Sign in"}
      </button>
      <p className="text-center text-sm text-foreground/70">Forgot your password? Ask the administrator on WhatsApp for a temporary one.</p>
    </form>
  );
}

export function TeacherPolicyText() {
  return (
    <div className="flex flex-col gap-3 text-sm leading-6">
      <p className="font-semibold">
        {TEACHER_POLICY_TITLE} · version {TEACHER_POLICY_VERSION}
      </p>
      {TEACHER_POLICY.map((sec) => (
        <div key={sec.heading}>
          <p className="font-semibold">{sec.heading}</p>
          <ul className="ml-5 list-disc">
            {sec.points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function TeacherApplyForm({
  subjects,
  classes,
}: {
  subjects: { id: string; name: string; maths_science?: boolean }[];
  classes: { id: string; name: string }[];
}) {
  const [state, action, busy] = useActionState(applyAsTeacher, undefined);
  const [chosen, setChosen] = useState<string[]>([]);
  const isMs = (id: string) => Boolean(subjects.find((x) => x.id === id)?.maths_science);
  // One subject only; Mathematics and Science can be ticked together.
  function toggle(id: string) {
    setChosen((now) => {
      if (now.includes(id)) return now.filter((x) => x !== id);
      if (isMs(id) && now.every(isMs)) return [...now, id];
      return [id];
    });
  }
  if (state?.ok) {
    return (
      <div className="flex flex-col gap-3 text-center">
        <p className="text-4xl" aria-hidden="true">
          ✅
        </p>
        <p className="text-lg font-bold">Application sent</p>
        <p>
          Your application number is <strong className="font-mono text-lg">{state.ok}</strong>. Keep it.
        </p>
        <p className="text-sm text-foreground/75">
          A confirmation has been sent to your Gmail. The ZEC Director will review your application and email you the decision. When it is approved,
          sign in with your Gmail address and the password you chose.
        </p>
        <Link href="/zec/teacher" className="underline">
          Go to teacher sign in
        </Link>
      </div>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-3">
      <label className={lab}>
        Full name
        <input name="name" required minLength={3} maxLength={100} autoComplete="name" className={field} />
      </label>
      <label className={lab}>
        School where you teach (or last taught)
        <input name="school" required maxLength={120} className={field} />
      </label>
      <label className={lab}>
        Professional qualification
        <input name="qualification" required maxLength={200} placeholder="For example: Diploma in Basic Education, B.Ed. Mathematics" className={field} />
      </label>
      <label className={lab}>
        Years of teaching experience
        <input name="experience" type="number" inputMode="numeric" required min={0} max={60} className={`${field} max-w-[8rem]`} />
      </label>
      <label className={lab}>
        Gmail address (you sign in with it)
        <input name="email" type="email" required autoComplete="email" placeholder="yourname@gmail.com" className={field} />
      </label>
      <fieldset>
        <legend className={lab}>Choose the subject you teach</legend>
        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {subjects.map((x) => (
            <label key={x.id} className="flex items-center gap-2 rounded-lg border border-black/15 bg-white px-3 py-2 text-sm dark:border-white/15 dark:bg-zinc-900">
              <input type="checkbox" name="subject" value={x.id} checked={chosen.includes(x.id)} onChange={() => toggle(x.id)} className="h-5 w-5" /> {x.name}
            </label>
          ))}
        </div>
        <p className="mt-1 text-xs text-foreground/70">Choose one subject. Only Mathematics and Science teachers can choose both.</p>
      </fieldset>
      <fieldset>
        <legend className={lab}>Classes you can prepare examinations for</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {classes.map((c) => (
            <label key={c.id} className="flex items-center gap-2 rounded-lg border border-black/15 bg-white px-3 py-2 text-sm dark:border-white/15 dark:bg-zinc-900">
              <input type="checkbox" name="class" value={c.id} className="h-5 w-5" /> {c.name}
            </label>
          ))}
        </div>
      </fieldset>
      <label className={lab}>
        Preferred role
        <select name="role" required defaultValue="subject_teacher" className={field}>
          {Object.entries(ROLE_LABEL).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <span className="mt-1 block text-xs font-normal text-foreground/70">The Director decides your role. Most teachers start as Subject Teachers.</span>
      </label>
      <label className={lab}>
        Choose a password (at least 4 characters)
        <PasswordInput name="password" required minLength={4} autoComplete="new-password" className={field} />
      </label>
      <label className={lab}>
        Type the password again
        <PasswordInput name="confirm" required minLength={4} autoComplete="new-password" className={field} />
      </label>
      <label className={lab}>
        Where did you hear about ZEC?
        <select name="heard_from" required defaultValue="" className={field}>
          <option value="" disabled>
            Choose one
          </option>
          {HEARD_FROM.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </label>
      <details className="rounded-xl border border-black/15 bg-white p-3 dark:border-white/15 dark:bg-zinc-900">
        <summary className="cursor-pointer text-sm font-semibold">📄 Read the teachers&apos; policy (required)</summary>
        <div className="mt-3 max-h-96 overflow-y-auto">
          <TeacherPolicyText />
        </div>
        <Link href="/zec/teacher/policy" target="_blank" className="mt-2 inline-block text-sm underline">
          Open the policy on its own page
        </Link>
      </details>
      <label className="flex items-start gap-3 rounded-xl border border-black/15 bg-white p-3 text-sm dark:border-white/15 dark:bg-zinc-900">
        <input type="checkbox" name="policy" value="yes" required className="mt-0.5 h-5 w-5 shrink-0" />
        <span>I have read the {TEACHER_POLICY_TITLE} and I agree to it. I understand that agreeing does not mean I am appointed.</span>
      </label>
      <label className={lab}>
        Signature: type your full name exactly as above
        <input name="signature" required minLength={3} maxLength={100} autoComplete="off" className={field} />
      </label>
      <label className="flex items-start gap-3 rounded-xl border border-black/15 bg-white p-3 text-sm dark:border-white/15 dark:bg-zinc-900">
        <input type="checkbox" name="consent" value="yes" required className="mt-0.5 h-5 w-5 shrink-0" />
        <span>
          I agree that ZIVARUKAH keeps my name, school, email address, qualification, experience, classes and subjects to manage my teacher contributor
          account. They are not shown to learners
          or to other teachers.
        </span>
      </label>
      <Problem state={state} />
      <button disabled={busy} className={button}>
        {busy ? "Sending…" : "Send my application"}
      </button>
    </form>
  );
}

export function AnswerInfoForm() {
  const [state, action, busy] = useActionState(answerInfoRequest, undefined);
  if (state?.ok) return <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-900">✅ {state.ok}</p>;
  return (
    <form action={action} className="flex flex-col gap-3">
      <label className={lab}>
        Gmail address you applied with
        <input name="email" type="email" required autoComplete="username" className={field} />
      </label>
      <label className={lab}>
        Password
        <PasswordInput name="password" required autoComplete="current-password" className={field} />
      </label>
      <label className={lab}>
        Your answer to the Director
        <textarea name="answer" required minLength={3} maxLength={2000} rows={6} className={field} />
      </label>
      <Problem state={state} />
      <button disabled={busy} className={button}>
        {busy ? "Sending…" : "Send my answer"}
      </button>
    </form>
  );
}

export function TeacherPasswordForm() {
  const [state, action, busy] = useActionState(teacherChangePassword, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <label className={lab}>
        Current password
        <PasswordInput name="current" required autoComplete="current-password" className={field} />
      </label>
      <label className={lab}>
        New password (at least 4 characters)
        <PasswordInput name="password" required minLength={4} autoComplete="new-password" className={field} />
      </label>
      <label className={lab}>
        Type the new password again
        <PasswordInput name="confirm" required minLength={4} autoComplete="new-password" className={field} />
      </label>
      <Problem state={state} />
      {state?.ok && <p className="text-sm font-semibold text-green-800">{state.ok}</p>}
      <button disabled={busy} className={button}>
        {busy ? "Saving…" : "Change password"}
      </button>
    </form>
  );
}

/** Picks a PDF or Word file, uploads it with a one-time ticket, and keeps the stored path in a hidden field. */
function PdfPicker({ name, label, current, required }: { name: string; label: string; current?: string; required?: boolean }) {
  const [path, setPath] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  async function pick(files: FileList | null) {
    let file = files?.[0];
    if (!file || !files) return;
    // Photos of the paper (one or more pages, HEIC included) are combined into one PDF on the phone.
    const all = Array.from(files);
    if (all.every((f) => f.type.startsWith("image/") || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name))) {
      setBusy(true);
      try {
        const { PDFDocument } = await import("pdf-lib");
        const pdf = await PDFDocument.create();
        for (const [i, f] of all.entries()) {
          setMsg(`Preparing photo ${i + 1} of ${all.length}…`);
          const jpg = await photoAsJpeg(f);
          if (typeof jpg === "string") {
            setBusy(false);
            return setMsg(`${f.name}: ${jpg}`);
          }
          const img = await pdf.embedJpg(await jpg.arrayBuffer());
          const w = 595; // A4 width in points; the page height follows the photo
          const h = (img.height / img.width) * w;
          pdf.addPage([w, h]).drawImage(img, { x: 0, y: 0, width: w, height: h });
        }
        file = new File([new Uint8Array(await pdf.save())], `paper-photos-${all.length}-pages.pdf`, { type: "application/pdf" });
      } catch {
        setBusy(false);
        return setMsg("The photos could not be combined. Try fewer or clearer photos.");
      }
      setBusy(false);
    } else if (all.length > 1) {
      return setMsg("Choose one PDF or Word file, or several photos of the pages.");
    }
    if (file.size > 20 * 1024 * 1024) return setMsg("This file is larger than 20 MB. Make it smaller and try again.");
    setBusy(true);
    setMsg("Uploading…");
    const t = await teacherUploadTicket(file.name);
    if ("error" in t) {
      setBusy(false);
      return setMsg(t.error);
    }
    const error = await uploadSigned(
      t.path,
      t.token,
      file,
      t.path.endsWith(".docx") ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : t.path.endsWith(".doc") ? "application/msword" : "application/pdf",
    );
    setBusy(false);
    if (error) return setMsg(error);
    setPath(t.path);
    setMsg(`✓ ${file.name} uploaded. Press Save or Submit to keep it.`);
  }
  return (
    <div>
      <label className={lab}>
        {label}
        <input
          type="file"
          multiple
          accept=".pdf,.docx,.doc,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword,image/*"
          disabled={busy}
          onChange={(e) => void pick(e.target.files)}
          className={field}
        />
        <span className="mt-1 block text-xs font-normal text-foreground/60">A PDF or Word file, or photos of the pages (choose all the pages at once, in order). ZEC retypes photo papers and replaces any school name with ZIVA EXAMINATION CONSULT.</span>
      </label>
      <input type="hidden" name={name} value={path} />
      {current && !path && <p className="mt-1 text-xs text-foreground/70">Already uploaded: {current}. Choose a file only to replace it.</p>}
      {!current && !path && required && <p className="mt-1 text-xs text-foreground/70">Required.</p>}
      {msg && <p className="mt-1 text-sm">{msg}</p>}
    </div>
  );
}

export type SubmissionDraft = {
  id: string;
  subject_id: string;
  class_id: string;
  title: string;
  instructions: string;
  start: string; // yyyy-mm-ddThh:mm (Ghana time)
  duration: number | null;
  catchup?: number;
  hasQ: boolean;
  hasS: boolean;
  rights: boolean;
  inPaper: boolean;
};

export function SubmissionForm({
  subjects,
  classes,
  draft,
  problem,
}: {
  subjects: { id: string; name: string }[];
  classes: { id: string; name: string }[];
  draft?: SubmissionDraft;
  problem?: string;
}) {
  const [state, action, busy] = useActionState(saveSubmission, undefined);
  const intent = useRef<HTMLInputElement>(null);
  return (
    <form action={action} className="flex flex-col gap-4">
      {draft && <input type="hidden" name="id" value={draft.id} />}
      <input type="hidden" name="intent" ref={intent} defaultValue="submit" />
      <label className={lab}>
        Subject
        <select name="subject" required defaultValue={draft?.subject_id} className={field}>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <label className={lab}>
        Class
        <select name="class" required defaultValue={draft?.class_id} className={field}>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label className={lab}>
        Examination title
        <input name="title" required maxLength={160} defaultValue={draft?.title} placeholder="e.g. B8 Mathematics End of Term 1" className={field} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={lab}>
          Preferred date and start time (Ghana time)
          <input name="start" type="datetime-local" defaultValue={draft?.start} className={field} />
        </label>
        <label className={lab}>
          Preferred duration (minutes)
          <input name="duration" type="number" min={5} max={600} defaultValue={draft?.duration ?? undefined} className={field} />
        </label>
        <label className={lab}>
          Catch-up days (0–7)
          <select name="catchup" defaultValue={String(draft?.catchup ?? 0)} className={field}>
            <option value="0">None: only at the set time</option>
            {[1, 2, 3, 4, 5, 6, 7].map((d) => (
              <option key={d} value={d}>
                {d} day{d === 1 ? "" : "s"} for learners who missed it
              </option>
            ))}
          </select>
          <span className="mt-1 block text-xs font-normal text-foreground/60">Learners who did not take part at the set time can still write it within these days. Results come after the catch-up days end.</span>
        </label>
      </div>
      <label className={lab}>
        Instructions for learners
        <textarea name="instructions" rows={4} maxLength={4000} defaultValue={draft?.instructions} placeholder="e.g. Answer all questions in Section A and any three in Section B." className={field} />
      </label>
      <PdfPicker name="qpath" label="Question paper (PDF or Word)" current={draft?.hasQ ? "question paper" : undefined} required />
      <label className="flex items-start gap-3 rounded-xl border border-green-300 bg-green-50 p-3 text-sm text-green-950">
        <input type="checkbox" name="in_paper" value="yes" defaultChecked={draft?.inPaper} className="mt-0.5 h-5 w-5 shrink-0" />
        <span>
          <strong>The marking scheme is inside my question paper</strong> (answers after the questions, or under each question). Learners will only see the
          questions; the answers are separated and shown only after results.
        </span>
      </label>
      <PdfPicker name="spath" label="Or upload the marking scheme as its own file (PDF or Word)" current={draft?.hasS ? "marking scheme" : undefined} />
      <p className="-mt-2 text-xs text-foreground/70">A marking scheme is compulsory: tick the box above, or upload it here.</p>
      <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
        Learners never see your name or school. If your PDF has a school name, logo or letterhead, the administrator removes it before the
        examination is published.
      </p>
      <label className="flex items-start gap-3 rounded-xl border border-black/15 bg-white p-3 text-sm dark:border-white/15 dark:bg-zinc-900">
        <input type="checkbox" name="rights" value="yes" defaultChecked={draft?.rights} className="mt-0.5 h-5 w-5 shrink-0" />
        <span>
          This paper and marking scheme are my own work (or I have permission to share them), and I agree that ZIVA may keep the questions in its question
          bank and use them for future examinations and BECE practice.
        </span>
      </label>
      {problem && !state && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{problem}</p>}
      <Problem state={state} />
      <div className="grid gap-3 sm:grid-cols-2">
        <button
          type="submit"
          disabled={busy}
          onClick={() => {
            if (intent.current) intent.current.value = "draft";
          }}
          className="inline-flex w-full items-center justify-center rounded-full border border-[#0b3d91] px-5 py-3 text-base font-semibold text-[#0b3d91] disabled:opacity-60 dark:text-white"
        >
          Save as draft
        </button>
        <button
          type="submit"
          disabled={busy}
          onClick={() => {
            if (intent.current) intent.current.value = "submit";
          }}
          className={button}
        >
          {busy ? "Working…" : "Submit for approval"}
        </button>
      </div>
    </form>
  );
}

/** Opens one of the teacher's own documents with a short-lived link. */
export function OwnFile({ id, which, label }: { id: string; which: "questions" | "scheme"; label: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const url = await teacherFileLink(id, which);
        setBusy(false);
        if (url) window.open(url, "_blank", "noopener");
      }}
      className="rounded-full border border-black/20 px-4 py-2 text-sm font-semibold dark:border-white/20"
    >
      {busy ? "Opening…" : label}
    </button>
  );
}
