import type { Metadata } from "next";
import { requireAdmin } from "@/server/auth";
import { db } from "@/server/zec/core";
import { AdminShell } from "@/features/admin/AdminShell";
import { fieldClasses, primaryButtonClasses, secondaryButtonClasses } from "@/features/admin/ui";
import { saveCategory, saveClassSubjects, saveGrades, saveSubject, setSubjectStatus, toggleCategory } from "@/features/zec/adminActions";
import { ZecNav, box } from "../ZecNav";

export const metadata: Metadata = { title: "ZEC subjects & grades" };
export const dynamic = "force-dynamic";

export default async function ZecSettings() {
  const admin = await requireAdmin();
  const s = db();
  const [{ data: subjects }, { data: classes }, { data: links }, { data: cats }, { data: grades }] = await Promise.all([
    s.from("zec_subjects").select("id, code, name, status").order("name"),
    s.from("zec_classes").select("id, code, name").eq("is_active", true).order("sort"),
    s.from("zec_class_subjects").select("class_id, subject_id"),
    s.from("zec_categories").select("id, name, is_active").order("sort"),
    s.from("zec_grades").select("grade, min_pct, remark").order("sort"),
  ]);
  const linked = new Set((links ?? []).map((l) => `${l.class_id}:${l.subject_id}`));
  const gradeText = (grades ?? []).map((g) => `${g.grade}, ${Number(g.min_pct)}, ${g.remark}`).join("\n");

  return (
    <AdminShell email={admin.email}>
      <h1 className="text-2xl font-semibold tracking-tight">📝 ZEC subjects, categories & grades</h1>
      <ZecNav active="settings" />

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Subjects</h2>
        <ul className="mt-3 divide-y divide-black/5 dark:divide-white/10">
          {(subjects ?? []).map((sub) => (
            <li key={sub.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span>
                <span className="font-mono font-semibold">{sub.code}</span> · {sub.name} · <em>{sub.status}</em>
              </span>
              <span className="flex gap-2">
                {(["active", "inactive", "archived"] as const)
                  .filter((st) => st !== sub.status)
                  .map((st) => (
                    <form key={st} action={setSubjectStatus}>
                      <input type="hidden" name="id" value={sub.id} />
                      <input type="hidden" name="status" value={st} />
                      <button className={secondaryButtonClasses}>{st === "active" ? "Activate" : st === "inactive" ? "Deactivate" : "Archive"}</button>
                    </form>
                  ))}
              </span>
            </li>
          ))}
        </ul>
        <form action={saveSubject} className="mt-3 grid grid-cols-[6rem_1fr_auto] items-end gap-2">
          <label className="text-sm">
            Code
            <input name="code" placeholder="SCI" required className={fieldClasses} />
          </label>
          <label className="text-sm">
            Name
            <input name="name" placeholder="Science" required className={fieldClasses} />
          </label>
          <button className={primaryButtonClasses}>Save</button>
        </form>
        <p className="mt-2 text-xs text-foreground/60">Archive a subject instead of deleting it, so past examinations keep their records.</p>
      </section>

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Subjects each class takes</h2>
        <form action={saveClassSubjects}>
          <div className="mt-3 overflow-x-auto">
            <table className="text-sm">
              <thead>
                <tr>
                  <th className="p-2 text-left">Subject</th>
                  {(classes ?? []).map((c) => (
                    <th key={c.id} className="p-2">
                      {c.code}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(subjects ?? [])
                  .filter((sub) => sub.status !== "archived")
                  .map((sub) => (
                    <tr key={sub.id}>
                      <td className="p-2">{sub.name}</td>
                      {(classes ?? []).map((c) => (
                        <td key={c.id} className="p-2 text-center">
                          <input type="checkbox" name="pair" value={`${c.id}:${sub.id}`} defaultChecked={linked.has(`${c.id}:${sub.id}`)} className="h-5 w-5" />
                        </td>
                      ))}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          <button className={`${primaryButtonClasses} mt-3`}>Save</button>
        </form>
      </section>

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Examination categories</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {(cats ?? []).map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2">
              <span className={c.is_active ? "" : "text-foreground/50 line-through"}>{c.name}</span>
              <form action={toggleCategory}>
                <input type="hidden" name="id" value={c.id} />
                <button className={secondaryButtonClasses}>{c.is_active ? "Hide" : "Show"}</button>
              </form>
            </li>
          ))}
        </ul>
        <form action={saveCategory} className="mt-3 flex items-end gap-2">
          <label className="flex-1 text-sm">
            New category
            <input name="name" required className={fieldClasses} />
          </label>
          <button className={primaryButtonClasses}>Add</button>
        </form>
      </section>

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Grade boundaries</h2>
        <p className="mt-1 text-sm text-foreground/70">
          One grade per line: <strong>grade, lowest percentage, remark</strong>. Example: <code>1, 80, Highest</code>. Results show no grade until this is filled in.
          Change it whenever the official grading changes.
        </p>
        <form action={saveGrades}>
          <textarea name="grades" rows={10} defaultValue={gradeText} className={`${fieldClasses} font-mono`} />
          <button className={`${primaryButtonClasses} mt-3`}>Save grades</button>
        </form>
      </section>
    </AdminShell>
  );
}
