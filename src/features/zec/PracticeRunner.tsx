"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { answerInstant, finishSet, type Feedback } from "@/features/zec/practiceActions";
import { ZoomImage } from "@/features/zec/ZoomImage";

export type RunQ = {
  id: string;
  label: string | null;
  qtype: string;
  prompt: string;
  parentPrompt: string | null;
  options: string[];
  marks: number;
  isDrawing: boolean;
  image: string | null;
  pictures?: { url: string; caption: string; alt: string }[];
  optionPictures?: Record<number, string>;
  badge: string;
};

const box = "rounded-2xl border border-black/10 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-zinc-900";

function Question({ q, choice, text, setChoice, setText, locked }: { q: RunQ; choice: string | null; text: string; setChoice: (v: string) => void; setText: (v: string) => void; locked: boolean }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs font-semibold text-foreground/60">
        {q.badge} · {q.marks} mark{q.marks === 1 ? "" : "s"}
      </p>
      {q.parentPrompt && <p className="whitespace-pre-line rounded-lg bg-black/5 p-2 text-sm dark:bg-white/5">{q.parentPrompt}</p>}
      <p className="whitespace-pre-line text-base leading-7">
        {q.label && <strong>{q.label}. </strong>}
        {q.prompt}
      </p>
      {(q.image || (q.pictures ?? []).length > 0) && (
        <div className="flex flex-wrap gap-3">
          {q.image && <ZoomImage src={q.image} alt="Picture for this question (tap to enlarge)" />}
          {(q.pictures ?? []).map((p) => (
            <ZoomImage key={p.url} src={p.url} alt={p.alt} caption={p.caption} />
          ))}
        </div>
      )}
      {q.isDrawing || q.qtype === "practical" ? (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
          ✏️ <strong>TEACHER ASSESSMENT REQUIRED.</strong> Do this on paper and show it to your subject teacher at school. ZEC does not mark drawings or
          practical work online.
        </p>
      ) : q.qtype === "mcq" ? (
        <div className="flex flex-col gap-2">
          {q.options.map((o, i) => (
            <label key={i} className={`flex items-start gap-3 rounded-xl border p-3 ${choice === String(i) ? "border-[#0b3d91] bg-[#0b3d91]/5" : "border-black/15 dark:border-white/15"}`}>
              <input type="radio" name={`q-${q.id}`} checked={choice === String(i)} disabled={locked} onChange={() => setChoice(String(i))} className="mt-1 h-5 w-5" />
              <span>
                <strong>{String.fromCharCode(65 + i)}.</strong> {o}
                {q.optionPictures?.[i] && <ZoomImage src={q.optionPictures[i]} alt={`Option ${String.fromCharCode(65 + i)}`} className="mt-1" />}
              </span>
            </label>
          ))}
        </div>
      ) : q.qtype === "tf" ? (
        <div className="flex gap-2">
          {["true", "false"].map((v) => (
            <label key={v} className={`flex flex-1 items-center justify-center gap-2 rounded-xl border p-3 ${choice === v ? "border-[#0b3d91] bg-[#0b3d91]/5" : "border-black/15 dark:border-white/15"}`}>
              <input type="radio" name={`q-${q.id}`} checked={choice === v} disabled={locked} onChange={() => setChoice(v)} className="h-5 w-5" /> {v === "true" ? "True" : "False"}
            </label>
          ))}
        </div>
      ) : (
        <textarea
          value={text}
          disabled={locked}
          onChange={(e) => setText(e.target.value)}
          rows={q.qtype === "gap" ? 1 : q.qtype === "short" ? 3 : 8}
          maxLength={4000}
          placeholder="Type your answer"
          className="w-full rounded-xl border border-black/20 px-3 py-2 dark:border-white/20 dark:bg-zinc-900"
        />
      )}
    </div>
  );
}

function FeedbackBox({ f }: { f: Feedback }) {
  return (
    <div
      className={`rounded-xl p-3 text-sm ${f.isCorrect === true ? "bg-green-50 text-green-950" : f.isCorrect === false ? "bg-red-50 text-red-950" : "bg-blue-50 text-blue-950"}`}
    >
      <p className="font-bold">
        {f.teacherAssessment ? "Show this work to your teacher." : f.isCorrect === true ? "✅ Correct!" : f.isCorrect === false ? "❌ Not correct." : "📘 Check your answer against the marking scheme."}
      </p>
      {f.correct && (
        <p className="mt-1">
          Correct answer: <strong>{f.correct}</strong>
        </p>
      )}
      {f.explanation && <p className="mt-1 whitespace-pre-line">{f.explanation}</p>}
      {f.scheme && <p className="mt-1 whitespace-pre-line">Marking scheme: {f.scheme}</p>}
      {f.appearances.length > 0 && (
        <p className="mt-2 text-xs">
          Appeared in: {f.appearances.map((a) => `${a.text}${a.kind !== "This question" ? ` (${a.kind.toLowerCase()})` : ""}`).join(" · ")}
        </p>
      )}
    </div>
  );
}

/** Runs a practice set: instant feedback (one by one) or assessment (answer all, then submit; optional timer). */
export function PracticeRunner({ refNo, mode, questions, timeLimitMin, startedAt, done: doneInitially }: { refNo: string; mode: "instant" | "assessment"; questions: RunQ[]; timeLimitMin: number | null; startedAt: string; done: string[] }) {
  const router = useRouter();
  const [i, setI] = useState(() => Math.min(doneInitially.length, Math.max(0, questions.length - 1)));
  const [choices, setChoices] = useState<Record<string, string | null>>({});
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<Record<string, Feedback>>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const shown = useRef(Date.now());
  const deadline = timeLimitMin ? Date.parse(startedAt) + timeLimitMin * 60_000 : null;
  const [left, setLeft] = useState(() => (deadline ? Math.max(0, deadline - Date.now()) : 0));
  const q = questions[i];

  async function submitAll() {
    setBusy(true);
    const r = await finishSet({
      ref: refNo,
      answers: mode === "assessment" ? questions.map((x) => ({ questionId: x.id, choice: choices[x.id] ?? null, text: texts[x.id] ?? "" })) : undefined,
    });
    setBusy(false);
    if (r.error) setProblem(r.error);
    else router.refresh();
  }

  const submitRef = useRef(submitAll);
  submitRef.current = submitAll;
  useEffect(() => {
    if (!deadline) return;
    const t = setInterval(() => {
      const ms = Math.max(0, deadline - Date.now());
      setLeft(ms);
      if (ms <= 0) {
        clearInterval(t);
        void submitRef.current();
      }
    }, 1000);
    return () => clearInterval(t);
  }, [deadline]);

  useEffect(() => {
    shown.current = Date.now();
  }, [i]);

  if (!q) return <p>No questions in this set.</p>;

  async function check() {
    setBusy(true);
    setProblem("");
    const r = await answerInstant({ ref: refNo, questionId: q.id, choice: choices[q.id] ?? null, text: texts[q.id] ?? "", seconds: (Date.now() - shown.current) / 1000 });
    setBusy(false);
    if ("error" in r) setProblem(r.error);
    else setFeedback((f) => ({ ...f, [q.id]: r }));
  }

  const fb = feedback[q.id];
  const answered = mode === "assessment" ? questions.filter((x) => choices[x.id] || (texts[x.id] ?? "").trim()).length : Object.keys(feedback).length + doneInitially.length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between text-sm">
        <span>
          Question {i + 1} of {questions.length} · answered {Math.min(answered, questions.length)}
        </span>
        {deadline && (
          <span className={`rounded-full px-3 py-1 font-mono font-bold ${left < 60_000 ? "bg-red-600 text-white" : "bg-black/5 dark:bg-white/10"}`}>
            ⏱ {Math.floor(left / 60000)}:{String(Math.floor((left % 60000) / 1000)).padStart(2, "0")}
          </span>
        )}
      </div>
      <div className={box}>
        <Question
          q={q}
          choice={choices[q.id] ?? null}
          text={texts[q.id] ?? ""}
          setChoice={(v) => setChoices((c) => ({ ...c, [q.id]: v }))}
          setText={(v) => setTexts((t) => ({ ...t, [q.id]: v }))}
          locked={Boolean(fb) || busy}
        />
        {fb && (
          <div className="mt-3">
            <FeedbackBox f={fb} />
          </div>
        )}
      </div>
      {problem && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{problem}</p>}
      <div className="flex flex-wrap gap-2">
        {i > 0 && (
          <button onClick={() => setI(i - 1)} className="rounded-full border border-black/15 px-4 py-2.5 font-semibold dark:border-white/15">
            ← Back
          </button>
        )}
        {mode === "instant" && !fb && (
          <button disabled={busy} onClick={() => void check()} className="flex-1 rounded-full bg-[#0b3d91] px-5 py-2.5 font-semibold text-white disabled:opacity-60">
            {busy ? "Checking…" : q.isDrawing || q.qtype === "practical" ? "I'll show my teacher – continue" : "Check my answer"}
          </button>
        )}
        {i < questions.length - 1 && (mode === "assessment" || fb) && (
          <button onClick={() => setI(i + 1)} className="flex-1 rounded-full bg-[#0b3d91] px-5 py-2.5 font-semibold text-white">
            Next →
          </button>
        )}
        {(i === questions.length - 1 || mode === "instant") && (mode === "assessment" || fb || i === questions.length - 1) && (
          <button
            disabled={busy}
            onClick={() => {
              if (mode === "assessment" && answered < questions.length && !confirm(`You answered ${answered} of ${questions.length}. Submit now?`)) return;
              void submitAll();
            }}
            className="rounded-full border-2 border-green-700 px-5 py-2.5 font-semibold text-green-800 disabled:opacity-60 dark:text-green-300"
          >
            {mode === "assessment" ? "Submit and see results" : "Finish"}
          </button>
        )}
      </div>
    </div>
  );
}

export { FeedbackBox };
