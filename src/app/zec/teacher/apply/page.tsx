import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/server/zec/core";
import { TeacherApplyForm } from "@/features/zec/TeacherForms";
import { Card } from "../../Card";

export const metadata: Metadata = {
  title: "Apply as a teacher",
  description: "Apply to become a ZEC Subject Teacher or Reviewer. Free to join: no fees, no subscription.",
  alternates: { canonical: "/zec/teacher/apply" },
  robots: { index: true, follow: true },
};

export const dynamic = "force-dynamic";

export default async function TeacherApply() {
  const [{ data: subjects }, { data: classes }] = await Promise.all([
    db().from("zec_subjects").select("id, name, maths_science").eq("status", "active").order("name"),
    db().from("zec_classes").select("id, name").eq("is_active", true).order("sort"),
  ]);
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-tight">Apply as a teacher contributor</h1>
      <p className="text-sm leading-6 text-foreground/80">
        Teachers pay nothing to take part in ZEC. Read the teachers&apos; policy, fill in the form and sign by typing your full name. The ZEC Director reviews
        every application and emails you the decision.
      </p>
      <Card>
        <TeacherApplyForm subjects={subjects ?? []} classes={classes ?? []} />
      </Card>
      <Link href="/zec/teacher" className="text-center text-sm underline">
        Back to teacher sign in
      </Link>
    </div>
  );
}
