import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/server/auth";
import { db } from "@/server/zec/core";
import { AdminShell } from "@/features/admin/AdminShell";
import { subStatus } from "@/features/zec/submissionStatus";
import { ZecNav, box, when } from "../ZecNav";
import { aiQueue, aiTurn } from "@/server/zec/aiCheck";
import { saveAiPerDay } from "@/features/zec/aiActions";
import { fieldClasses, secondaryButtonClasses } from "@/features/admin/ui";

export const metadata: Metadata = { title: "ZEC teacher submissions" };
export const dynamic = "force-dynamic";

type Row = {
  id: string;
  ref_no: string;
  title: string;
  status: string;
  submitted_at: string | null;
  updated_at: string;
  zec_teachers: { full_name: string; school: string } | null;
  zec_subjects: { name: string };
  zec_classes: { name: string };
  zec_exams: { status: string } | null;
  ai_checked_at: string | null;
};

export default async function ZecSubmissions() {
  const admin = await requireAdmin();
  const queue = await aiQueue();
  const { data } = await db()
    .from("zec_submissions")
    .select("id, ref_no, title, status, ai_checked_at, submitted_at, updated_at, zec_teachers(full_name, school), zec_subjects(name), zec_classes(name), zec_exams!zec_submissions_exam_id_fkey(status)")
    .neq("status", "draft")
    .order("updated_at", { ascending: false })
    .limit(300);
  const rows = (data ?? []) as unknown as Row[];
  const waiting = rows.filter((r) => ["pending_review", "resubmitted"].includes(r.status));
  const rest = rows.filter((r) => !waiting.includes(r));
  const list = (items: Row[]) => (
    <ul className="mt-3 flex flex-col divide-y divide-black/10 dark:divide-white/10">
      {items.map((r) => {
        const st = subStatus(r.status, r.zec_exams?.status);
        return (
          <li key={r.id} className="py-3">
            <Link href={`/admin/zec/submissions/${r.id}`} className="font-semibold underline">
              {r.title}
            </Link>
            <p className="text-sm text-foreground/75">
              {r.zec_subjects.name} · {r.zec_classes.name} · {r.zec_teachers?.full_name ?? "(teacher removed)"}, {r.zec_teachers?.school ?? ""} · {r.ref_no}
            </p>
            <p className="text-xs">
              <span className={`rounded-full px-2 py-0.5 font-semibold ${st.tone}`}>{st.label}</span> · updated {when(r.updated_at)}
              {["pending_review", "resubmitted"].includes(r.status) && (
                <span className="ml-1 rounded-full bg-violet-100 px-2 py-0.5 font-semibold text-violet-900">
                  {r.ai_checked_at
                    ? "🤖 ChatGPT checked"
                    : aiTurn(queue, r.id).now
                      ? "🤖 Check with ChatGPT today"
                      : `🤖 ChatGPT queue #${aiTurn(queue, r.id).place}${queue.left === 0 ? " · tomorrow" : ""}`}
                </span>
              )}
            </p>
          </li>
        );
      })}
    </ul>
  );
  return (
    <AdminShell email={admin.email}>
      <h1 className="text-2xl font-semibold tracking-tight">📥 Teacher examination submissions</h1>
      <ZecNav active="submissions" />
      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">🤖 ChatGPT checks</h2>
        <p className="mt-1 text-sm">
          Today: <strong>{queue.usedToday}</strong> of {queue.perDay} used · {queue.order.length} paper(s) waiting, oldest first.
        </p>
        <form action={saveAiPerDay} className="mt-2 flex items-end gap-2">
          <label className="text-sm">
            Checks per day (your ChatGPT limit)
            <input name="per_day" type="number" min={1} max={50} defaultValue={queue.perDay} className={`${fieldClasses} w-24`} />
          </label>
          <button className={secondaryButtonClasses}>Save</button>
        </form>
      </section>
      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Waiting for your review ({waiting.length})</h2>
        {waiting.length ? list(waiting) : <p className="mt-2 text-sm text-foreground/70">Nothing waiting.</p>}
      </section>
      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">All other submissions ({rest.length})</h2>
        {rest.length ? list(rest) : <p className="mt-2 text-sm text-foreground/70">None yet.</p>}
      </section>
    </AdminShell>
  );
}
