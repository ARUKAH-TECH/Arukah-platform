import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/server/zec/core";
import { TeacherApplyForm } from "@/features/zec/TeacherForms";
import { Card } from "../../Card";

export const metadata: Metadata = { title: "Apply as a teacher" };

export const dynamic = "force-dynamic";

export default async function TeacherApply() {
  const { data: subjects } = await db().from("zec_subjects").select("id, name, maths_science").eq("status", "active").order("name");
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-tight">Apply as a teacher contributor</h1>
      <Card>
        <TeacherApplyForm subjects={subjects ?? []} />
      </Card>
      <Link href="/zec/teacher" className="text-center text-sm underline">
        Back to teacher sign in
      </Link>
    </div>
  );
}
