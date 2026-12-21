import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/server/auth";
import { AdminShell } from "@/features/admin/AdminShell";
import { CATEGORIES, db } from "@/server/portal/core";
import type { Course } from "@/server/portal/data";
import { field } from "@/features/portal/styles";
import { addCourse, setCourseActive } from "@/features/portal/adminActions";

export const metadata: Metadata = { title: "Subjects and courses" };
export const dynamic = "force-dynamic";

export default async function AdminSubjectsPage() {
  const admin = await requireAdmin();
  const { data } = await db().from("sp_courses").select("id, category, code, title, active, sort").order("category").order("sort").order("code").order("title");
  const courses = (data ?? []) as Course[];

  return (
    <AdminShell email={admin.email}>
      <Link href="/admin/students" className="text-sm font-semibold underline">
        ← Students Portal
      </Link>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">📚 Subjects and courses</h1>
      <p className="mt-1 text-sm text-foreground/60">The list you tick from when registering a learner. University courses can have a code, e.g. EBS331D.</p>

      <form action={addCourse} className="mt-5 grid gap-2 rounded-2xl border border-black/10 bg-white p-4 sm:grid-cols-4 dark:border-white/10 dark:bg-zinc-900">
        <label className="text-sm">
          For
          <select name="category" className={field} defaultValue="university">
            {Object.entries(CATEGORIES).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Code (optional)
          <input name="code" maxLength={20} className={field} placeholder="EBS331D" />
        </label>
        <label className="text-sm sm:col-span-2">
          Title *
          <input name="title" required maxLength={160} className={field} placeholder="English in Multilingual Context" />
        </label>
        <div className="sm:col-span-4">
          <button className="rounded-full bg-[#0b4f9c] px-5 py-2.5 text-sm font-bold text-white">Add to the list</button>
        </div>
      </form>

      {(Object.keys(CATEGORIES) as (keyof typeof CATEGORIES)[]).map((k) => {
        const list = courses.filter((c) => c.category === k);
        return (
          <section key={k} className="mt-6">
            <h2 className="text-lg font-semibold">
              {CATEGORIES[k].label} · {list.filter((c) => c.active).length} {CATEGORIES[k].items.toLowerCase()}
            </h2>
            <ul className="mt-2 flex flex-col divide-y divide-black/10 rounded-2xl border border-black/10 bg-white text-sm dark:divide-white/10 dark:border-white/10 dark:bg-zinc-900">
              {list.length === 0 && <li className="p-3 text-foreground/60">None yet.</li>}
              {list.map((c) => (
                <li key={c.id} className={`flex items-center justify-between gap-3 p-3 ${c.active ? "" : "opacity-50"}`}>
                  <span>
                    {c.code && <b className="mr-2">{c.code}</b>}
                    {c.title}
                  </span>
                  <form action={setCourseActive}>
                    <input type="hidden" name="id" value={c.id} />
                    <input type="hidden" name="active" value={c.active ? "false" : "true"} />
                    <button className="text-xs underline">{c.active ? "Hide" : "Show again"}</button>
                  </form>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </AdminShell>
  );
}
