import type { Metadata } from "next";
import Link from "next/link";
import { TeacherPolicyText } from "@/features/zec/TeacherForms";
import { TEACHER_POLICY_TITLE } from "@/features/zec/teacherPolicy";
import { Card } from "../../Card";

export const metadata: Metadata = { title: TEACHER_POLICY_TITLE, alternates: { canonical: "/zec/teacher/policy" }, robots: { index: true, follow: true } };

export default function TeacherPolicy() {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-tight">Teachers&apos; policy</h1>
      <Card>
        <TeacherPolicyText />
      </Card>
      <Link href="/zec/teacher/apply" className="text-center text-sm underline">
        Apply as a teacher
      </Link>
    </div>
  );
}
