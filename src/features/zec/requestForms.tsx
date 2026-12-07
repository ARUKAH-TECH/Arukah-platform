"use client";

import { useActionState } from "react";
import { requestCorrection, requestDeletion, requestPasswordHelp } from "@/features/zec/requestActions";
import type { FormState } from "@/features/zec/actions";
import { button, field } from "@/features/zec/forms";

function Outcome({ state }: { state: FormState }) {
  if (state?.error) return <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-300">{state.error}</p>;
  if (state?.ok) return <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-900 dark:bg-green-950/30 dark:text-green-200">{state.ok}</p>;
  return null;
}

export function CorrectionForm({ classes }: { classes: { id: string; name: string }[] }) {
  const [state, action, busy] = useActionState(requestCorrection, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <label className="text-sm font-semibold">
        Correct school name (leave empty if it is right)
        <input name="school" maxLength={120} className={field} />
      </label>
      <label className="text-sm font-semibold">
        Correct class (leave as it is if it is right)
        <select name="class" defaultValue="" className={field}>
          <option value="">No change</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm font-semibold">
        Reason
        <textarea name="detail" rows={2} maxLength={600} className={field} />
      </label>
      <Outcome state={state} />
      <button disabled={busy} className={button}>
        Send correction request
      </button>
    </form>
  );
}

export function DeletionForm() {
  const [state, action, busy] = useActionState(requestDeletion, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <p className="text-sm leading-6 text-foreground/75">
        If ZIVA approves, your account, ZIVA ID link, answers, marks, results and notifications are deleted for good. This cannot be undone.
      </p>
      <label className="text-sm font-semibold">
        Reason (optional)
        <textarea name="detail" rows={2} maxLength={600} className={field} />
      </label>
      <label className="text-sm font-semibold">
        Type DELETE to confirm
        <input name="confirm" autoCapitalize="characters" className={field} />
      </label>
      <Outcome state={state} />
      <button disabled={busy} className="inline-flex w-full items-center justify-center rounded-full bg-red-700 px-5 py-3 text-base font-semibold text-white disabled:opacity-60">
        Request account deletion
      </button>
    </form>
  );
}

export function PasswordHelpForm() {
  const [state, action, busy] = useActionState(requestPasswordHelp, undefined);
  if (state?.ok) return <Outcome state={state} />;
  return (
    <form action={action} className="flex flex-col gap-3">
      <label className="text-sm font-semibold">
        ZIVA ID
        <input name="ziva" required placeholder="ZIVA/26/0001" className={field} />
      </label>
      <label className="text-sm font-semibold">
        Your school and class, and anything that helps ZIVA know it is you
        <textarea name="detail" rows={3} required maxLength={600} className={field} />
      </label>
      <Outcome state={state} />
      <button disabled={busy} className={button}>
        Ask ZIVA for help
      </button>
    </form>
  );
}
