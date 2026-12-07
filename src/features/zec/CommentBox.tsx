"use client";

import { useActionState, useRef, useEffect } from "react";
import { learnerComment, teacherComment } from "@/features/zec/commentActions";

/** A comment box for a learner or a teacher. */
export function CommentBox({ who }: { who: "learner" | "teacher" }) {
  const [state, action, busy] = useActionState(who === "learner" ? learnerComment : teacherComment, undefined);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) form.current?.reset();
  }, [state]);
  return (
    <form ref={form} action={action} className="flex flex-col gap-2">
      <label className="text-sm font-semibold">
        Your comment, question or suggestion
        <textarea
          name="body"
          required
          rows={3}
          maxLength={1500}
          className="mt-1 w-full rounded-lg border border-black/15 bg-white px-3 py-2.5 text-base outline-none focus:border-[#0b3d91] dark:border-white/15 dark:bg-zinc-900"
        />
      </label>
      {state?.error && <p className="text-sm text-red-700">{state.error}</p>}
      {state?.ok && <p className="text-sm font-semibold text-green-800">{state.ok}</p>}
      <button disabled={busy} className="rounded-full bg-[#0b3d91] px-5 py-2.5 font-semibold text-white disabled:opacity-60">
        {busy ? "Sending…" : "Send to ZIVA"}
      </button>
    </form>
  );
}
