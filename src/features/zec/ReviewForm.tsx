"use client";

import { useActionState, useState } from "react";
import { CRITICAL, RECOMMEND, RUBRIC, band } from "@/features/zec/rubric";

type State = { error?: string; ok?: string } | undefined;

/** The ZEC-EQAS rubric form: 9 scores (live total and band), critical defects, observations, recommendation. */
export function ReviewForm({
  action,
  id,
  kind,
  initial,
  submitLabel = "Save my evaluation",
}: {
  action: (s: State, f: FormData) => Promise<State>;
  id: string;
  kind?: "review" | "senior";
  initial?: { scores: Record<string, number>; critical: string[]; observations: string; recommendation: string } | null;
  submitLabel?: string;
}) {
  const [state, run, busy] = useActionState(action, undefined);
  const [scores, setScores] = useState<Record<string, string>>(() =>
    Object.fromEntries(RUBRIC.map((c) => [c.key, initial?.scores?.[c.key] !== undefined ? String(initial.scores[c.key]) : ""])),
  );
  const [critical, setCritical] = useState<string[]>(initial?.critical ?? []);
  const total = RUBRIC.reduce((n, c) => n + (Number(scores[c.key]) || 0), 0);
  const b = band(total);
  const input = "w-16 rounded-lg border border-black/20 px-2 py-1.5 text-right dark:border-white/20 dark:bg-zinc-900";

  return (
    <form action={run} className="flex flex-col gap-4 text-sm">
      <input type="hidden" name="id" value={id} />
      {kind && <input type="hidden" name="kind" value={kind} />}
      <table className="w-full">
        <tbody>
          {RUBRIC.map((c) => (
            <tr key={c.key} className="border-b border-black/5 dark:border-white/5">
              <td className="py-1.5 pr-2">{c.label}</td>
              <td className="whitespace-nowrap py-1.5 text-right">
                <input
                  name={`score_${c.key}`}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={c.max}
                  required
                  value={scores[c.key]}
                  onChange={(e) => setScores((s) => ({ ...s, [c.key]: e.target.value }))}
                  className={input}
                />{" "}
                / {c.max}
              </td>
            </tr>
          ))}
          <tr>
            <td className="py-2 font-semibold">Total</td>
            <td className="py-2 text-right font-bold">
              {total} / 100 <span className={`ml-1 rounded-full px-2 py-0.5 text-xs ${b.tone}`}>{b.label}</span>
            </td>
          </tr>
        </tbody>
      </table>

      <fieldset>
        <legend className="font-semibold">Critical defects (any one stops approval, whatever the score)</legend>
        <div className="mt-2 flex flex-col gap-1.5">
          {CRITICAL.map((c) => (
            <label key={c.key} className="flex items-center gap-2">
              <input
                type="checkbox"
                name="critical"
                value={c.key}
                checked={critical.includes(c.key)}
                onChange={(e) => setCritical((x) => (e.target.checked ? [...x, c.key] : x.filter((k) => k !== c.key)))}
                className="h-5 w-5"
              />
              {c.label}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="font-semibold">
        Observations (question numbers and what to correct)
        <textarea name="observations" rows={5} maxLength={4000} defaultValue={initial?.observations ?? ""} className="mt-1 w-full rounded-lg border border-black/20 px-3 py-2 font-normal dark:border-white/20 dark:bg-zinc-900" />
      </label>

      <fieldset>
        <legend className="font-semibold">Recommendation</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {Object.entries(RECOMMEND).map(([v, l]) => (
            <label key={v} className="flex items-center gap-2 rounded-full border border-black/15 px-3 py-1.5 dark:border-white/15">
              <input type="radio" name="recommendation" value={v} required defaultChecked={initial?.recommendation === v} disabled={v === "approve" && critical.length > 0} /> {l}
            </label>
          ))}
        </div>
        {critical.length > 0 && <p className="mt-1 text-xs text-red-700">Approval is not possible while a critical defect is ticked.</p>}
      </fieldset>

      {state?.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-red-800">{state.error}</p>}
      {state?.ok && <p className="rounded-lg bg-green-50 px-3 py-2 text-green-900">✅ {state.ok}</p>}
      <button disabled={busy} className="self-start rounded-full bg-[#0b3d91] px-5 py-2.5 font-semibold text-white disabled:opacity-60">
        {busy ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}

/** Opens a reviewer's paper through a short-lived link. */
export function ReviewerFileButton({ get, label }: { get: () => Promise<string | null>; label: string }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  return (
    <span className="inline-flex flex-col">
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setProblem("");
          const url = await get();
          setBusy(false);
          if (url) window.open(url, "_blank", "noopener");
          else setProblem("Not available.");
        }}
        className="rounded-full border border-[#0b3d91] px-4 py-2 text-sm font-semibold text-[#0b3d91] dark:text-white"
      >
        {busy ? "Opening…" : label}
      </button>
      {problem && <span className="text-xs text-red-700">{problem}</span>}
    </span>
  );
}
