import { notFound, redirect } from "next/navigation";
import { currentPerson, viewableStudent } from "@/server/portal/core";
import { Dashboard } from "@/features/portal/Dashboard";
import { TopBar } from "@/features/portal/TopBar";

export const dynamic = "force-dynamic";
export const metadata = { title: "My child" };

/** A parent looking at one of their own children. */
export default async function ChildPage({ params, searchParams }: PageProps<"/students/child/[id]">) {
  const { id } = await params;
  const v = (await searchParams).view;
  const person = await currentPerson();
  if (!person) redirect("/students");
  if (person.kind === "student") redirect("/students/home");
  const view = await viewableStudent(id);
  if (!view) notFound();
  return (
    <section className="px-4 py-6">
      <div className="mx-auto flex max-w-2xl flex-col gap-5">
        <TopBar name="" back={{ href: "/students/home", label: "My children" }} />
        <Dashboard student={view.student} viewer="parent" view={typeof v === "string" ? v : undefined} />
      </div>
    </section>
  );
}
