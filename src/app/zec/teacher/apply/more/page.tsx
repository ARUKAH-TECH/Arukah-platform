import type { Metadata } from "next";
import Link from "next/link";
import { AnswerInfoForm } from "@/features/zec/TeacherForms";
import { Card } from "../../../Card";

export const metadata: Metadata = { title: "Answer the Director's request" };

export default async function MoreInformation({ searchParams }: PageProps<"/zec/teacher/apply/more">) {
  const asked = (await searchParams).asked === "1";
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-tight">More information requested</h1>
      <p className="text-sm leading-6 text-foreground/80">
        {asked ? "The ZEC Director has asked for more information before deciding on your application. " : ""}
        The Director&apos;s question was sent to your Gmail. Sign in below and write your answer. Your application then goes back into the review queue.
      </p>
      <Card>
        <AnswerInfoForm />
      </Card>
      <Link href="/zec/teacher" className="text-center text-sm underline">
        Back to teacher sign in
      </Link>
    </div>
  );
}
