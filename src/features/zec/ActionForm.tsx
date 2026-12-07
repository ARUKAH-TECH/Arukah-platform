"use client";

import { useActionState } from "react";

type State = { error?: string; ok?: string } | undefined;

/** A form for a server action that returns { error } or { ok }, with server-rendered fields inside. */
export function ActionForm({
  action,
  children,
  submit,
  className = "",
  buttonClass = "",
}: {
  action: (s: State, f: FormData) => Promise<State>;
  children: React.ReactNode;
  submit: string;
  className?: string;
  buttonClass?: string;
}) {
  const [state, run, busy] = useActionState(action, undefined);
  return (
    <form action={run} className={className}>
      {children}
      {state?.error && <p className="mt-2 text-sm text-red-700">{state.error}</p>}
      {state?.ok && <p className="mt-2 text-sm font-semibold text-green-800">{state.ok}</p>}
      <button disabled={busy} className={buttonClass}>
        {busy ? "Working…" : submit}
      </button>
    </form>
  );
}
