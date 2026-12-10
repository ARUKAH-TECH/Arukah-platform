import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/server/auth";
import { db } from "@/server/zec/core";
import { AdminShell } from "@/features/admin/AdminShell";
import { ActionForm } from "@/features/zec/ActionForm";
import { addTopics, scanRepeats, setTopicActive } from "@/features/zec/curriculumActions";
import { decideMatch } from "@/features/zec/reviewActions";
import { fieldClasses, primaryButtonClasses, secondaryButtonClasses } from "@/features/admin/ui";
import { ZecNav, box } from "../ZecNav";

export const metadata: Metadata = { title: "ZEC strands, topics and repeats" };
export const dynamic = "force-dynamic";

type M = {
  id: string;
  score: number;
  status: string;
  q: { id: string; label: string | null; prompt: string; exam_year: number | null; year_verified: boolean; source: string; paper_section: string; collection: string } | null;
  o: { id: string; label: string | null; prompt: string; exam_year: number | null; year_verified: boolean; source: string; paper_section: string; collection: string } | null;
};

const where = (x: M["q"]) =>
  x ? [x.collection === "past" ? "past question" : x.collection === "ai" ? "AI practice" : "ZEC", x.source, x.exam_year ? `${x.exam_year}${x.year_verified ? "" : " (not verified)"}` : "", x.paper_section].filter(Boolean).join(" · ") : "";

export default async function Curriculum({ searchParams }: PageProps<"/admin/zec/curriculum">) {
  const admin = await requireAdmin();
  const sp = await searchParams;
  const s = db();
  const { data: subjects } = await s.from("zec_subjects").select("id, name").eq("status", "active").order("name");
  const subjectId = String(sp.subject ?? subjects?.[0]?.id ?? "");
  const cols = "id, label, prompt, exam_year, year_verified, source, paper_section, collection";
  const [{ data: topics }, { data: matches }, { data: stats }] = await Promise.all([
    s.from("zec_curriculum").select("id, strand, sub_strand, topic, is_active").eq("subject_id", subjectId || "00000000-0000-0000-0000-000000000000").order("sort"),
    s
      .from("zec_question_matches")
      .select(`id, score, status, q:zec_questions!zec_question_matches_question_id_fkey(${cols}), o:zec_questions!zec_question_matches_match_id_fkey(${cols})`)
      .eq("status", "open")
      .order("score", { ascending: false })
      .limit(50),
    s.from("zec_questions").select("collection, review_status, topic").eq("subject_id", subjectId || "00000000-0000-0000-0000-000000000000").eq("is_archived", false).neq("qtype", "heading"),
  ]);
  const st = stats ?? [];
  const count = (f: (x: (typeof st)[number]) => boolean) => st.filter(f).length;

  return (
    <AdminShell email={admin.email}>
      <h1 className="text-2xl font-semibold tracking-tight">🧭 Strands, topics &amp; repeated questions</h1>
      <ZecNav active="curriculum" />
      <form className="mt-4 flex flex-wrap items-end gap-2">
        <label className="text-sm">
          Subject
          <select name="subject" defaultValue={subjectId} className={fieldClasses}>
            {(subjects ?? []).map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        <button className={secondaryButtonClasses}>Show</button>
      </form>

      <section className={`${box} mt-6 text-sm`}>
        <h2 className="font-semibold">Question bank for this subject</h2>
        <p className="mt-1">
          Past questions: <strong>{count((x) => x.collection === "past")}</strong> · Official ZEC: <strong>{count((x) => x.collection === "official")}</strong> · AI
          practice: <strong>{count((x) => x.collection === "ai")}</strong> · drafts hidden from learners: {count((x) => x.review_status === "draft")} · without a
          topic: {count((x) => !x.topic)}
        </p>
        <Link href={`/admin/zec/bank?subject=${subjectId}`} className="mt-2 inline-block underline">
          Open the question bank to set topics, difficulty, source and verified years
        </Link>
      </section>

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Strands, sub-strands and topics ({(topics ?? []).length})</h2>
        <ul className="mt-2 flex flex-col gap-1 text-sm">
          {(topics ?? []).map((t) => (
            <li key={t.id} className={t.is_active ? "" : "text-foreground/50"}>
              {t.strand}
              {t.sub_strand && ` › ${t.sub_strand}`}
              {t.topic && ` › ${t.topic}`}{" "}
              <form action={setTopicActive} className="inline">
                <input type="hidden" name="id" value={t.id} />
                <input type="hidden" name="on" value={t.is_active ? "0" : "1"} />
                <button className="text-xs underline">{t.is_active ? "hide" : "show again"}</button>
              </form>
            </li>
          ))}
          {!(topics ?? []).length && <li className="text-foreground/60">None yet.</li>}
        </ul>
        <ActionForm action={addTopics} submit="Add" className="mt-3 flex flex-col gap-2" buttonClass={`${primaryButtonClasses} self-start`}>
          <input type="hidden" name="subject" value={subjectId} />
          <label className="text-sm">
            One per line: Strand &gt; Sub-strand &gt; Topic
            <textarea name="lines" rows={5} placeholder={"Number > Fractions > Adding fractions\nGeometry > Angles"} className={fieldClasses} />
          </label>
        </ActionForm>
      </section>

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Possible repeated questions to decide ({(matches ?? []).length})</h2>
        <p className="mt-1 text-sm text-foreground/70">
          The computer compares wording; you decide. A past-examination year is shown to learners only for questions whose year you marked as checked. Nothing
          is deleted.
        </p>
        <ActionForm action={scanRepeats} submit="Scan the whole bank now" className="mt-2" buttonClass={secondaryButtonClasses}>
          <span />
        </ActionForm>
        <ul className="mt-3 flex flex-col gap-3 text-sm">
          {((matches ?? []) as unknown as M[]).map((m) => (
            <li key={m.id} className="rounded-lg border border-black/10 p-2 dark:border-white/10">
              <p className="font-semibold">{Math.round(Number(m.score) * 100)}% alike</p>
              <p className="line-clamp-3">
                <span className="text-xs text-foreground/60">[{where(m.q)}]</span> {m.q?.prompt}
              </p>
              <p className="line-clamp-3 text-foreground/75">
                <span className="text-xs text-foreground/60">[{where(m.o)}]</span> {m.o?.prompt}
              </p>
              <form action={decideMatch} className="mt-1 flex flex-wrap gap-1">
                <input type="hidden" name="id" value={m.id} />
                <input type="hidden" name="back" value="/admin/zec/curriculum" />
                {[
                  ["exact", "Exact repeat"],
                  ["similar", "Similar (changed wording or numbers)"],
                  ["concept", "Same concept"],
                  ["not_related", "Not related"],
                ].map(([v, l]) => (
                  <button key={v} name="status" value={v} className="rounded-full border border-black/15 px-3 py-1 text-xs dark:border-white/15">
                    {l}
                  </button>
                ))}
              </form>
            </li>
          ))}
        </ul>
      </section>
    </AdminShell>
  );
}
