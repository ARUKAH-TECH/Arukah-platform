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
  plan,
  index: initialIndex,
  qLeft: initialQLeft,
  questions,
  saved,
}: {
  attemptId: string;
  examId: string;
  title: string;
  subject: string;
  instructions: string;
  remaining: number;
  /** Answerable questions in order, with each one's share of the time (ms). */
  plan: { id: string; section: string; allot: number }[];
  index: number;
  qLeft: number;
  questions: RoomQuestion[];
  saved: Saved[];
}) {
  const router = useRouter();
  const [remaining, setRemaining] = useState(initial);
  const [online, setOnline] = useState(true);
  const [idx, setIdx] = useState(initialIndex);
  const [qLeft, setQLeft] = useState(initialQLeft);
  const moving = useRef(false);
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [returnedWarning, setReturnedWarning] = useState(false);
  // A skipped question opened again: answered here and saved once with "Save answer".
  const [revisit, setRevisit] = useState<string | null>(null);
  const [revisitPick, setRevisitPick] = useState<{ choice: string | null; text: string }>({ choice: null, text: "" });
  const [revisitMsg, setRevisitMsg] = useState("");
  const [answers, setAnswers] = useState<Record<string, Ans>>(() =>
    Object.fromEntries(saved.map((s) => [s.id, { text: s.text, choice: s.choice, flagged: s.flagged, state: "saved" as const }])),
  );
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const finished = useRef(false);
  const answersRef = useRef(answers);
  answersRef.current = answers;

  const byId = useMemo(() => new Map(questions.map((q) => [q.id, q])), [questions]);
  const answerable = useMemo(() => questions.filter((q) => q.qtype !== "heading" && !q.drawing), [questions]);
  const drawings = useMemo(() => questions.filter((q) => q.drawing), [questions]);

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    router.replace(`/zec/results/${examId}`);
  }, [examId, router]);

  const apply = useCallback(
    (r: { remaining?: number; status?: string; index?: number; left?: number }) => {
      if (typeof r.remaining === "number") setRemaining(r.remaining);
      if (typeof r.index === "number") setIdx((i) => Math.max(i, r.index!));
      if (typeof r.left === "number") setQLeft(r.left);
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
    const t = setInterval(() => {
      if (!online) return;
      setRemaining((r) => Math.max(0, r - 1000));
      setQLeft((r) => Math.max(0, r - 1000));
    }, 1000);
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

  /** Saves the current answer, then asks the server for the next question. */
  const goNext = useCallback(async () => {
    if (moving.current) return;
    moving.current = true;
    try {
      const cur = plan[idx];
      if (cur) {
        clearTimeout(timers.current[cur.id]);
        if (answersRef.current[cur.id] && answersRef.current[cur.id].state !== "saved") await save(cur.id);
      }
      apply(await post("/api/zec/next", { attemptId, index: idx }));
    } catch {
      setOnline(false);
    } finally {
      moving.current = false;
    }
  }, [apply, attemptId, idx, plan, post, save]);

  // The question's time is over: move on (the server has already moved on too).
  useEffect(() => {
    if (online && idx < plan.length && qLeft <= 0) void goNext();
  }, [goNext, idx, online, plan.length, qLeft]);

  async function confirmSubmit() {
    setSubmitting(true);
    for (const [qid, a] of Object.entries(answersRef.current)) if (a.state !== "saved") await save(qid);
    const r = await submitExam(attemptId);
    if (r.ok) finish();
    else setSubmitting(false);
  }

  function openSkipped(qid: string) {
    const had = answers[qid];
    setRevisit(qid);
    setRevisitPick({ choice: had?.choice ?? null, text: had?.text ?? "" });
    setRevisitMsg("");
  }

  async function saveSkipped() {
    const qid = revisit;
    if (!qid || (!revisitPick.choice && !revisitPick.text.trim())) return;
    setRevisitMsg("Saving…");
    try {
      const r = await post("/api/zec/answer", { attemptId, questionId: qid, text: revisitPick.text, choice: revisitPick.choice, flagged: false });
      apply(r);
      if (r.saved) {
        setAnswers((x) => ({ ...x, [qid]: { text: revisitPick.text, choice: revisitPick.choice, flagged: false, state: "saved" } }));
        setRevisit(null);
      } else setRevisitMsg("This question can no longer be answered.");
    } catch {
      setRevisitMsg("Not saved. Check your connection and try again.");
    }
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
                      <input
                        type="radio"
                        name={`q-${q.id}`}
                        checked={a.choice === value}
                        onChange={() => {
                          // Tapping an answer moves on to the next question (owner, 14 Dec 2026).
                          // Answers can be changed afterwards: tap the question's number, or at the end.
                          change(q.id, { choice: value }, 0);
                          setTimeout(() => void goNext(), 700);
                        }}
                        className="mt-1 h-5 w-5"
                      />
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
            <div className="flex flex-wrap items-center justify-end gap-2 text-xs">
              <span className="text-foreground/60">{a.state === "saving" ? "Saving…" : a.state === "unsaved" ? "Not saved yet" : answered(q) ? "✓ Saved" : ""}</span>
            </div>
          </>
        )}
      </div>
    );
  }

  const item = plan[idx];
  const q = item ? byId.get(item.id) : undefined;
  const inReview = idx >= plan.length;
  const share = item ? Math.max(1, item.allot) : 1;
  const qLow = qLeft <= 10_000;
  const sectionCount = new Set(plan.map((p) => p.section)).size;
  const showAnswer = (x: RoomQuestion) => {
    const a = answers[x.id];
    if (!a || (!a.choice && !a.text.trim())) return null;
    if (x.qtype === "mcq") return `${String.fromCharCode(65 + Number(a.choice))}. ${x.options[Number(a.choice)] ?? ""}`;
    if (x.qtype === "tf") return a.choice === "true" ? "True" : "False";
    return a.text;
  };

  return (
    <div className="flex select-none flex-col gap-4" onCopy={(e) => e.preventDefault()} onCut={(e) => e.preventDefault()} onContextMenu={(e) => e.preventDefault()}>
      <style>{`@media print { body * { visibility: hidden !important; } body::after { content: "Printing is not allowed during the examination."; visibility: visible; } }`}</style>

      <div className={`sticky top-0 z-30 -mx-4 border-b px-4 py-2 shadow-sm ${low ? "bg-red-600 text-white" : "bg-white dark:bg-zinc-900"}`}>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-bold">{title}</p>
            <p className="text-xs opacity-75">
              {subject} · {doneCount}/{answerable.length} answered {unsavedCount ? `· ${unsavedCount} saving` : ""}
            </p>
          </div>
          <p className="text-right font-mono tabular-nums" aria-live="off" title="Time left for the whole examination">
            <span className="block text-[10px] font-sans uppercase opacity-70">Total left</span>
            <span className="text-lg font-bold">{online ? fmt(remaining) : "⏸"}</span>
          </p>
        </div>
        {!inReview && item && (
          <div className="mt-2">
            <div className="flex items-center justify-between text-sm font-semibold">
              <span>
                Question {idx + 1} of {plan.length}
                {sectionCount > 1 && ` · Section ${item.section}`}
              </span>
              <span className={`font-mono text-2xl font-bold tabular-nums ${qLow && !low ? "text-red-600" : ""}`} title="Time left for this question">
                ⏱ {online ? fmt(qLeft) : "⏸"}
              </span>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
              <div className={`h-full ${qLow ? "bg-red-500" : "bg-[#f2b705]"}`} style={{ width: `${Math.min(100, (qLeft / share) * 100)}%` }} />
            </div>
          </div>
        )}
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

      {/* Question numbers: green answered, red skipped (tap to answer while time remains), blue now, grey still to come. */}
      <nav aria-label="Questions" className="flex flex-wrap gap-1.5">
        {plan.map((p, n) => {
          const x = byId.get(p.id);
          const done = x ? answered(x) : false;
          const skipped = n < idx && !done;
          const earlier = n < idx;
          const now = n === idx;
          return (
            <button
              key={p.id}
              type="button"
              disabled={!earlier}
              onClick={() => openSkipped(p.id)}
              aria-label={`Question ${n + 1}${done ? (earlier ? ", answered — tap to change" : ", answered") : skipped ? ", not answered — tap to answer" : now ? ", now" : ""}`}
              className={`h-9 min-w-9 rounded-lg px-2 text-sm font-bold ${
                done ? "bg-green-600 text-white" : skipped ? "animate-pulse bg-red-600 text-white" : now ? "bg-[#0b3d91] text-white" : "bg-black/10 text-foreground/50 dark:bg-white/15"
              }`}
            >
              {n + 1}
            </button>
          );
        })}
      </nav>
      {plan.some((p, n) => n < idx && !answered(byId.get(p.id)!)) && (
        <p className="-mt-2 text-xs font-semibold text-red-700">Red numbers were skipped. Tap one to answer it while the total time is not up.</p>
      )}
      {idx > 0 && (
        <p className="-mt-2 text-xs text-foreground/60">Tap a green number to check or change that answer while the total time is not up.</p>
      )}

      {instructions && idx === 0 && (
        <details className="rounded-xl bg-white p-3 text-sm shadow-sm dark:bg-zinc-900" open>
          <summary className="cursor-pointer font-semibold">Instructions</summary>
          <p className="mt-2 whitespace-pre-line leading-6">{instructions}</p>
        </details>
      )}

      {drawings.length > 0 && (
        <details className="rounded-xl border-2 border-dashed border-amber-500 bg-amber-50 p-3 text-sm text-amber-950">
          <summary className="cursor-pointer font-semibold">✏️ Drawing questions ({drawings.length}): answer on paper, not scored here</summary>
          <div className="mt-3 flex flex-col gap-4">{drawings.map((d) => <div key={d.id}>{renderQuestion(d, true)}</div>)}</div>
        </details>
      )}

      {!inReview && q && (
        <section key={q.id} className="rounded-2xl bg-white p-4 shadow-sm dark:bg-zinc-900">
          {renderQuestion(q, true)}
          <div className="mt-5 flex justify-end">
            <button onClick={() => void goNext()} className="rounded-full bg-[#0b3d91] px-6 py-3 font-semibold text-white">
              {idx < plan.length - 1 ? "Next question →" : "Finish: view my answers"}
            </button>
          </div>
          <p className="mt-2 text-right text-xs text-foreground/60">Tap your answer and the next question appears. After the last question you can answer the ones you left and change any answer, while the total time is not up. Each question has its own time; unused seconds are not added to the next question.</p>
        </section>
      )}

      {inReview && (
        <section className="flex flex-col gap-4 rounded-2xl bg-white p-4 shadow-sm dark:bg-zinc-900">
          <h2 className="text-lg font-bold">Your answers</h2>
          <p className="text-sm text-foreground/75">You have finished all the questions. Tap any question to answer or change it while the total time is not up. Then submit. If you do not submit, your answers are submitted when the time ends.</p>
          <ol className="flex flex-col gap-3">
            {plan.map((p, n) => {
              const x = byId.get(p.id);
              if (!x) return null;
              const shown = showAnswer(x);
              return (
                <li
                  key={p.id}
                  onClick={() => openSkipped(p.id)}
                  className={`cursor-pointer rounded-xl border p-3 text-sm ${shown ? "border-black/10 dark:border-white/10" : "border-red-400 bg-red-50 dark:bg-red-950/30"}`}
                >
                  <p className="font-semibold">
                    {n + 1}. <span className="rounded bg-[#0b3d91] px-1.5 text-white">{x.label}</span> <span className="font-normal">{x.prompt.slice(0, 160)}{x.prompt.length > 160 ? "…" : ""}</span>
                  </p>
                  <p className={`mt-1 whitespace-pre-line ${shown ? "" : "font-semibold text-red-700"}`}>{shown ? `${shown}  ✏️ tap to change` : "Not answered — tap to answer"}</p>
                </li>
              );
            })}
          </ol>
          <button onClick={() => setConfirming(true)} className="rounded-full bg-green-700 px-5 py-3 font-semibold text-white">
            Submit my examination
          </button>
        </section>
      )}

      {revisit && byId.get(revisit) && (() => {
        const x = byId.get(revisit)!;
        return (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center" role="dialog" aria-modal="true" aria-label={`Answer question ${x.label}`}>
            <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-4 shadow-xl dark:bg-zinc-900">
              <p className="mb-2 text-xs font-semibold text-red-700">Question · total time left {fmt(remaining)}</p>
              <p className="font-semibold">
                <span className="mr-2 rounded bg-[#0b3d91] px-2 py-0.5 text-sm text-white">{x.label}</span>
                <span className="text-xs text-foreground/60">[{x.marks} mark{x.marks === 1 ? "" : "s"}]</span>
              </p>
              <p className="mt-2 whitespace-pre-line leading-7">{x.prompt}</p>
              {x.image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={x.image} alt={`Diagram for question ${x.label}`} className="mt-3 max-h-80 rounded-lg border" draggable={false} />
              )}
              <div className="mt-3 flex flex-col gap-2">
                {x.qtype === "mcq" || x.qtype === "tf" ? (
                  (x.qtype === "tf" ? ["True", "False"] : x.options).map((o, i) => {
                    const value = x.qtype === "tf" ? String(i === 0) : String(i);
                    return (
                      <label key={i} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${revisitPick.choice === value ? "border-[#0b3d91] bg-[#0b3d91]/10" : "border-black/15 dark:border-white/15"}`}>
                        <input type="radio" name={`skip-${x.id}`} checked={revisitPick.choice === value} onChange={() => setRevisitPick({ choice: value, text: "" })} className="mt-1 h-5 w-5" />
                        <span>
                          {x.qtype === "mcq" && <strong className="mr-2">{String.fromCharCode(65 + i)}.</strong>}
                          {o}
                        </span>
                      </label>
                    );
                  })
                ) : (
                  <textarea
                    value={revisitPick.text}
                    onChange={(e) => setRevisitPick({ choice: null, text: e.target.value })}
                    rows={x.qtype === "gap" ? 2 : 6}
                    placeholder="Type your answer here."
                    className="w-full rounded-lg border border-black/20 px-3 py-3 text-base dark:border-white/20 dark:bg-zinc-900"
                  />
                )}
              </div>
              {revisitMsg && <p className="mt-2 text-sm font-semibold text-red-700">{revisitMsg}</p>}
              <p className="mt-2 text-xs text-foreground/60">You can change it again while the total time is not up.</p>
              <div className="mt-4 flex justify-end gap-3">
                <button type="button" onClick={() => setRevisit(null)} className="rounded-full border border-black/20 px-5 py-2.5 font-semibold dark:border-white/20">
                  Close
                </button>
                <button
                  type="button"
                  disabled={!revisitPick.choice && !revisitPick.text.trim()}
                  onClick={() => void saveSkipped()}
                  className="rounded-full bg-green-700 px-5 py-2.5 font-semibold text-white disabled:opacity-40"
                >
                  Save answer
                </button>
              </div>
            </div>
          </div>
        );
      })()}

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
