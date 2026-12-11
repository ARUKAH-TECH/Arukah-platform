import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/server/zec/core";
import { bankTeacher, knownSchools } from "@/server/zec/teacherBank";
import { zecName } from "@/server/zec/paperPdf";
import { ghanaShow } from "@/features/zec/submissionStatus";
import { Card } from "../../Card";

export const metadata: Metadata = { title: "Question bank" };
export const dynamic = "force-dynamic";

const TABS = [
  ["past", "📜 BECE & past questions"],
  ["mocks", "📝 Past ZEC mocks"],
  ["approved", "✅ Approved ZEC questions"],
  ["unwritten", "🔒 Not yet written"],
] as const;

export default async function TeacherBank({ searchParams }: PageProps<"/zec/teacher/bank">) {
  const ctx = await bankTeacher();
  if (!ctx) redirect("/zec/teacher/home");
  const { subjects } = ctx;
  const sp = await searchParams;
  const tab = (TABS.map((t) => t[0]) as readonly string[]).includes(String(sp.tab)) ? String(sp.tab) : "past";
  const ids = subjects.map((x) => x.id);
  const name = new Map(subjects.map((x) => [x.id, x.name]));
  const s = db();
  const none = "00000000-0000-0000-0000-000000000000";
  const [{ data: past }, { data: official }, { data: exams }, schools] = await Promise.all([
    s.from("zec_practice_questions").select("subject_id, exam_year, year_verified, source").in("subject_id", ids.length ? ids : [none]).eq("collection", "past").limit(5000),
    s.from("zec_practice_questions").select("subject_id").in("subject_id", ids.length ? ids : [none]).eq("collection", "official").limit(5000),
    s
      .from("zec_exams")
      .select("id, title, status, subject_id, opens_at, duration_min, zec_classes(name), zec_categories(name)")
      .in("subject_id", ids.length ? ids : [none])
      .in("status", ["draft", "published", "closed"])
      .eq("is_trial", false)
      .order("opens_at", { ascending: false })
      .limit(300),
    knownSchools(),
  ]);
  type Ex = { id: string; title: string; status: string; subject_id: string; opens_at: string; duration_min: number; zec_classes: { name: string } | null; zec_categories: { name: string } | null };
  const allExams = (exams ?? []) as unknown as Ex[];
  const written = allExams.filter((e) => e.status === "closed");
  const unwritten = allExams.filter((e) => e.status !== "closed").reverse();
  // Past questions grouped by subject and year.
  const groups = new Map<string, { subjectId: string; year: number | null; verified: boolean; n: number }>();
  for (const q of past ?? []) {
    const k = `${q.subject_id}|${q.exam_year ?? ""}`;
    const g = groups.get(k) ?? { subjectId: q.subject_id, year: q.exam_year, verified: Boolean(q.year_verified), n: 0 };
    g.n++;
    g.verified = g.verified && Boolean(q.year_verified);
    groups.set(k, g);
  }
  const officialBy = new Map<string, number>();
  for (const q of official ?? []) officialBy.set(q.subject_id, (officialBy.get(q.subject_id) ?? 0) + 1);

  const ExamList = ({ list, locked }: { list: Ex[]; locked: boolean }) => (
    <ul className="flex flex-col gap-2">
      {!list.length && <li className="text-sm text-foreground/70">None yet.</li>}
      {list.map((e) => (
        <li key={e.id}>
          <Link href={`/zec/teacher/bank/exam/${e.id}`} className="block rounded-xl border border-black/10 p-3 text-sm dark:border-white/10">
            <span className="font-semibold">{zecName(e.title, schools)}</span>
            <span className="block text-xs text-foreground/60">
              {name.get(e.subject_id)} · {e.zec_classes?.name} · {e.zec_categories?.name} · {e.duration_min} min · {e.status === "draft" ? "being prepared" : ghanaShow(e.opens_at)}
            </span>
            <span className="text-xs">{locked ? "🔒 Read on screen only, no answers, no download until learners have written it" : "📄 Questions, marking scheme and PDF download"}</span>
          </Link>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">📚 Question bank</h1>
        <p className="text-sm text-foreground/70">Your subject{subjects.length > 1 ? "s" : ""}: {subjects.map((x) => x.name).join(", ") || "none yet"}</p>
      </div>
      <p className="text-sm leading-6 text-foreground/80">
        Study every question in your subject to set better papers and avoid repeats. All papers carry the ZEC watermark and are shown as ZEC papers. Keep
        everything confidential: never share ZEC papers with learners.
      </p>
      <nav className="grid grid-cols-2 gap-2 text-sm">
        {TABS.map(([id, label]) => (
          <Link key={id} href={`/zec/teacher/bank?tab=${id}`} className={`rounded-xl p-3 text-center font-semibold ${tab === id ? "bg-[#0b3d91] text-white" : "border border-black/15 dark:border-white/15"}`}>
            {label}
          </Link>
        ))}
      </nav>

      {tab === "past" && (
        <Card title="BECE and other past examination questions">
          {!groups.size && <p className="text-sm text-foreground/70">No past questions in your subject yet.</p>}
          <ul className="flex flex-col gap-2 text-sm">
            {[...groups.values()]
              .sort((a, b) => (b.year ?? 0) - (a.year ?? 0))
              .map((g) => (
                <li key={`${g.subjectId}${g.year}`}>
                  <Link href={`/zec/teacher/bank/set?subject=${g.subjectId}&collection=past${g.year ? `&year=${g.year}` : ""}`} className="block rounded-xl border border-black/10 p-3 dark:border-white/10">
                    <strong>{name.get(g.subjectId)}</strong> · {g.year ? `${g.year}${g.verified ? "" : " (year not yet checked)"}` : "year unknown"} · {g.n} question(s)
                  </Link>
                </li>
              ))}
          </ul>
        </Card>
      )}
      {tab === "mocks" && (
        <Card title="ZEC papers learners have already written">
          <ExamList list={written} locked={false} />
        </Card>
      )}
      {tab === "approved" && (
        <Card title="Approved questions from ZEC teachers">
          <ul className="flex flex-col gap-2 text-sm">
            {subjects.map((x) => (
              <li key={x.id}>
                <Link href={`/zec/teacher/bank/set?subject=${x.id}&collection=official`} className="block rounded-xl border border-black/10 p-3 dark:border-white/10">
                  <strong>{x.name}</strong> · {officialBy.get(x.id) ?? 0} approved question(s)
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-foreground/60">Questions in a paper that has not been written yet are listed under &quot;Not yet written&quot;.</p>
        </Card>
      )}
      {tab === "unwritten" && (
        <Card title="Papers not yet written by learners">
          <ExamList list={unwritten} locked />
        </Card>
      )}
      <Link href="/zec/teacher/home" className="text-center text-sm underline">
        Back
      </Link>
    </div>
  );
}
