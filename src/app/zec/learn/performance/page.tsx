import type { Metadata } from "next";
import Link from "next/link";
import { db, requireLearner } from "@/server/zec/core";
import { startPractice } from "@/features/zec/practiceActions";
import { Card } from "../../Card";

export const metadata: Metadata = { title: "My performance" };
export const dynamic = "force-dynamic";

type A = { is_correct: boolean | null; answered_at: string; zec_questions: { subject_id: string; topic: string; zec_subjects: { name: string } | null } | null };

export default async function Performance() {
  const me = await requireLearner();
  const s = db();
  const [{ data: rows }, { data: formal }] = await Promise.all([
    s
      .from("zec_practice_answers")
      .select("is_correct, answered_at, zec_questions(subject_id, topic, zec_subjects(name))")
      .eq("learner_id", me.id)
      .order("answered_at", { ascending: false })
      .limit(5000),
    s
      .from("zec_results")
      .select("pct, zec_attempts!inner(learner_id), zec_exams!inner(results_status, zec_subjects(name))")
      .eq("zec_attempts.learner_id", me.id)
      .eq("zec_exams.results_status", "released")
      .eq("zec_exams.is_trial", false),
  ]);
  const all = (rows ?? []) as unknown as A[];
  const marked = all.filter((a) => a.is_correct !== null);
  const right = marked.filter((a) => a.is_correct).length;

  // By subject and by topic (only automatically marked answers count towards accuracy).
  const bySubject = new Map<string, { name: string; n: number; ok: number }>();
  const byTopic = new Map<string, { subjectId: string; subject: string; topic: string; n: number; ok: number }>();
  for (const a of marked) {
    const q = a.zec_questions;
    if (!q) continue;
    const sn = q.zec_subjects?.name ?? "Subject";
    const sv = bySubject.get(q.subject_id) ?? { name: sn, n: 0, ok: 0 };
    sv.n++;
    if (a.is_correct) sv.ok++;
    bySubject.set(q.subject_id, sv);
    if (q.topic) {
      const k = `${q.subject_id}|${q.topic}`;
      const tv = byTopic.get(k) ?? { subjectId: q.subject_id, subject: sn, topic: q.topic, n: 0, ok: 0 };
      tv.n++;
      if (a.is_correct) tv.ok++;
      byTopic.set(k, tv);
    }
  }
  const topics = [...byTopic.values()].filter((t) => t.n >= 3);
  const weak = topics.filter((t) => t.ok / t.n < 0.5).sort((a, b) => a.ok / a.n - b.ok / b.n);
  const strong = topics.filter((t) => t.ok / t.n >= 0.75).sort((a, b) => b.ok / b.n - a.ok / a.n);
  const middle = topics.filter((t) => t.ok / t.n >= 0.5 && t.ok / t.n < 0.75);

  // Improvement: accuracy per week for the last 8 weeks.
  const week = (iso: string) => Math.floor((Date.now() - Date.parse(iso)) / (7 * 86_400_000));
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const w = marked.filter((a) => week(a.answered_at) === 7 - i);
    return { label: i === 7 ? "This week" : `${7 - i} wk ago`, n: w.length, pct: w.length ? Math.round((w.filter((a) => a.is_correct).length / w.length) * 100) : null };
  });

  const formalBy = new Map<string, number[]>();
  for (const r of (formal ?? []) as unknown as { pct: number; zec_exams: { zec_subjects: { name: string } | null } }[]) {
    const k = r.zec_exams.zec_subjects?.name ?? "Subject";
    formalBy.set(k, [...(formalBy.get(k) ?? []), Number(r.pct)]);
  }
  const pct = (t: { n: number; ok: number }) => Math.round((t.ok / t.n) * 100);

  const Practise = ({ t, label }: { t: { subjectId: string; topic: string }; label: string }) => (
    <form action={startPractice}>
      <input type="hidden" name="source" value="revision" />
      <input type="hidden" name="subject" value={t.subjectId} />
      <input type="hidden" name="topic" value={t.topic} />
      <input type="hidden" name="count" value="10" />
      <input type="hidden" name="from" value="/zec/learn/performance" />
      <button className="rounded-full bg-[#0b3d91] px-3 py-1 text-xs font-semibold text-white">{label}</button>
    </form>
  );

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-tight">📈 My performance</h1>
      <p className="text-sm text-foreground/75">This is private to you. ZEC never ranks learners publicly.</p>
      <div className="grid grid-cols-3 gap-3 text-center">
        {[
          ["Attempted", String(all.length)],
          ["Correct", String(right)],
          ["Incorrect", String(marked.length - right)],
        ].map(([l, v]) => (
          <div key={l} className="rounded-2xl bg-white p-3 shadow-sm dark:bg-zinc-900">
            <p className="text-2xl font-bold">{v}</p>
            <p className="text-xs text-foreground/60">{l}</p>
          </div>
        ))}
      </div>

      <Card title="Practice by subject">
        {!bySubject.size && <p className="text-sm text-foreground/70">Practise some questions to see your progress.</p>}
        <ul className="flex flex-col gap-2 text-sm">
          {[...bySubject.values()].map((v) => (
            <li key={v.name}>
              <span className="flex justify-between">
                <span>{v.name}</span>
                <span>
                  {pct(v)}% of {v.n}
                </span>
              </span>
              <span className="mt-1 block h-2 rounded-full bg-black/10 dark:bg-white/10">
                <span className="block h-2 rounded-full bg-[#0b3d91]" style={{ width: `${pct(v)}%` }} />
              </span>
            </li>
          ))}
        </ul>
      </Card>

      <Card title="Improvement over time (practice accuracy)">
        <div className="flex items-end gap-1" style={{ height: 120 }} aria-label="Weekly accuracy">
          {weeks.map((w) => (
            <div key={w.label} className="flex flex-1 flex-col items-center justify-end gap-1">
              <span className="text-[10px]">{w.pct === null ? "" : `${w.pct}%`}</span>
              <span className="w-full rounded-t bg-[#0b3d91]" style={{ height: `${w.pct ?? 0}px` }} />
              <span className="text-center text-[10px] leading-tight text-foreground/60">{w.label}</span>
            </div>
          ))}
        </div>
      </Card>

      <div id="revise" className="scroll-mt-4">
        <Card title="Your revision plan">
          {!topics.length && <p className="text-sm text-foreground/70">After at least 3 marked answers in a topic, ZEC shows what to revise here.</p>}
          {weak.length > 0 && <p className="mb-1 text-sm font-semibold text-red-700">Needs practice</p>}
          <ul className="flex flex-col gap-2 text-sm">
            {weak.map((t) => (
              <li key={t.subject + t.topic} className="flex items-center justify-between gap-2">
                <span>
                  {t.subject} – {t.topic}: <strong>{pct(t)}%</strong>
                </span>
                <Practise t={t} label="Revise" />
              </li>
            ))}
          </ul>
          {middle.length > 0 && <p className="mb-1 mt-3 text-sm font-semibold text-amber-800">Getting there</p>}
          <ul className="flex flex-col gap-2 text-sm">
            {middle.map((t) => (
              <li key={t.subject + t.topic} className="flex items-center justify-between gap-2">
                <span>
                  {t.subject} – {t.topic}: {pct(t)}%
                </span>
                <Practise t={t} label="Practise" />
              </li>
            ))}
          </ul>
          {strong.length > 0 && <p className="mb-1 mt-3 text-sm font-semibold text-green-800">Good progress</p>}
          <ul className="flex flex-col gap-1 text-sm">
            {strong.map((t) => (
              <li key={t.subject + t.topic}>
                {t.subject} – {t.topic}: {pct(t)}% ✅
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {formalBy.size > 0 && (
        <Card title="Examination results (released)">
          <ul className="flex flex-col gap-1 text-sm">
            {[...formalBy.entries()].map(([k, v]) => (
              <li key={k}>
                {k}: average {Math.round(v.reduce((a, b) => a + b, 0) / v.length)}% over {v.length} examination(s)
              </li>
            ))}
          </ul>
        </Card>
      )}
      <Link href="/zec/learn" className="text-center text-sm underline">
        Back to Learn &amp; practise
      </Link>
    </div>
  );
}
