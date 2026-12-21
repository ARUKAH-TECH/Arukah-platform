import Link from "next/link";
import { requirePerson, parentChildren, cedis } from "@/server/portal/core";
import { billsFor } from "@/server/portal/data";
import { Dashboard, resolveView } from "@/features/portal/Dashboard";
import { DataTable, InfoTable, PanelHeading, PortalShell, VIEW_TITLES } from "@/features/portal/PortalShell";

export const dynamic = "force-dynamic";
export const metadata = { title: "My portal" };

export default async function PortalHomePage({ searchParams }: PageProps<"/students/home">) {
  const wanted = (await searchParams).view;
  const person = await requirePerson();

  if (person.kind === "student") {
    const view = resolveView(wanted, "student");
    return (
      <PortalShell name={person.student.full_name} base="/students/home" active={view} viewer="student" title={VIEW_TITLES[view]}>
        <Dashboard student={person.student} viewer="student" view={view} />
      </PortalShell>
    );
  }

  const kids = await parentChildren(person.parent.id);
  const money = await Promise.all(kids.map((k) => billsFor(k.id)));
  const total = money.reduce((s, m) => s + m.balance, 0);

  return (
    <PortalShell name={person.parent.full_name || person.parent.phone} base="/students/home" active="children" viewer="parent" title="Parent / Guardian">
      <InfoTable
        rows={[
          ["Parent", person.parent.full_name || "–"],
          ["Phone", person.parent.phone],
          ["Children", String(kids.length)],
          ["Total fees balance", <b key="t" className={total > 0 ? "text-[#b45309]" : "text-emerald-700"}>{cedis(total)}</b>],
        ]}
      />
      <PanelHeading>My children</PanelHeading>
      <DataTable
        head={["Name", "Class", "Balance", ""]}
        empty="No learner is linked to this phone yet. Please contact the teacher on WhatsApp."
        rows={kids.map((k, i) => [
          <span key="n" className="uppercase">{k.full_name}</span>,
          <span key="c" className="uppercase">{k.class_level || "–"}</span>,
          <span key="b" className="whitespace-nowrap">{cedis(money[i].balance)}</span>,
          <Link key="o" href={`/students/child/${k.id}?view=details`} className="font-semibold text-[#0b4f9c] underline">
            Open
          </Link>,
        ])}
      />
    </PortalShell>
  );
}
