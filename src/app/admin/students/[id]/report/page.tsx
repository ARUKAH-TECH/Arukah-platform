import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/server/auth";
import { AdminShell } from "@/features/admin/AdminShell";
import { db, STUDENT_COLUMNS, type PortalStudent } from "@/server/portal/core";
import { billsFor, materialsFor, REPORT_COLUMNS, subjectNamesFor, type Report, type ReportSubject } from "@/server/portal/data";
import { field } from "@/features/portal/styles";
import { deleteReport, saveReport } from "@/features/portal/adminActions";
import { ReportCard } from "@/features/portal/ReportCard";
import { FitToWidth } from "@/features/portal/FitToWidth";

export const metadata: Metadata = { title: "Terminal report" };
export const dynamic = "force-dynamic";

export default async function AdminReportPage({ params, searchParams }: PageProps<"/admin/students/[id]/report">) {
  const admin = await requireAdmin();
  const { id } = await params;
  const sp = await searchParams;
  const rid = typeof sp.rid === "string" ? sp.rid : "";
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data } = await db().from("sp_students").select(STUDENT_COLUMNS).eq("id", id).maybeSingle();
  if (!data) notFound();
  const st = data as PortalStudent;
  let report: Report | null = null;
  if (/^[0-9a-f-]{36}$/.test(rid)) {
    const { data: r } = await db().from("sp_reports").select(REPORT_COLUMNS).eq("id", rid).eq("student_id", id).maybeSingle();
    report = (r as Report) ?? null;
  }
  const names = await subjectNamesFor(st);
  const subjects: ReportSubject[] = report?.subjects?.length
    ? report.subjects
    : (names.length ? names : ["Mathematics", "English Language", "Science"]).map((subject) => ({ subject, class_score: null, test_score: null, remark: "" }));
  // A few empty rows so more subjects can be added.
  const rows = [...subjects, ...Array.from({ length: 3 }, () => ({ subject: "", class_score: null, test_score: null, remark: "" }))];
  const { balance } = await billsFor(id);
  const materials = (await materialsFor(id)).filter((m) => m.status === "needed");
  const year = new Date().getFullYear();

  return (
    <AdminShell email={admin.email}>
      <Link href={`/admin/students/${id}`} className="text-sm font-semibold underline">
        ← {st.full_name}
      </Link>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">{report ? "Edit terminal report" : "New terminal report"}</h1>
      {sp.saved === "1" && <p className="mt-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">✅ Saved. {report?.released ? "The learner and parent can see it now." : "Tick “Release” when it's ready for them to see."}</p>}

      <form action={saveReport} className="mt-5 flex flex-col gap-4">
        <input type="hidden" name="student_id" value={id} />
        <input type="hidden" name="report_id" value={report?.id ?? ""} />
        <input type="hidden" name="rows" value={rows.length} />
        <div className="grid gap-2 sm:grid-cols-3">
          <label className="text-sm">
            Term
            <select name="term" defaultValue={report?.term ?? "First Term"} className={field}>
              <option>First Term</option>
              <option>Second Term</option>
              <option>Third Term</option>
            </select>
          </label>
          <label className="text-sm">
            Academic year
            <input name="academic_year" defaultValue={report?.academic_year ?? `${year}/${year + 1}`} maxLength={20} className={field} />
          </label>
          <label className="text-sm">
            Date issued
            <input name="issued_on" type="date" defaultValue={report?.issued_on ?? new Date().toISOString().slice(0, 10)} className={field} />
          </label>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="text-left text-xs text-foreground/60">
                <th className="p-1">Subject</th>
                <th className="w-24 p-1">Class work /50</th>
                <th className="w-24 p-1">Test /50</th>
                <th className="p-1">Remark</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td className="p-1">
                    <input name={`subject_${i}`} defaultValue={r.subject} maxLength={80} className={field} placeholder={i >= subjects.length ? "Another subject" : ""} />
                  </td>
                  <td className="p-1">
                    <input name={`class_${i}`} defaultValue={r.class_score ?? ""} inputMode="decimal" className={field} />
                  </td>
                  <td className="p-1">
                    <input name={`test_${i}`} defaultValue={r.test_score ?? ""} inputMode="decimal" className={field} />
                  </td>
                  <td className="p-1">
                    <input name={`remark_${i}`} defaultValue={r.remark} maxLength={80} className={field} placeholder="e.g. Very good" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="grid gap-2 sm:grid-cols-3">
          <label className="text-sm">
            Lessons attended
            <input name="lessons_attended" defaultValue={report?.lessons_attended ?? ""} inputMode="numeric" className={field} />
          </label>
          <label className="text-sm">
            out of (lessons held)
            <input name="lessons_total" defaultValue={report?.lessons_total ?? ""} inputMode="numeric" className={field} />
          </label>
          <label className="text-sm">
            Next term begins
            <input name="next_term_begins" type="date" defaultValue={report?.next_term_begins ?? ""} className={field} />
          </label>
          <label className="text-sm">
            Conduct
            <input name="conduct" defaultValue={report?.conduct ?? ""} maxLength={60} className={field} placeholder="Respectful" />
          </label>
          <label className="text-sm">
            Attitude to work
            <input name="attitude" defaultValue={report?.attitude ?? ""} maxLength={60} className={field} placeholder="Hardworking" />
          </label>
          <label className="text-sm">
            Interest
            <input name="interest" defaultValue={report?.interest ?? ""} maxLength={80} className={field} placeholder="Mathematics, Arts" />
          </label>
        </div>
        <label className="text-sm">
          Class teacher&apos;s remarks
          <textarea name="teacher_remark" defaultValue={report?.teacher_remark ?? ""} rows={3} maxLength={600} className={field} />
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" name="released" defaultChecked={report?.released ?? false} className="h-5 w-5" />
          Release: the learner and parent can see this report
        </label>
        <div>
          <button className="rounded-full bg-[#0d2a5c] px-6 py-3 text-sm font-bold text-white">Save report</button>
        </div>
      </form>

      {report && (
        <>
          <h2 className="mt-8 text-lg font-semibold">Preview</h2>
          <p className="text-sm text-foreground/60">This is how the learner and parent see it (they can print or save it as a PDF).</p>
          <div className="mt-3">
            <FitToWidth width={794}>
              <ReportCard report={report} student={st} balance={balance} materials={materials} />
            </FitToWidth>
          </div>
          <form action={deleteReport} className="mt-4">
            <input type="hidden" name="id" value={report.id} />
            <input type="hidden" name="student_id" value={id} />
            <button className="text-sm text-red-700 underline">Delete this report</button>
          </form>
        </>
      )}
    </AdminShell>
  );
}
