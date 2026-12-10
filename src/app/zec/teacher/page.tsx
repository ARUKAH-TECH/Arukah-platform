import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentTeacher } from "@/server/zec/teacher";
import { TeacherLoginForm } from "@/features/zec/TeacherForms";
import { Card } from "../Card";

export const metadata: Metadata = {
  title: "Teacher contributors",
  description: "Teachers in Ghana: contribute examination papers to ZIVA EXAMINATION CONSULT (ZEC). Taking part is free.",
  alternates: { canonical: "/zec/teacher" },
  robots: { index: true, follow: true },
};
export const dynamic = "force-dynamic";

export default async function TeacherLanding({ searchParams }: PageProps<"/zec/teacher">) {
  if (await currentTeacher()) redirect("/zec/teacher/home");
  const sp = await searchParams;
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Teacher contributors</h1>
        <p className="mt-2 leading-7 text-foreground/75">
          Approved teachers submit examination papers and marking schemes for ZEC. Every paper is checked by the administrator before learners see it.
        </p>
      </div>
      {sp.signin && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">Please sign in to continue.</p>}
      <Card title="Sign in">
        <TeacherLoginForm />
      </Card>
      <Card title="New teacher?">
        <p className="mb-3 text-sm leading-6">
          Apply to become a teacher contributor. Only teachers approved by the administrator can submit examinations.
        </p>
        <Link href="/zec/teacher/apply" className="inline-flex w-full items-center justify-center rounded-full border border-[#0b3d91] px-5 py-3 font-semibold text-[#0b3d91] dark:text-white">
          Apply as a teacher
        </Link>
      </Card>
      <Link href="/zec" className="text-center text-sm underline">
        Learner sign in
      </Link>
    </div>
  );
}
