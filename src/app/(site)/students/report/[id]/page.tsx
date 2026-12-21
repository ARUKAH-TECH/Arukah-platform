import { notFound, redirect } from "next/navigation";
import { currentPerson, db, viewableStudent } from "@/server/portal/core";
import { billsFor, materialsFor, REPORT_COLUMNS, type Report } from "@/server/portal/data";
import { ReportCard } from "@/features/portal/ReportCard";
import { FitToWidth, PrintButton } from "@/features/portal/FitToWidth";
import { TopBar } from "@/features/portal/TopBar";

export const dynamic = "force-dynamic";
export const metadata = { title: "Terminal report" };

const PRINT_CSS = `@media print {
  @page { size: A4; margin: 0; }
  body * { visibility: hidden !important; }
  #report-card, #report-card * { visibility: visible !important; }
  #report-card { position: absolute; left: 0; top: 0; }
}`;

export default async function ReportPage({ params }: PageProps<"/students/report/[id]">) {
  const { id } = await params;
  if (!(await currentPerson())) redirect("/students");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data } = await db().from("sp_reports").select(REPORT_COLUMNS).eq("id", id).eq("released", true).maybeSingle();
  if (!data) notFound();
  const report = data as Report;
  const view = await viewableStudent(report.student_id);
  if (!view) notFound();
  const { balance } = await billsFor(view.student.id);
  const materials = (await materialsFor(view.student.id)).filter((m) => m.status === "needed");
  const back = view.person.kind === "parent" ? `/students/child/${view.student.id}?view=reports` : "/students/home?view=reports";

  return (
    <section className="px-3 py-6">
      <style>{PRINT_CSS}</style>
      <div className="mx-auto flex max-w-[794px] flex-col gap-4">
        <TopBar name="" back={{ href: back, label: "Back" }} />
        <div className="flex justify-end">
          <PrintButton />
        </div>
        <FitToWidth width={794}>
          <ReportCard report={report} student={view.student} balance={balance} materials={materials} />
        </FitToWidth>
      </div>
    </section>
  );
}
