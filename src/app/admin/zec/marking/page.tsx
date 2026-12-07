import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/server/auth";
import { db } from "@/server/zec/core";
import { AdminShell } from "@/features/admin/AdminShell";
import { ZecNav, box, when } from "../ZecNav";

export const metadata: Metadata = { title: "ZEC marking" };
export const dynamic = "force-dynamic";

const LABEL: Record<string, string> = { hidden: "Not approved", approved: "Approved, not released", released: "Released" };

export default async function ZecMarkingList() {
  const admin = await requireAdmin();
  const s = db();
  const { data } = await s
    .from("zec_exams")
    .select("id, title, status, closes_at, results_status, zec_classes(name), zec_subjects(name), zec_attempts(status, submitted_at)")
    .in("status", ["published", "closed"])
    .order("closes_at", { ascending: false })
    .limit(100);
  const exams = (data ?? []) as unknown as {
    id: string;
    title: string;
    status: string;
    closes_at: string;
    results_status: string;
    zec_classes: { name: string };
    zec_subjects: { name: string };
    zec_attempts: { status: string; submitted_at: string | null }[];
  }[];
  return (
    <AdminShell email={admin.email}>
      <h1 className="text-2xl font-semibold tracking-tight">✅ Marking & results</h1>
      <ZecNav active="marking" />
      <ul className="mt-6 flex flex-col gap-3">
        {exams.map((e) => {
          const subs = e.zec_attempts.filter((a) => a.status === "submitted");
          const last = subs.length ? Math.max(...subs.map((a) => Date.parse(a.submitted_at!))) : 0;
          const ready = last ? new Date(last + 48 * 3600_000) : null;
          return (
            <li key={e.id} className={box}>
              <Link href={`/admin/zec/marking/${e.id}`} className="font-semibold underline">
                {e.title}
              </Link>
              <p className="text-sm text-foreground/70">
                {e.zec_classes.name} · {e.zec_subjects.name} · {subs.length} submitted · {e.zec_attempts.filter((a) => a.status === "absent").length} absent ·{" "}
                {e.zec_attempts.filter((a) => a.status === "in_progress").length} writing
              </p>
              <p className="text-xs text-foreground/60">
                {e.status === "published" ? `Closes ${when(e.closes_at)}` : "Closed"} · {LABEL[e.results_status]}
                {ready && e.results_status === "hidden" ? ` · can be approved from ${when(ready.toISOString())}` : ""}
              </p>
            </li>
          );
        })}
      </ul>
      {exams.length === 0 && <p className="mt-6 text-sm text-foreground/60">No published examinations yet.</p>}
    </AdminShell>
  );
}
