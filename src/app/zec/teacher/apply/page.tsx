import type { Metadata } from "next";
import Link from "next/link";
import { TeacherApplyForm } from "@/features/zec/TeacherForms";
import { Card } from "../../Card";

export const metadata: Metadata = { title: "Apply as a teacher" };

export default function TeacherApply() {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-tight">Apply as a teacher contributor</h1>
      <Card>
        <TeacherApplyForm />
      </Card>
      <Link href="/zec/teacher" className="text-center text-sm underline">
        Back to teacher sign in
      </Link>
    </div>
  );
}
