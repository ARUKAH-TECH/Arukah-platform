import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/server/auth";
import { AdminShell } from "@/features/admin/AdminShell";
import { db, niceDate } from "@/server/portal/core";
import { field } from "@/features/portal/styles";
import { addNotice, deleteNotice } from "@/features/portal/adminActions";

export const metadata: Metadata = { title: "Portal notices" };
export const dynamic = "force-dynamic";

export default async function AdminNoticesPage() {
  const admin = await requireAdmin();
  const [{ data: notices }, { data: students }] = await Promise.all([
    db().from("sp_notices").select("id, title, body, target, class_level, student_id, created_at").order("created_at", { ascending: false }).limit(100),
    db().from("sp_students").select("id, full_name, class_level").eq("status", "active").order("full_name"),
  ]);
  const classes = [...new Set((students ?? []).map((s) => s.class_level).filter(Boolean))].sort();
  const nameOf = new Map((students ?? []).map((s) => [s.id, s.full_name]));

  return (
    <AdminShell email={admin.email}>
      <Link href="/admin/students" className="text-sm font-semibold underline">
        ← Students Portal
      </Link>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">🔔 Notices</h1>
      <form action={addNotice} className="mt-5 grid gap-2 rounded-2xl border border-black/10 bg-white p-4 sm:grid-cols-2 dark:border-white/10 dark:bg-zinc-900">
        <input name="title" required maxLength={120} placeholder="Title, e.g. Christmas break" className={`${field} sm:col-span-2`} />
        <textarea name="body" rows={3} maxLength={2000} placeholder="Message" className={`${field} sm:col-span-2`} />
        <label className="text-sm">
          Send to
          <select name="target" className={field} defaultValue="all">
            <option value="all">All learners and parents</option>
            <option value="class">One class (choose below)</option>
          </select>
        </label>
        <label className="text-sm">
          Class (only for “One class”)
          <select name="class_level" className={field}>
            {classes.length === 0 && <option value="">No classes yet</option>}
            {classes.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <p className="text-xs text-foreground/60 sm:col-span-2">To send to one learner, open the learner&apos;s page.</p>
        <div>
          <button className="rounded-full bg-[#0d2a5c] px-5 py-2.5 text-sm font-bold text-white">Post notice</button>
        </div>
      </form>
      <ul className="mt-5 flex flex-col gap-2">
        {(notices ?? []).map((n) => (
          <li key={n.id} className="rounded-2xl border border-black/10 bg-white p-4 text-sm dark:border-white/10 dark:bg-zinc-900">
            <div className="flex justify-between gap-2">
              <b>{n.title}</b>
              <span className="text-xs text-foreground/60">{niceDate(n.created_at)}</span>
            </div>
            {n.body && <p className="mt-1 whitespace-pre-line">{n.body}</p>}
            <div className="mt-2 flex items-center justify-between text-xs text-foreground/60">
              <span>To: {n.target === "all" ? "everyone" : n.target === "class" ? `class ${n.class_level}` : nameOf.get(n.student_id ?? "") ?? "one learner"}</span>
              <form action={deleteNotice}>
                <input type="hidden" name="id" value={n.id} />
                <button className="text-red-700 underline">Delete</button>
              </form>
            </div>
          </li>
        ))}
      </ul>
    </AdminShell>
  );
}
