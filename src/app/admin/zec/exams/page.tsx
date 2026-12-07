import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/server/auth";
import { db } from "@/server/zec/core";
import { AdminShell } from "@/features/admin/AdminShell";
import { ExamForm } from "@/features/zec/ExamForms";
import { ZecNav, box, when } from "../ZecNav";

export const metadata: Metadata = { title: "ZEC examinations" };
export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = {
  draft: "bg-black/10",
  published: "bg-blue-100 text-blue-900",
  closed: "bg-green-100 text-green-900",
  cancelled: "bg-red-100 text-red-800",
};

export default async function ZecExams() {
  const admin = await requireAdmin();
  const s = db();
  const [{ data: classes }, { data: subjects }, { data: categories }, { data }] = await Promise.all([
    s.from("zec_classes").select("id, name").eq("is_active", true).order("sort"),
    s.from("zec_subjects").select("id, name").eq("status", "active").order("name"),
    s.from("zec_categories").select("id, name").eq("is_active", true).order("sort"),
    s
      .from("zec_exams")
      .select("id, title, status, opens_at, closes_at, duration_min, results_status, zec_classes(name), zec_subjects(name), zec_categories(name)")
      .order("opens_at", { ascending: false })
      .limit(200),
  ]);
  const exams = (data ?? []) as unknown as {
    id: string;
    title: string;
    status: string;
    opens_at: string;
    closes_at: string;
    duration_min: number;
    results_status: string;
    zec_classes: { name: string };
    zec_subjects: { name: string };
    zec_categories: { name: string };
  }[];
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  return (
    <AdminShell email={admin.email}>
      <h1 className="text-2xl font-semibold tracking-tight">📝 ZEC examinations</h1>
      <ZecNav active="exams" />
      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">New examination</h2>
        <div className="mt-3">
          <ExamForm
            v={{ title: "", class_id: classes?.[0]?.id ?? "", subject_id: subjects?.[0]?.id ?? "", category_id: categories?.[0]?.id ?? "", instructions: "", opens: `${tomorrow}T17:00`, closes: `${tomorrow}T20:00`, duration_min: 60 }}
            classes={classes ?? []}
            subjects={subjects ?? []}
            categories={categories ?? []}
          />
        </div>
      </section>
      <ul className="mt-6 flex flex-col gap-3">
        {exams.map((e) => (
          <li key={e.id} className={box}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Link href={`/admin/zec/exams/${e.id}`} className="font-semibold underline">
                {e.title}
              </Link>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS[e.status]}`}>
                {e.status}
                {e.results_status === "released" ? " · results released" : ""}
              </span>
            </div>
            <p className="mt-1 text-sm text-foreground/70">
              {e.zec_classes.name} · {e.zec_subjects.name} · {e.zec_categories.name} · {e.duration_min} min
            </p>
            <p className="text-xs text-foreground/60">
              Opens {when(e.opens_at)} · closes {when(e.closes_at)}
            </p>
          </li>
        ))}
      </ul>
    </AdminShell>
  );
}
