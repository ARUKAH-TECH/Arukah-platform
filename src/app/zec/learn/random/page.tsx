import type { Metadata } from "next";
import Link from "next/link";
import { db, requireLearner } from "@/server/zec/core";
import { startPractice } from "@/features/zec/practiceActions";
import { Card } from "../../Card";

export const metadata: Metadata = { title: "Practice generator" };
export const dynamic = "force-dynamic";

const field = "mt-1 w-full rounded-lg border border-black/20 px-3 py-2 dark:border-white/20 dark:bg-zinc-900";
const KINDS = {
  random: { title: "🎲 Random practice generator", note: "ZEC picks approved questions for you, mostly ones you have not tried yet.", source: "random", counts: [10, 20, 30, 40, 50] },
  quiz: { title: "❓ Quick quiz", note: "A short set of questions with instant feedback after each one.", source: "quiz", counts: [5, 10] },
  timed: { title: "⏱ Timed test", note: "Answer the whole set before the clock runs out (about 1½ minutes per mark). It is submitted automatically when time ends.", source: "timed", counts: [10, 20, 30, 40, 50] },
} as const;

export default async function RandomPractice({ searchParams }: PageProps<"/zec/learn/random">) {
  const me = await requireLearner();
  const sp = await searchParams;
  const kind = (String(sp.kind ?? "random") in KINDS ? String(sp.kind ?? "random") : "random") as keyof typeof KINDS;
  const k = KINDS[kind];
  const s = db();
  const subjectId = typeof sp.subject === "string" ? sp.subject : "";
  const [{ data: classes }, { data: subjects }, { data: topics }] = await Promise.all([
    s.from("zec_classes").select("id, name").eq("is_active", true).order("sort"),
    s.from("zec_subjects").select("id, name").eq("status", "active").order("name"),
    subjectId ? s.from("zec_practice_questions").select("topic").eq("subject_id", subjectId).neq("topic", "").limit(2000) : Promise.resolve({ data: [] as never[] }),
  ]);
  const topicList = [...new Set((topics ?? []).map((t) => t.topic as string))].sort();

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-tight">{k.title}</h1>
      <p className="text-sm text-foreground/75">{k.note}</p>
      {typeof sp.problem === "string" && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{sp.problem.slice(0, 200)}</p>}
      {!subjectId ? (
        <Card title="Choose a subject">
          <div className="grid grid-cols-2 gap-2">
            {(subjects ?? []).map((x) => (
              <Link key={x.id} href={`/zec/learn/random?kind=${kind}&subject=${x.id}`} className="rounded-xl border border-black/15 p-3 text-center font-semibold dark:border-white/15">
                {x.name}
              </Link>
            ))}
          </div>
        </Card>
      ) : (
        <Card>
          <form action={startPractice} className="flex flex-col gap-3 text-sm">
            <input type="hidden" name="source" value={k.source} />
            <input type="hidden" name="subject" value={subjectId} />
            <input type="hidden" name="from" value={`/zec/learn/random?kind=${kind}&subject=${subjectId}`} />
            <p className="font-semibold">{(subjects ?? []).find((x) => x.id === subjectId)?.name}</p>
            <label>
              Class
              <select name="class" defaultValue={me.class_id} className={field}>
                <option value="">All classes</option>
                {(classes ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            {topicList.length > 0 && (
              <fieldset>
                <legend>Topics (leave empty for all topics)</legend>
                <div className="mt-1 flex max-h-64 flex-col gap-1 overflow-y-auto rounded-lg border border-black/10 p-2 dark:border-white/10">
                  {topicList.map((t) => (
                    <label key={t} className="flex items-center gap-2">
                      <input type="checkbox" name="topic" value={t} className="h-5 w-5" /> {t}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            <label>
              Difficulty
              <select name="difficulty" defaultValue="mixed" className={field}>
                <option value="mixed">Mixed</option>
                <option value="easy">Easy</option>
                <option value="intermediate">Intermediate</option>
                <option value="difficult">Difficult</option>
              </select>
            </label>
            <label>
              Number of questions
              <select name="count" defaultValue={String(k.counts[0])} className={field}>
                {k.counts.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            {kind === "random" && (
              <label>
                How do you want to practise?
                <select name="mode" defaultValue="instant" className={field}>
                  <option value="instant">One by one, with instant feedback</option>
                  <option value="assessment">The whole set first, then results</option>
                </select>
              </label>
            )}
            <button className="rounded-full bg-[#0b3d91] px-5 py-3 font-semibold text-white">Start</button>
          </form>
        </Card>
      )}
      <Link href="/zec/learn" className="text-center text-sm underline">
        Back to Learn &amp; practise
      </Link>
    </div>
  );
}
