"use client";

import { useActionState } from "react";
import { decideRequest } from "@/features/zec/requestActions";
import { fieldClasses, primaryButtonClasses, secondaryButtonClasses } from "@/features/admin/ui";

export function DecideRequest({ id, kind }: { id: string; kind: string }) {
  const [state, action, busy] = useActionState(decideRequest, undefined);
  if (state?.code) {
    return (
      <div className="mt-3 rounded-xl border-2 border-amber-500 bg-amber-50 p-3 text-sm text-amber-950">
        <p className="font-bold">One-time reset code (shown only now)</p>
        <p className="my-2 text-center font-mono text-xl font-bold tracking-wider">{state.code}</p>
        <p>Give it only to the learner, after checking it is them. They enter it on &quot;Forgot your password?&quot; as the recovery code and choose a new password.</p>
      </div>
    );
  }
  if (state?.done) return <p className="mt-3 text-sm font-semibold">{state.done}</p>;
  return (
    <form action={action} className="mt-3 flex flex-wrap items-end gap-2">
      <input type="hidden" name="id" value={id} />
      <input name="note" maxLength={300} placeholder="Note to the learner (optional)" className={`${fieldClasses} mt-0 flex-1`} />
      <button name="decision" value="approve" disabled={busy} className={primaryButtonClasses}>
        {kind === "deletion" ? "Approve and delete" : "Approve"}
      </button>
      <button name="decision" value="reject" disabled={busy} className={secondaryButtonClasses}>
        Reject
      </button>
      {state?.error && <p className="w-full text-sm text-red-700">{state.error}</p>}
    </form>
  );
}
