import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/server/auth";
import { db } from "@/server/zec/core";
import { AdminShell } from "@/features/admin/AdminShell";
import { PdfImport } from "@/features/zec/PdfImport";
import { ZecNav, box } from "../../ZecNav";

export const metadata: Metadata = { title: "ZEC import a paper" };
export const dynamic = "force-dynamic";

export default async function ZecImport() {
  const admin = await requireAdmin();
  const s = db();
  const [{ data: classes }, { data: subjects }, { data: papers }] = await Promise.all([
    s.from("zec_classes").select("id, name").eq("is_active", true).order("sort"),
    s.from("zec_subjects").select("id, name").eq("status", "active").order("name"),
    s.from("zec_papers").select("id, title").eq("kind", "questions").order("created_at", { ascending: false }).limit(100),
  ]);
  return (
    <AdminShell email={admin.email}>
      <h1 className="text-2xl font-semibold tracking-tight">📄 Import a PDF</h1>
      <ZecNav active="bank" />
      <section className={`${box} mt-6`}>
        <p className="mb-4 text-sm leading-6 text-foreground/75">
          The PDF is read on this phone or computer. Numbered questions such as 1, 1(a), 1(b)(i) are separated, with their marks where the paper shows them. Scanned pages
          are recognised on the device, which is slower and less exact. <strong>Check every question before saving.</strong> Diagrams: attach a PDF page or upload a
          picture for each question that needs one. The original PDF is kept.
        </p>
        <PdfImport classes={classes ?? []} subjects={subjects ?? []} papers={papers ?? []} />
      </section>
      <p className="mt-4 text-sm">
        <Link href="/admin/zec/bank" className="underline">
          Back to the question bank
        </Link>
      </p>
    </AdminShell>
  );
}
