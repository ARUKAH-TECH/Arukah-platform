"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { submitExam } from "@/features/zec/examRoomActions";

export type RoomQuestion = {
  id: string;
  parent: string | null;
  label: string;
  qtype: string;
  prompt: string;
  options: string[];
  marks: number;
  drawing: boolean;
  image: string | null;
};
type Saved = { id: string; text: string; choice: string | null; flagged: boolean };
type Ans = { text: string; choice: string | null; flagged: boolean; state: "saved" | "saving" | "unsaved" };

const BEAT_MS = 15_000;

function fmt(ms: number) {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  return `${h ? `${h}:` : ""}${String(m).padStart(h ? 2 : 1, "0")}:${String(s).padStart(2, "0")}`;
}

export function ExamRoom({
  attemptId,
  examId,
  title,
  subject,
  instructions,
  remaining: initial,
  questions,
  saved,
}: {
  attemptId: string;
  examId: string;
  title: string;
  subject: string;
  instructions: string;
  remaining: number;
  questions: RoomQuestion[];
  saved: Saved[];
}) {
  const router = useRouter();
  const [remaining, setRemaining] = useState(initial);
  const [online, setOnline] = useState(true);
  const [mode, setMode] = useState<"one" | "all">("one");
  const [current, setCurrent] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [returnedWarning, setReturnedWarning] = useState(false);
  const [answers, setAnswers] = useState<Record<string, Ans>>(() =>
    Object.fromEntries(saved.map((s) => [s.id, { text: s.text, choice: s.choice, flagged: s.flagged, state: "saved" as const }])),
  );
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const finished = useRef(false);
  const answersRef = useRef(answers);
  answersRef.current = answers;

  const byId = useMemo(() => new Map(questions.map((q) => [q.id, q])), [questions]);
  const answerable = useMemo(() => questions.filter((q) => q.qtype !== "heading" && !q.drawing), [questions]);
  const navItems = useMemo(() => questions.filter((q) => q.qtype !== "heading"), [questions]);

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    router.replace(`/zec/results/${examId}`);
  }, [examId, router]);

  const apply = useCallback(
    (r: { remaining?: number; status?: string }) => {
      if (typeof r.remaining === "number") setRemaining(r.remaining);
      if (r.status && r.status !== "in_progress") finish();
    },
    [finish],
  );

  const post = useCallback(async (url: string, body: object) => {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
    if (res.status === 403) {
      window.location.href = "/zec?signin=1";
      throw new Error("signed out");
    }
    if (!res.ok) throw new Error(String(res.status));
    return res.json();
  }, []);

  const beat = useCallback(async () => {
    try {
      apply(await post("/api/zec/beat", { attemptId }));
      setOnline(true);
    } catch {
      setOnline(false);
    }
  }, [apply, attemptId, post]);

  const save = useCallback(
    async (qid: string) => {
      const a = answersRef.current[qid];
      if (!a || !navigator.onLine) return;
      setAnswers((x) => ({ ...x, [qid]: { ...x[qid], state: "saving" } }));
      try {
        const r = await post("/api/zec/answer", { attemptId, questionId: qid, text: a.text, choice: a.choice, flagged: a.flagged });
        apply(r);
        setOnline(true);
        setAnswers((x) => (x[qid] === a || x[qid]?.state === "saving" ? { ...x, [qid]: { ...x[qid], state: r.saved ? "saved" : "unsaved" } } : x));
      } catch {
        setOnline(false);
        setAnswers((x) => ({ ...x, [qid]: { ...x[qid], state: "unsaved" } }));
      }
    },
    [apply, attemptId, post],
  );

  function change(qid: string, patch: Partial<Ans>, delay = 700) {
    if (!online) return;
    setAnswers((x) => ({ ...x, [qid]: { ...(x[qid] ?? { text: "", choice: null, flagged: false }), ...patch, state: "unsaved" } }));
    clearTimeout(timers.current[qid]);
    timers.current[qid] = setTimeout(() => void save(qid), delay);
  }

  // Server signal every 15 s; local countdown every second while online.
  useEffect(() => {
    const b = setInterval(() => void beat(), BEAT_MS);
    const t = setInterval(() => setRemaining((r) => (online ? Math.max(0, r - 1000) : r)), 1000);
    return () => {
      clearInterval(b);
      clearInterval(t);
    };
  }, [beat, online]);

  // Backup save every 30 s of anything not yet saved.
  useEffect(() => {
    const id = setInterval(() => {
      for (const [qid, a] of Object.entries(answersRef.current)) if (a.state === "unsaved") void save(qid);
    }, 30_000);
    return () => clearInterval(id);
  }, [save]);

  useEffect(() => {
    if (remaining <= 0) void beat();
  }, [remaining, beat]);

  useEffect(() => {
    const off = () => setOnline(false);
    const on = () => void beat();
    const vis = () => {
      const kind = document.visibilityState === "hidden" ? "exit" : "return";
      void post("/api/zec/event", { attemptId, kind }).catch(() => {});
      if (kind === "return") {
        setReturnedWarning(true);
        void beat();
      }
    };
    window.addEventListener("offline", off);
    window.addEventListener("online", on);
    document.addEventListener("visibilitychange", vis);
    return () => {
      window.removeEventListener("offline", off);
      window.removeEventListener("online", on);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [attemptId, beat, post]);

  async function confirmSubmit() {
    setSubmitting(true);
    for (const [qid, a] of Object.entries(answersRef.current)) if (a.state !== "saved") await save(qid);
    const r = await submitExam(attemptId);
    if (r.ok) finish();
    else setSubmitting(false);
  }

  const answered = (q: RoomQuestion) => {
    const a = answers[q.id];
    return Boolean(a && (a.choice || a.text.trim()));
  };
  const doneCount = answerable.filter(answered).length;
  const low = remaining < 5 * 60_000;
  const unsavedCount = Object.values(answers).filter((a) => a.state !== "saved").length;

  function parentsOf(q: RoomQuestion) {
    const out: RoomQuestion[] = [];
    let p = q.parent ? byId.get(q.parent) : undefined;
    while (p) {
      out.unshift(p);
      p = p.parent ? byId.get(p.parent) : undefined;
    }
    return out;
  }

  // A plain function (not a component) so typing never remounts the answer box.
  function renderQuestion(q: RoomQuestion, withParents: boolean) {
    const a = answers[q.id] ?? { text: "", choice: null, flagged: false, state: "saved" as const };
    return (
      <div className="flex flex-col gap-3">
        {withParents &&
          parentsOf(q).map((p) => (
            <div key={p.id} className="text-sm text-foreground/80">
              <span className="font-bold">{p.label}</span> <span className="whitespace-pre-line">{p.prompt}</span>
              {p.image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.image} alt={`Diagram for question ${p.label}`} className="mt-2 max-h-96 rounded-lg border" draggable={false} />
              )}
            </div>
          ))}
        <div>
          <p className="font-semibold">
            {q.label && <span className="mr-2 rounded bg-[#0b3d91] px-2 py-0.5 text-sm text-white">{q.label}</span>}
            {q.qtype !== "heading" && !q.drawing && <span className="text-xs text-foreground/60">[{q.marks} mark{q.marks === 1 ? "" : "s"}]</span>}
          </p>
          <p className="mt-2 whitespace-pre-line leading-7">{q.prompt}</p>
          {q.image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={q.image} alt={`Diagram for question ${q.label}`} className="mt-3 max-h-[28rem] w-auto rounded-lg border" draggable={false} />
          )}
        </div>
        {q.drawing ? (
          <div className="rounded-xl border-2 border-dashed border-amber-500 bg-amber-50 p-4 text-sm text-amber-950">
            <p className="font-bold">Drawing question — Exclude from score</p>
            <p className="mt-1">
              Answer this question in your exercise book or on the required drawing paper. Show your completed work to your teacher for assessment. Do not upload your
              drawing here.
            </p>
            <p className="mt-1 font-semibold">Not included in examination score.</p>
          </div>
        ) : q.qtype === "heading" ? null : (
          <>
            {(q.qtype === "mcq" || q.qtype === "tf") && (
              <div className="flex flex-col gap-2" role="radiogroup" aria-label={`Answer for ${q.label}`}>
                {(q.qtype === "tf" ? ["True", "False"] : q.options).map((o, i) => {
                  const value = q.qtype === "tf" ? String(i === 0) : String(i);
                  return (
                    <label key={i} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${a.choice === value ? "border-[#0b3d91] bg-[#0b3d91]/10" : "border-black/15 dark:border-white/15"}`}>
                      <input type="radio" name={`q-${q.id}`} checked={a.choice === value} onChange={() => change(q.id, { choice: value }, 0)} className="mt-1 h-5 w-5" />
                      <span>
                        {q.qtype === "mcq" && <strong className="mr-2">{String.fromCharCode(65 + i)}.</strong>}
                        {o}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
            {q.qtype === "gap" && (
              <input
                value={a.text}
                onChange={(e) => change(q.id, { text: e.target.value })}
                placeholder="Type the missing word or words"
                className="w-full rounded-lg border border-black/20 px-3 py-3 text-base dark:border-white/20 dark:bg-zinc-900"
              />
            )}
            {(q.qtype === "short" || q.qtype === "essay" || q.qtype === "practical") && (
              <textarea
                value={a.text}
                onChange={(e) => change(q.id, { text: e.target.value })}
                rows={q.qtype === "short" ? 3 : 10}
                placeholder="Type your answer here. You can use paragraphs, numbering and new lines."
                className="w-full resize-y rounded-lg border border-black/20 px-3 py-3 text-base leading-7 dark:border-white/20 dark:bg-zinc-900"
              />
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => change(q.id, { flagged: !a.flagged }, 0)}
                className={`rounded-full border px-3 py-1.5 font-semibold ${a.flagged ? "border-amber-500 bg-amber-100 text-amber-900" : "border-black/15 dark:border-white/20"}`}
              >
                {a.flagged ? "🚩 Marked for review (tap to remove)" : "🏳️ Mark for review"}
              </button>
              <span className="text-foreground/60">{a.state === "saving" ? "Saving…" : a.state === "unsaved" ? "Not saved yet" : answered(q) ? "✓ Saved" : ""}</span>
            </div>
          </>
        )}
      </div>
    );
  }

  const q = navItems[current];

  return (
    <div className="flex select-none flex-col gap-4" onCopy={(e) => e.preventDefault()} onCut={(e) => e.preventDefault()} onContextMenu={(e) => e.preventDefault()}>
      <style>{`@media print { body * { visibility: hidden !important; } body::after { content: "Printing is not allowed during the examination."; visibility: visible; } }`}</style>

      <div className={`sticky top-0 z-30 -mx-4 flex items-center justify-between gap-3 border-b px-4 py-2 shadow-sm ${low ? "bg-red-600 text-white" : "bg-white dark:bg-zinc-900"}`}>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold">{title}</p>
          <p className="text-xs opacity-75">
            {subject} · {doneCount}/{answerable.length} answered {unsavedCount ? `· ${unsavedCount} saving` : ""}
          </p>
        </div>
        <p className="font-mono text-2xl font-bold tabular-nums" aria-live="off" title="Time left">
          {online ? fmt(remaining) : "⏸"}
        </p>
      </div>

      {!online && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0b3d91]/95 p-6 text-center text-white">
          <div>
            <p className="text-4xl">📶</p>
            <p className="mt-3 text-xl font-bold">Connection lost</p>
            <p className="mt-2 max-w-sm text-sm leading-6">
              The questions are hidden and your time is paused (up to 10 minutes in total for this examination). Answers already saved are safe. Reconnect to continue.
            </p>
            <button onClick={() => void beat()} className="mt-5 rounded-full bg-white px-6 py-3 font-semibold text-[#0b3d91]">
              Try again
            </button>
          </div>
        </div>
      )}

      {returnedWarning && (
        <div role="alert" className="rounded-xl border-2 border-red-500 bg-red-50 p-3 text-sm text-red-900">
          ⚠️ You left the examination page. This has been recorded. Please stay on this page until you finish.{" "}
          <button onClick={() => setReturnedWarning(false)} className="font-semibold underline">
            OK
          </button>
        </div>
      )}

      {instructions && (
        <details className="rounded-xl bg-white p-3 text-sm shadow-sm dark:bg-zinc-900" open>
          <summary className="cursor-pointer font-semibold">Instructions</summary>
          <p className="mt-2 whitespace-pre-line leading-6">{instructions}</p>
        </details>
      )}

      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex rounded-full border border-black/15 p-1 text-sm dark:border-white/20">
          <button onClick={() => setMode("one")} className={`rounded-full px-3 py-1.5 ${mode === "one" ? "bg-[#0b3d91] text-white" : ""}`}>
            One at a time
          </button>
          <button onClick={() => setMode("all")} className={`rounded-full px-3 py-1.5 ${mode === "all" ? "bg-[#0b3d91] text-white" : ""}`}>
            Full paper
          </button>
        </div>
        <button onClick={() => setConfirming(true)} className="rounded-full bg-green-700 px-4 py-2 text-sm font-semibold text-white">
          Submit
        </button>
      </div>

      <nav aria-label="Questions" className="flex flex-wrap gap-1.5">
        {navItems.map((n, i) => {
          const a = answers[n.id];
          const cls = n.drawing
            ? "border-dashed border-amber-500 text-amber-800"
            : answered(n)
              ? "border-green-700 bg-green-700 text-white"
              : "border-black/25 bg-white dark:border-white/25 dark:bg-zinc-900";
          return (
            <button
              key={n.id}
              onClick={() => {
                setCurrent(i);
                if (mode === "all") document.getElementById(`q-${n.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              className={`relative min-w-11 rounded-lg border px-2 py-1.5 text-xs font-semibold ${cls} ${mode === "one" && i === current ? "ring-2 ring-[#f2b705]" : ""}`}
              aria-label={`Question ${n.label}${answered(n) ? ", answered" : n.drawing ? ", drawing" : ", not answered"}${a?.flagged ? ", marked for review" : ""}`}
            >
              {n.label || i + 1}
              {a?.flagged && <span className="absolute -right-1 -top-2 text-[11px]">🚩</span>}
            </button>
          );
        })}
      </nav>
      <p className="text-xs text-foreground/60">Green = answered · white = not answered · dashed = drawing (not scored) · 🚩 = marked for review</p>

      {mode === "one" && q && (
        <section className="rounded-2xl bg-white p-4 shadow-sm dark:bg-zinc-900">
          {renderQuestion(q, true)}
          <div className="mt-5 flex justify-between gap-3">
            <button disabled={current === 0} onClick={() => setCurrent((c) => c - 1)} className="rounded-full border border-black/20 px-5 py-2.5 font-semibold disabled:opacity-40 dark:border-white/20">
              ← Previous
            </button>
            {current < navItems.length - 1 ? (
              <button onClick={() => setCurrent((c) => c + 1)} className="rounded-full bg-[#0b3d91] px-5 py-2.5 font-semibold text-white">
                Next →
              </button>
            ) : (
              <button onClick={() => setConfirming(true)} className="rounded-full bg-green-700 px-5 py-2.5 font-semibold text-white">
                Finish and submit
              </button>
            )}
          </div>
        </section>
      )}

      {mode === "all" && (
        <div className="flex flex-col gap-4">
          {questions.map((x) =>
            x.qtype === "heading" ? (
              <section key={x.id} id={`q-${x.id}`} className="scroll-mt-20 rounded-2xl bg-[#0b3d91]/5 p-4">
                {renderQuestion(x, false)}
              </section>
            ) : (
              <section key={x.id} id={`q-${x.id}`} className="scroll-mt-20 rounded-2xl bg-white p-4 shadow-sm dark:bg-zinc-900">
                {renderQuestion(x, false)}
              </section>
            ),
          )}
          <button onClick={() => setConfirming(true)} className="rounded-full bg-green-700 px-5 py-3 font-semibold text-white">
            Finish and submit
          </button>
        </div>
      )}

      {confirming && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="submit-title">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl dark:bg-zinc-900">
            <h2 id="submit-title" className="text-lg font-bold">
              Submit examination?
            </h2>
            <p className="mt-2 leading-7">Are you sure you want to submit this examination? You will not be able to change your answers after submission.</p>
            {doneCount < answerable.length && (
              <p className="mt-2 text-sm font-semibold text-amber-800">You have {answerable.length - doneCount} unanswered question(s).</p>
            )}
            <div className="mt-5 flex justify-end gap-3">
              <button disabled={submitting} onClick={() => setConfirming(false)} className="rounded-full border border-black/20 px-5 py-2.5 font-semibold dark:border-white/20">
                Go Back
              </button>
              <button disabled={submitting} onClick={() => void confirmSubmit()} className="rounded-full bg-green-700 px-5 py-2.5 font-semibold text-white">
                {submitting ? "Submitting…" : "Confirm Submission"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
