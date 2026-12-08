"use client";

import { useActionState, useState } from "react";
import { saveAiFeedback } from "@/features/zec/aiActions";

const btn = "rounded-xl px-4 py-2.5 text-sm font-semibold";

/** The owner checks each paper in his own (free) ChatGPT: copy the request, paste the answer back here. */
export function ChatGptCheck(props: {
  id: string;
  prompt: string;
  needsFiles: boolean;
  feedback: string;
  checkedAt: string | null;
  place: number;
  now: boolean;
  left: number;
  perDay: number;
}) {
  const [state, action, busy] = useActionState(saveAiFeedback, undefined);
  const [copied, setCopied] = useState(false);

  if (props.checkedAt) {
    return (
      <section className="rounded-2xl border-2 border-green-600/40 bg-green-50 p-4 text-green-950">
        <h2 className="font-semibold">🤖 ChatGPT feedback</h2>
        <p className="mt-2 whitespace-pre-line text-sm">{props.feedback}</p>
      </section>
    );
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(props.prompt);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="rounded-2xl border-2 border-violet-500/50 bg-violet-50 p-4 text-violet-950">
      <h2 className="font-semibold">🤖 Step 1 · Check this paper with ChatGPT</h2>
      {!props.now ? (
        <p className="mt-2 text-sm">
          {props.left === 0
            ? `Today's ChatGPT checks (${props.perDay}) are used up. This paper is number ${props.place} in the queue — it will be checked tomorrow.`
            : `This paper is number ${props.place} in the queue. Check the older papers first (first come, first served).`}
        </p>
      ) : (
        <>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
            <li>Tap <strong>Copy request</strong>.</li>
            <li>
              Tap <strong>Open ChatGPT</strong> and paste the request.
              {props.needsFiles && " Also attach the question paper (and the marking scheme) — download them with the buttons above."}
            </li>
            <li>Copy ChatGPT&apos;s full answer, come back, paste it in the box below and tap Save.</li>
          </ol>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={copy} className={`${btn} bg-violet-700 text-white`}>
              {copied ? "✅ Copied" : "📋 Copy request"}
            </button>
            <a href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer" className={`${btn} border border-violet-700 bg-white`}>
              Open ChatGPT
            </a>
          </div>
          <details className="mt-2 text-xs">
            <summary className="cursor-pointer">See the request</summary>
            <textarea readOnly value={props.prompt} rows={8} className="mt-1 w-full rounded-lg border border-black/15 bg-white p-2 font-mono text-xs" />
          </details>
          <form action={action} className="mt-3 flex flex-col gap-2">
            <input type="hidden" name="id" value={props.id} />
            <label className="text-sm font-semibold">
              Paste ChatGPT&apos;s answer here
              <textarea name="feedback" rows={6} required className="mt-1 w-full rounded-lg border border-black/15 bg-white p-2 text-sm font-normal" />
            </label>
            {state?.error && <p className="rounded-lg bg-red-100 px-3 py-2 text-sm text-red-800">{state.error}</p>}
            {state?.ok && <p className="rounded-lg bg-green-100 px-3 py-2 text-sm text-green-900">{state.ok}</p>}
            <button disabled={busy} className={`${btn} bg-violet-700 text-white`}>
              {busy ? "Saving…" : "Save ChatGPT feedback"}
            </button>
          </form>
        </>
      )}
    </section>
  );
}
