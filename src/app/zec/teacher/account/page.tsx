import type { Metadata } from "next";
import Link from "next/link";
import { requireTeacher } from "@/server/zec/teacher";
import { teacherLogout } from "@/features/zec/teacherActions";
import { TeacherPasswordForm } from "@/features/zec/TeacherForms";
import { Card } from "../../Card";
import { MyComments } from "@/features/zec/MyComments";

export const metadata: Metadata = { title: "My account" };
export const dynamic = "force-dynamic";

export default async function TeacherAccount() {
  const me = await requireTeacher();
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-tight">My account</h1>
      <Card title="My details">
        <dl className="grid grid-cols-[8rem_1fr] gap-2 text-sm">
          <dt className="font-semibold">Teacher ID</dt>
          <dd className="font-mono font-bold">{me.teacher_no ?? "—"}</dd>
          <dt className="font-semibold">Name</dt>
          <dd>{me.full_name}</dd>
          <dt className="font-semibold">School</dt>
          <dd>{me.school}</dd>
          <dt className="font-semibold">Email</dt>
          <dd>{me.email}</dd>
          <dt className="font-semibold">Account</dt>
          <dd>{me.status === "approved" ? "Active" : "Deactivated (you cannot submit)"}</dd>
        </dl>
        <p className="mt-3 text-xs text-foreground/70">To change these details, message the administrator on WhatsApp.</p>
      </Card>
      <MyComments who="teacher" id={me.id} />
      <Card title="Change password">
        <TeacherPasswordForm />
      </Card>
      <form action={teacherLogout}>
        <button className="w-full rounded-full border border-black/20 px-5 py-3 font-semibold dark:border-white/20">Sign out</button>
      </form>
      <Link href="/zec/teacher/home" className="text-center text-sm underline">
        Back to my dashboard
      </Link>
    </div>
  );
}
