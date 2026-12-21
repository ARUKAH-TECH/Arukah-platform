"use client";

import { useState } from "react";
import Link from "next/link";
import { submitTask } from "@/features/portal/actions";

export type PublicQuestion = { q: string; kind: "choice" | "short" | "written"; options: string[]; marks: number };

/** Answering an online task. The correct answers never reach the phone; marking happens on the server. */
export function TaskForm({ taskId, questions }: { taskId: string; questions: PublicQuestion[] }) {
  const [given, setGiven] = useState<string[]>(() => questions.map(() => ""));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ score: number; outOf: number; waiting: boolean } | null>(null);

  const set = (i: number, v: string) => setGiven((g) => g.map((x, j) => (j === i ? v : x)));
  const unanswered = given.filter((g) => !g.trim()).length;

  if (done) {
    return (
      <div className="rounded-3xl border-2 border-emerald-500 bg-white p-6 text-center shadow-md">
        <p className="text-4xl" aria-hidden="true">
          🎉
        </p>
        <h2 className="font-classic mt-2 text-2xl font-semibold text-[#0d2a5c]">Handed in!</h2>
        <p className="mt-2 text-lg font-bold">
          Score so far: {done.score}/{done.outOf}
        </p>
        {done.waiting && <p className="mt-2 text-sm text-[#5b5145]">Your written answers will be marked by your teacher, then your final score shows in the portal.</p>}
        <Link href="/students/home#tasks" className="mt-5 inline-block rounded-full bg-[#0d2a5c] px-6 py-3 font-bold text-white">
          Back to my portal
        </Link>
      </div>
    );
  }

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (unanswered > 0 && !window.confirm(`${unanswered} question${unanswered === 1 ? " is" : "s are"} not answered. Hand in anyway?`)) return;
        setBusy(true);
        setError("");
        try {
          const r = await submitTask(taskId, given);
          if (r.ok) setDone({ score: r.score, outOf: r.outOf, waiting: r.waiting });
          else setError(r.message);
        } catch {
          setError("Your answers couldn't be sent. Check your internet and try again.");
        }
        setBusy(false);
      }}
      className="flex flex-col gap-4"
    >
      {questions.map((q, i) => (
        <fieldset key={i} className="rounded-2xl border border-[#e6d9b8] bg-white p-4 shadow-sm">
          <legend className="sr-only">Question {i + 1}</legend>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#b08a2e]">
            Question {i + 1} · {q.marks} mark{q.marks === 1 ? "" : "s"}
          </p>
          <p className="mt-1 whitespace-pre-line text-base font-medium leading-7">{q.q}</p>
          {q.kind === "choice" ? (
            <div className="mt-3 flex flex-col gap-2">
              {q.options.map((opt, j) => (
                <label key={j} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 ${given[i] === opt ? "border-[#0d2a5c] bg-[#eef3ff] font-semibold" : "border-[#d8ccb0]"}`}>
                  <input type="radio" name={`q${i}`} value={opt} checked={given[i] === opt} onChange={() => set(i, opt)} className="h-4 w-4 accent-[#0d2a5c]" />
                  <span>
                    {String.fromCharCode(65 + j)}. {opt}
                  </span>
                </label>
              ))}
            </div>
          ) : q.kind === "short" ? (
            <input value={given[i]} onChange={(e) => set(i, e.target.value)} placeholder="Your answer" className="mt-3 w-full rounded-xl border border-[#d8ccb0] px-3 py-2.5 text-base" />
          ) : (
            <>
              <textarea value={given[i]} onChange={(e) => set(i, e.target.value)} rows={4} placeholder="Write your answer" className="mt-3 w-full rounded-xl border border-[#d8ccb0] px-3 py-2.5 text-base" />
              <p className="mt-1 text-xs text-[#6b5e4c]">Your teacher marks this answer.</p>
            </>
          )}
        </fieldset>
      ))}
      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <button disabled={busy} className="rounded-full bg-[#0d2a5c] px-6 py-3.5 text-base font-bold text-white disabled:opacity-60">
        {busy ? "Handing in…" : "Hand in my answers"}
      </button>
      <p className="text-center text-xs text-[#6b5e4c]">You can hand in only once, so check your answers first.</p>
    </form>
  );
}
