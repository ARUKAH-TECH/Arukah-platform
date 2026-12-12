import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentLearner } from "@/server/zec/core";
import { currentTeacher } from "@/server/zec/teacher";
import { LoginForm } from "@/features/zec/forms";
import { Card } from "../Card";

export const metadata: Metadata = {
  title: { absolute: "Sign in · ZIVA EXAMINATION CONSULT" },
  description: "Learners and teachers sign in to ZIVA EXAMINATION CONSULT (ZEC).",
  alternates: { canonical: "/zec/login" },
};
export const dynamic = "force-dynamic";

// Owner, 12 Dec 2026: a link for learners who already have an account. Sign in only, no registration.
export default async function LearnerLogin() {
  if (await currentLearner()) redirect("/zec/home");
  if (await currentTeacher()) redirect("/zec/teacher/home");
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-5">
      <div className="text-center">
        <h1 className="text-2xl font-bold tracking-tight">Sign in</h1>
        <p className="mt-1 text-sm text-foreground/70">Learners: your ZEC ID (e.g. ZEC/26/PS/0001). Teachers: your Gmail address or teacher ID. Then your password.</p>
      </div>
      <Card>
        <LoginForm />
      </Card>
      <p className="text-center text-xs text-foreground/60">Each learner has only one ZEC account. If you cannot sign in, ask ZIVA to reset your password; do not register again.</p>
    </div>
  );
}
