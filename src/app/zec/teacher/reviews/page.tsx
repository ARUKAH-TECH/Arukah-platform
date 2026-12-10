import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/server/zec/core";
import { allowedSubjects, isReviewer, isSenior, requireTeacher } from "@/server/zec/teacher";
import { band } from "@/features/zec/rubric";
import { ghanaShow } from "@/features/zec/submissionStatus";
import { Card } from "../../Card";

export const metadata: Metadata = { title: "Review submissions" };
export const dynamic = "force-dynamic";

export default async function Reviews() {
  const me = await requireTeacher();
  if (!isReviewer(me)) redirect("/zec/teacher/home");
  const subjects = await allowedSubjects(me.id);
  const ids = subjects.map((x) => x.id);
  const s = db();
  const { data: subs } = ids.length
    ? await s
        .from("zec_submissions")
        .select("id, ref_no, title, status, round, submitted_at, teacher_id, zec_subjects(name), zec_classes(name)")
        .in("subject_id", ids)
        .in("status", ["pending_review", "resubmitted"])
        .neq("teacher_id", me.id)
        .order("submitted_at")
    : { data: [] };
  const list = subs ?? [];
  const { data: mine } = list.length
    ? await s.from("zec_reviews").select("submission_id, round, total, kind").eq("reviewer_id", me.id).in("submission_id", list.map((x) => x.id))
    : { data: [] };
  const done = (id: string, round: number) => (mine ?? []).filter((r) => r.submission_id === id && r.round === round);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Review submissions</h1>
        <p className="text-sm text-foreground/70">
          {isSenior(me) ? "Senior Subject Reviewer" : "Subject Reviewer"} · {subjects.map((x) => x.name).join(", ") || "no subjects yet"}
        </p>
      </div>
      <p className="text-sm leading-6 text-foreground/80">
        Score each paper with the ZEC 100-mark rubric, tick any critical defect and recommend approval, correction or rejection. You recommend; the ZEC
        Director decides. Keep papers and comments confidential.
      </p>
      <Card title={`Waiting for review (${list.length})`}>
        {!list.length && <p className="text-sm text-foreground/70">Nothing to review now.</p>}
        <ul className="flex flex-col gap-2">
          {list.map((x) => {
            const d = done(x.id, x.round);
            return (
              <li key={x.id}>
                <Link href={`/zec/teacher/reviews/${x.id}`} className="block rounded-xl border border-black/10 p-3 dark:border-white/10">
                  <p className="font-semibold">{x.title}</p>
                  <p className="text-sm text-foreground/70">
                    {(x.zec_subjects as unknown as { name: string }).name} · {(x.zec_classes as unknown as { name: string }).name} · {x.ref_no}
                    {x.round > 1 && ` · corrected version (round ${x.round})`} · sent {ghanaShow(x.submitted_at)}
                  </p>
                  <p className="mt-1 text-sm">
                    {d.length ? d.map((r) => `✅ ${r.kind === "senior" ? "Consolidated" : "Reviewed"}: ${r.total}/100 (${band(r.total).label})`).join(" · ") : "⏳ Not reviewed by you yet"}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      </Card>
      <Link href="/zec/teacher/home" className="text-center text-sm underline">
        Back
      </Link>
    </div>
  );
}
