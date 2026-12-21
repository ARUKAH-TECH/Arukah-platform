import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/server/auth";
import { AdminShell } from "@/features/admin/AdminShell";
import { cedis, db } from "@/server/portal/core";
import { AddStudentForm } from "@/features/portal/AdminForms";

export const metadata: Metadata = { title: "Students Portal" };
export const dynamic = "force-dynamic";

type Row = { id: string; student_no: string; full_name: string; class_level: string; service: string; status: string };

export default async function AdminStudentsPage({ searchParams }: PageProps<"/admin/students">) {
  const admin = await requireAdmin();
  const q = String((await searchParams).q ?? "").trim().toLowerCase();
  const [{ data: rows }, { data: bills }, { data: pays }, { count: toMark }] = await Promise.all([
    db().from("sp_students").select("id, student_no, full_name, class_level, service, status").order("full_name"),
    db().from("sp_bills").select("id, student_id, amount_ghs, status"),
    db().from("sp_payments").select("bill_id, amount_ghs, status").eq("status", "paid"),
    db().from("sp_task_answers").select("id", { count: "exact", head: true }).eq("status", "submitted"),
  ]);
  const paid = new Map<string, number>();
  for (const p of pays ?? []) paid.set(p.bill_id, (paid.get(p.bill_id) ?? 0) + Number(p.amount_ghs));
  const owes = new Map<string, number>();
  for (const b of bills ?? []) if (b.status === "open") owes.set(b.student_id, (owes.get(b.student_id) ?? 0) + Math.max(0, Number(b.amount_ghs) - (paid.get(b.id) ?? 0)));
  const students = ((rows ?? []) as Row[]).filter((r) => !q || r.full_name.toLowerCase().includes(q) || r.student_no.toLowerCase().includes(q));
  const totalOwed = [...owes.values()].reduce((a, b) => a + b, 0);
  const active = (rows ?? []).filter((r) => r.status === "active").length;

  return (
    <AdminShell email={admin.email}>
      <h1 className="text-2xl font-semibold tracking-tight">🎓 Students Portal</h1>
      <p className="mt-1 text-sm text-foreground/60">
        ZIVA Special Classes (home service). Learners and parents sign in at{" "}
        <a href="/students" target="_blank" className="underline">
          zivarukah.com/students
        </a>
        .
      </p>

      <div className="mt-5 grid grid-cols-3 gap-3">
        <div className="rounded-2xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-zinc-900">
          <p className="text-xs text-foreground/60">Learners</p>
          <p className="text-2xl font-bold">{active}</p>
        </div>
        <div className="rounded-2xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-zinc-900">
          <p className="text-xs text-foreground/60">Owing</p>
          <p className="text-xl font-bold">{cedis(totalOwed)}</p>
        </div>
        <Link href="/admin/students/tasks" className="rounded-2xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-zinc-900">
          <p className="text-xs text-foreground/60">To mark</p>
          <p className="text-2xl font-bold">{toMark ?? 0}</p>
        </Link>
      </div>

      <div className="mt-4 flex flex-wrap gap-2 text-sm font-semibold">
        <Link href="/admin/students/tasks" className="rounded-full border border-black/15 px-4 py-2">
          ✏️ Online tasks
        </Link>
        <Link href="/admin/students/notices" className="rounded-full border border-black/15 px-4 py-2">
          🔔 Notices
        </Link>
        <Link href="/admin/students/subjects" className="rounded-full border border-black/15 px-4 py-2">
          📚 Subjects and courses
        </Link>
      </div>

      <details className="mt-6 rounded-2xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-zinc-900" open={(rows ?? []).length === 0}>
        <summary className="cursor-pointer font-semibold">+ Add a learner</summary>
        <div className="mt-4">
          <AddStudentForm />
        </div>
      </details>

      <form className="mt-6">
        <input name="q" defaultValue={q} placeholder="🔍 Search learners" className="w-full rounded-full border border-black/15 bg-white px-4 py-2.5 text-sm dark:border-white/15 dark:bg-zinc-900" />
      </form>

      <ul className="mt-4 flex flex-col gap-2">
        {students.length === 0 && <li className="text-sm text-foreground/60">No learners yet.</li>}
        {students.map((r) => (
          <li key={r.id}>
            <Link href={`/admin/students/${r.id}`} className="flex items-center justify-between gap-3 rounded-2xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-zinc-900">
              <span className="min-w-0">
                <span className="block font-semibold">
                  {r.full_name} {r.status === "stopped" && <span className="text-xs text-red-600">(stopped)</span>}
                </span>
                <span className="block text-xs text-foreground/60">
                  {[r.student_no, r.class_level, r.service === "home" ? "Home" : "Online"].filter(Boolean).join(" · ")}
                </span>
              </span>
              {(owes.get(r.id) ?? 0) > 0 ? (
                <span className="shrink-0 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">Owes {cedis(owes.get(r.id) ?? 0)}</span>
              ) : (
                <span className="shrink-0 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">Paid up</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </AdminShell>
  );
}
