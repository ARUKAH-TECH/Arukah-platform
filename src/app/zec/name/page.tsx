import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentLearner } from "@/server/zec/core";
import { MyNameForm } from "@/features/zec/forms";
import { Card } from "../Card";

export const metadata: Metadata = { title: "Add your name" };
export const dynamic = "force-dynamic";

// Owner, 12 Dec 2026: a learner cannot use the portal until their full name is given.
// The name is private (learner and ZEC Director); results show only the ZEC ID.
export default async function AddName() {
  const me = await currentLearner();
  if (!me) redirect("/zec?signin=1");
  if (me.full_name?.trim()) redirect("/zec/home");
  return (
    <div className="mx-auto flex max-w-md flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-tight">Add your full name</h1>
      <Card>
        <p className="mb-3 text-sm leading-6">
          Welcome, <strong>{me.ziva_id}</strong>. Before you can open your portal, type your <strong>full name</strong> (first name and surname) as it is in your school register.
          Each learner may have only one ZEC account.
        </p>
        <MyNameForm current="" next="home" />
      </Card>
    </div>
  );
}
