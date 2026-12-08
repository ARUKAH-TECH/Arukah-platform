import type { Metadata } from "next";
import { requireAdmin } from "@/server/auth";
import { db } from "@/server/zec/core";
import { AdminShell } from "@/features/admin/AdminShell";
import { fieldClasses, primaryButtonClasses, secondaryButtonClasses } from "@/features/admin/ui";
import { saveCategory, saveClassSubjects, saveGrades, saveSubject, setSubjectStatus, toggleCategory } from "@/features/zec/adminActions";
import { sendTestEmail } from "@/features/zec/mailActions";
import { mailReady } from "@/server/mail";
import { deleteSubject, saveScheduleSettings, setMathsScience } from "@/features/zec/teacherAdminActions";
import { RATE_LABELS, zecSettings } from "@/server/zec/schedule";
import { ZecNav, box } from "../ZecNav";

export const metadata: Metadata = { title: "ZEC subjects & grades" };
export const dynamic = "force-dynamic";

export default async function ZecSettings({ searchParams }: PageProps<"/admin/zec/settings">) {
  const admin = await requireAdmin();
  const mail = String((await searchParams).mail ?? "");
  const s = db();
  const [{ data: subjects }, { data: classes }, { data: links }, { data: cats }, { data: grades }, settings] = await Promise.all([
    s.from("zec_subjects").select("id, code, name, status, maths_science, is_core").order("name"),
    s.from("zec_classes").select("id, code, name").eq("is_active", true).order("sort"),
    s.from("zec_class_subjects").select("class_id, subject_id"),
    s.from("zec_categories").select("id, name, is_active").order("sort"),
    s.from("zec_grades").select("grade, min_pct, remark").order("sort"),
    zecSettings(),
  ]);
  const linked = new Set((links ?? []).map((l) => `${l.class_id}:${l.subject_id}`));
  const gradeText = (grades ?? []).map((g) => `${g.grade}, ${Number(g.min_pct)}, ${g.remark}`).join("\n");

  return (
    <AdminShell email={admin.email}>
      <h1 className="text-2xl font-semibold tracking-tight">📝 ZEC subjects, categories & grades</h1>
      <ZecNav active="settings" />

      <section id="email" className={`${box} mt-6`}>
        <h2 className="font-semibold">📧 Emails to teachers</h2>
        <p className="mt-1 text-sm">
          {mailReady()
            ? `On: teachers get every portal message in their Gmail too, sent from ${process.env.GMAIL_USER}.`
            : "Off: add GMAIL_USER and GMAIL_APP_PASSWORD in Vercel, then redeploy."}
        </p>
        {mail === "ok" && <p className="mt-2 rounded-lg bg-green-100 px-3 py-2 text-sm text-green-900">✅ Test email sent. Check the ZEC Gmail inbox.</p>}
        {mail === "fail" && (
          <p className="mt-2 rounded-lg bg-red-100 px-3 py-2 text-sm text-red-800">
            ❌ Gmail refused. Check that GMAIL_APP_PASSWORD is the 16 letters with no spaces and GMAIL_USER is the same Gmail.
          </p>
        )}
        {mail === "missing" && <p className="mt-2 rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-900">The Gmail settings are not in Vercel yet.</p>}
        <form action={sendTestEmail} className="mt-2">
          <button className={secondaryButtonClasses}>Send a test email</button>
        </form>
      </section>

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Subjects</h2>
        <ul className="mt-3 divide-y divide-black/5 dark:divide-white/10">
          {(subjects ?? []).map((sub) => (
            <li key={sub.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span>
                <span className="font-mono font-semibold">{sub.code}</span> · {sub.name} · <em>{sub.status}</em>
                {sub.maths_science && <span className="ml-1 rounded-full bg-blue-100 px-2 text-xs text-blue-950">Maths/Science</span>}
                {sub.is_core && <span className="ml-1 rounded-full bg-green-100 px-2 text-xs text-green-900">GES</span>}
              </span>
              <span className="flex flex-wrap gap-2">
                {!sub.is_core && (
                  <form action={deleteSubject}>
                    <input type="hidden" name="id" value={sub.id} />
                    <button className="rounded-full border border-red-300 px-3 py-1.5 text-sm font-semibold text-red-700">Delete</button>
                  </form>
                )}
                <form action={setMathsScience}>
                  <input type="hidden" name="id" value={sub.id} />
                  <input type="hidden" name="on" value={sub.maths_science ? "0" : "1"} />
                  <button className={secondaryButtonClasses}>{sub.maths_science ? "Not Maths/Science" : "Mark as Maths/Science"}</button>
                </form>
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
        <p className="mt-1 text-xs text-foreground/60">
          Subjects marked GES are built in and cannot be deleted. A subject you added can be deleted; if it is already used by questions or
          examinations it is archived instead, so nothing is lost. Teachers can only be given active subjects. Mark Mathematics and Integrated Science as &quot;Maths/Science&quot;: a teacher assigned to one can then submit
          for both.
        </p>
      </section>

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Examination length and timetable (teacher submissions)</h2>
        <p className="mt-1 text-sm leading-6 text-foreground/75">
          Suggested length = marks × minutes per mark for each question type (drawing questions are not counted). A teacher&apos;s length is kept if it is
          between the suggested length and 1½ times it; otherwise the suggested length is used. Examinations for the same class never overlap.
        </p>
        <form action={saveScheduleSettings} className="mt-3 flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {(Object.keys(RATE_LABELS) as (keyof typeof RATE_LABELS)[]).map((k) => (
              <label key={k} className="text-sm">
                {RATE_LABELS[k]} (minutes per mark)
                <input name={`rate_${k}`} type="number" step="0.1" min={0} max={30} defaultValue={settings.rates[k]} className={fieldClasses} />
              </label>
            ))}
          </div>
          <label className="text-sm">
            Start window: minutes learners have to begin after the start time (each learner still gets the full length)
            <input name="start_window" type="number" min={5} max={720} defaultValue={settings.startWindow} className={`${fieldClasses} max-w-[10rem]`} />
          </label>
          <button className={`${primaryButtonClasses} self-start`}>Save</button>
        </form>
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
