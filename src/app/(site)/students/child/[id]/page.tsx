import { notFound, redirect } from "next/navigation";
import { currentPerson, viewableStudent } from "@/server/portal/core";
import { Dashboard, resolveView } from "@/features/portal/Dashboard";
import { PortalShell, VIEW_TITLES } from "@/features/portal/PortalShell";

export const dynamic = "force-dynamic";
export const metadata = { title: "My child" };

/** A parent looking at one of their own children (no online tasks for parents). */
export default async function ChildPage({ params, searchParams }: PageProps<"/students/child/[id]">) {
  const { id } = await params;
  const wanted = (await searchParams).view;
  const person = await currentPerson();
  if (!person) redirect("/students");
  if (person.kind === "student") redirect("/students/home");
  const found = await viewableStudent(id);
  if (!found) notFound();
  const view = resolveView(wanted, "parent");
  return (
    <PortalShell name={person.parent.full_name || person.parent.phone} base={`/students/child/${id}`} active={view} viewer="parent" title={`${VIEW_TITLES[view]} · ${found.student.full_name}`}>
      <Dashboard student={found.student} viewer="parent" view={view} />
    </PortalShell>
  );
}
