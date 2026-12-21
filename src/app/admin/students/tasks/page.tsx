import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/server/auth";
import { AdminShell } from "@/features/admin/AdminShell";
import { db, niceDate } from "@/server/portal/core";
import { CreateTaskForm } from "@/features/portal/AdminForms";

export const metadata: Metadata = { title: "Online tasks" };
export const dynamic = "force-dynamic";

export default async function AdminTasksPage() {
  const admin = await requireAdmin();
  const [{ data: tasks }, { data: students }, { data: answers }] = await Promise.all([
    db().from("sp_tasks").select("id, title, subject, target, class_level, due_on, published, questions, created_at").order("created_at", { ascending: false }).limit(100),
    db().from("sp_students").select("id, full_name, class_level").eq("status", "active").order("full_name"),
    db().from("sp_task_answers").select("task_id, status"),
  ]);
  const classes = [...new Set((students ?? []).map((s) => s.class_level).filter(Boolean))].sort();
  const count = new Map<string, { all: number; waiting: number }>();
  for (const a of answers ?? []) {
    const c = count.get(a.task_id) ?? { all: 0, waiting: 0 };
    c.all += 1;
    if (a.status === "submitted") c.waiting += 1;
    count.set(a.task_id, c);
  }

  return (
    <AdminShell email={admin.email}>
      <Link href="/admin/students" className="text-sm font-semibold underline">
        ← Students Portal
      </Link>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">✏️ Online tasks</h1>
      <details className="mt-5 rounded-2xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-zinc-900" open={(tasks ?? []).length === 0}>
        <summary className="cursor-pointer font-semibold">+ Post a new task</summary>
        <div className="mt-4">
          <CreateTaskForm students={(students ?? []).map((s) => ({ id: s.id, full_name: s.full_name }))} classes={classes.length ? classes : [""]} />
        </div>
      </details>
      <ul className="mt-5 flex flex-col gap-2">
        {(tasks ?? []).map((t) => {
          const c = count.get(t.id) ?? { all: 0, waiting: 0 };
          return (
            <li key={t.id}>
              <Link href={`/admin/students/tasks/${t.id}`} className="flex items-center justify-between gap-3 rounded-2xl border border-black/10 bg-white p-4 text-sm dark:border-white/10 dark:bg-zinc-900">
                <span>
                  <b>{t.title}</b> {!t.published && <span className="text-xs text-amber-700">(hidden)</span>}
                  <span className="block text-xs text-foreground/60">
                    {[t.subject, `${(t.questions as unknown[]).length} questions`, t.target === "all" ? "All" : t.target === "class" ? `Class ${t.class_level}` : "One learner", t.due_on ? `due ${niceDate(t.due_on)}` : ""]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <span className="shrink-0 text-right text-xs">
                  {c.all} handed in
                  {c.waiting > 0 && <span className="block font-bold text-amber-700">{c.waiting} to mark</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </AdminShell>
  );
}
