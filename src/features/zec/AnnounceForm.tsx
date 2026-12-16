"use client";

import { useActionState, useState } from "react";
import { sendAnnouncement, type AnnounceState } from "@/features/zec/announceActions";
import { fieldClasses, primaryButtonClasses } from "@/features/admin/ui";

export function AnnounceForm() {
  const [state, action, busy] = useActionState<AnnounceState, FormData>(sendAnnouncement, undefined);
  const [to, setTo] = useState("both");
  const [body, setBody] = useState("");
  const limit = to === "teachers" ? 800 : 600;
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!confirm(`Send this announcement to ${to === "both" ? "all learners and all teachers" : `all ${to}`}? It cannot be taken back.`)) e.preventDefault();
      }}
      className="flex flex-col gap-3"
    >
      <label className="text-sm font-semibold">
        Send to
        <select name="to" value={to} onChange={(e) => setTo(e.target.value)} className={fieldClasses}>
          <option value="both">Learners and teachers</option>
          <option value="learners">Learners only (dashboard notice)</option>
          <option value="teachers">Teachers only (dashboard notice + email)</option>
        </select>
      </label>
      <label className="text-sm font-semibold">
        Title
        <input name="title" required maxLength={120} className={fieldClasses} placeholder="e.g. New mock examination this Saturday" />
      </label>
      <label className="text-sm font-semibold">
        Message
        <textarea name="body" required rows={7} value={body} onChange={(e) => setBody(e.target.value)} className={fieldClasses} />
        <span className={`block text-xs font-normal ${body.length > limit ? "font-semibold text-red-700" : "text-foreground/60"}`}>
          {body.length} / {limit} characters{to !== "teachers" ? " (learner notices hold up to 600)" : ""}
        </span>
      </label>
      <label className="text-sm font-semibold">
        Page to open (optional)
        <input name="link" className={fieldClasses} placeholder="/zec/join" />
      </label>
      {(to === "teachers" || to === "both") && <p className="text-xs text-foreground/70">Teachers also receive it by email, in the ZEC design.</p>}
      {state?.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{state.error}</p>}
      {state?.ok && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm font-semibold text-green-800">✓ {state.ok}</p>}
      <button disabled={busy || body.length > limit} className={`${primaryButtonClasses} self-start`}>
        {busy ? "Sending…" : "📣 Send announcement"}
      </button>
    </form>
  );
}

/** A ready message for friends who are not in ZEC, to pass on: copy, or open WhatsApp with it. */
export function ShareMessage({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <pre className="whitespace-pre-wrap rounded-xl bg-black/5 p-3 font-sans text-sm dark:bg-white/10">{text}</pre>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(text).then(() => setDone(true));
          }}
          className="rounded-full border border-black/20 px-4 py-2 text-sm font-semibold dark:border-white/20"
        >
          {done ? "✓ Copied" : "📋 Copy message"}
        </button>
        <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className="rounded-full bg-[#25D366] px-4 py-2 text-sm font-semibold text-white">
          Share on WhatsApp
        </a>
      </div>
    </div>
  );
}
