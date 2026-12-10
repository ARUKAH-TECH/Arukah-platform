import type { Metadata } from "next";
import Link from "next/link";
import { db, requireLearner } from "@/server/zec/core";
import { COLLECTION_LABEL, DIFFICULTY_LABEL, TYPE_LABEL, appearance, practiceQuery, readFilters } from "@/server/zec/practice";
import { startChosen, toggleSaved } from "@/features/zec/practiceActions";
import { Card } from "../../Card";

export const metadata: Metadata = { title: "Search questions" };
export const dynamic = "force-dynamic";

const field = "mt-1 w-full rounded-lg border border-black/20 px-3 py-2 dark:border-white/20 dark:bg-zinc-900";

type Row = { id: string; class_id: string; subject_id: string; strand: string; sub_strand: string; topic: string; qtype: string; label: string | null; prompt: string; marks: number; collection: string; difficulty: string | null; source: string; paper_section: string; exam_year: number | null; year_verified: boolean };

export default async function Search({ searchParams }: PageProps<"/zec/learn/search">) {
  const me = await requireLearner();
  const sp = await searchParams;
  const f = readFilters(sp);
  if (!f.classId && sp.class === undefined) f.classId = me.class_id;
  const s = db();
  const [{ data: classes }, { data: subjects }, { data: topics }, { data: years }, { data: saved }] = await Promise.all([
    s.from("zec_classes").select("id, name").eq("is_active", true).order("sort"),
    s.from("zec_subjects").select("id, name").eq("status", "active").order("name"),
    f.subjectId ? s.from("zec_curriculum").select("strand, sub_strand, topic").eq("subject_id", f.subjectId).eq("is_active", true).order("sort") : Promise.resolve({ data: [] as never[] }),
    s.from("zec_practice_questions").select("exam_year").eq("year_verified", true).not("exam_year", "is", null).limit(1000),
    s.from("zec_saved_questions").select("question_id").eq("learner_id", me.id),
  ]);
  const searched = Object.values(f).some(Boolean);
  const { data } = searched ? await practiceQuery(f).order("exam_year", { ascending: false, nullsFirst: false }).limit(50) : { data: [] };
  const rows = (data ?? []) as unknown as Row[];
  const subjName = new Map((subjects ?? []).map((x) => [x.id, x.name]));
  const isSaved = new Set((saved ?? []).map((x) => x.question_id));
  const yearList = [...new Set((years ?? []).map((y) => y.exam_year as number))].sort((a, b) => b - a);
  const tp = topics ?? [];
  const here = `/zec/learn/search?${new URLSearchParams(Object.entries(sp).filter(([k, v]) => typeof v === "string" && k !== "problem") as [string, string][]).toString()}`;

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-tight">🔎 Search questions</h1>
      {typeof sp.problem === "string" && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{sp.problem.slice(0, 200)}</p>}
      <Card>
        <form className="grid grid-cols-2 gap-3 text-sm">
          <label>
            Class
            <select name="class" defaultValue={f.classId ?? ""} className={field}>
              <option value="">Any</option>
              {(classes ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Subject
            <select name="subject" defaultValue={f.subjectId ?? ""} className={field}>
              <option value="">Any</option>
              {(subjects ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Strand
            <input name="strand" list="s-strands" defaultValue={f.strand ?? ""} className={field} />
          </label>
          <label>
            Sub-strand
            <input name="sub_strand" list="s-subs" defaultValue={f.subStrand ?? ""} className={field} />
          </label>
          <label>
            Topic
            <input name="topic" list="s-topics" defaultValue={f.topic ?? ""} className={field} />
          </label>
          <label>
            Examination year
            <select name="year" defaultValue={f.year ? String(f.year) : ""} className={field}>
              <option value="">Any</option>
              {yearList.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>
          <label>
            Collection
            <select name="collection" defaultValue={f.collection ?? ""} className={field}>
              <option value="">All</option>
              {Object.entries(COLLECTION_LABEL).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label>
            Question type
            <select name="qtype" defaultValue={f.qtype ?? ""} className={field}>
              <option value="">All</option>
              {Object.entries(TYPE_LABEL).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label>
            Difficulty
            <select name="difficulty" defaultValue={f.difficulty ?? ""} className={field}>
              <option value="">All</option>
              {Object.entries(DIFFICULTY_LABEL).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label>
            Keywords
            <input name="q" defaultValue={f.q ?? ""} placeholder="e.g. fraction" className={field} />
          </label>
          <datalist id="s-strands">
            {[...new Set(tp.map((t) => t.strand))].map((v) => (
              <option key={v} value={v} />
            ))}
          </datalist>
          <datalist id="s-subs">
            {[...new Set(tp.map((t) => t.sub_strand).filter(Boolean))].map((v) => (
              <option key={v} value={v} />
            ))}
          </datalist>
          <datalist id="s-topics">
            {[...new Set(tp.map((t) => t.topic).filter(Boolean))].map((v) => (
              <option key={v} value={v} />
            ))}
          </datalist>
          <button className="col-span-2 rounded-full bg-[#0b3d91] px-5 py-2.5 font-semibold text-white">Search</button>
        </form>
      </Card>

      {searched && (
        <form action={startChosen} className="flex flex-col gap-3">
          <input type="hidden" name="source" value="search" />
          <input type="hidden" name="from" value={here} />
          <p className="text-sm text-foreground/70">
            {rows.length === 50 ? "First 50 questions" : `${rows.length} question${rows.length === 1 ? "" : "s"}`} found. Tick the ones you want, then practise.
          </p>
          {rows.map((r) => (
            <div key={r.id} className="rounded-xl border border-black/10 bg-white p-3 text-sm dark:border-white/10 dark:bg-zinc-900">
              <label className="flex items-start gap-3">
                <input type="checkbox" name="q" value={r.id} defaultChecked className="mt-1 h-5 w-5 shrink-0" />
                <span className="min-w-0">
                  <span className="block text-xs text-foreground/60">
                    {subjName.get(r.subject_id)} · {[r.strand, r.topic].filter(Boolean).join(" › ") || "topic not set"} · {COLLECTION_LABEL[r.collection]}
                    {appearance(r) && ` · ${appearance(r)}`}
                    {r.difficulty && ` · ${DIFFICULTY_LABEL[r.difficulty]}`} · {TYPE_LABEL[r.qtype] ?? r.qtype} · {Number(r.marks)} mk
                  </span>
                  <span className="line-clamp-3 whitespace-pre-line">{r.prompt}</span>
                </span>
              </label>
              <button formAction={toggleSaved} name="save" value={r.id} className="mt-1 text-xs underline">
                {isSaved.has(r.id) ? "🔖 Saved (tap to remove)" : "Save for later"}
              </button>
            </div>
          ))}
          {rows.length > 0 && (
            <div className="sticky bottom-2 flex gap-2">
              <button name="mode" value="instant" className="flex-1 rounded-full bg-[#0b3d91] px-4 py-3 font-semibold text-white shadow-lg">
                One by one, instant feedback
              </button>
              <button name="mode" value="assessment" className="flex-1 rounded-full bg-white px-4 py-3 font-semibold text-[#0b3d91] shadow-lg ring-2 ring-[#0b3d91] dark:bg-zinc-900 dark:text-white">
                As a full set, then results
              </button>
            </div>
          )}
        </form>
      )}
      <Link href="/zec/learn" className="text-center text-sm underline">
        Back to Learn &amp; practise
      </Link>
    </div>
  );
}
