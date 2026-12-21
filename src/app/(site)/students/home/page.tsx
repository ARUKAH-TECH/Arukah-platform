import Link from "next/link";
import { requirePerson, parentChildren, cedis } from "@/server/portal/core";
import { billsFor } from "@/server/portal/data";
import { Dashboard } from "@/features/portal/Dashboard";
import { TopBar } from "@/features/portal/TopBar";

export const dynamic = "force-dynamic";
export const metadata = { title: "My portal" };

export default async function PortalHomePage() {
  const person = await requirePerson();

  if (person.kind === "student") {
    return (
      <section className="px-4 py-6">
        <div className="mx-auto flex max-w-2xl flex-col gap-5">
          <TopBar name={person.student.full_name} />
          <Dashboard student={person.student} viewer="student" />
        </div>
      </section>
    );
  }

  const kids = await parentChildren(person.parent.id);
  const money = await Promise.all(kids.map((k) => billsFor(k.id)));
  const total = money.reduce((s, m) => s + m.balance, 0);

  return (
    <section className="px-4 py-6">
      <div className="mx-auto flex max-w-2xl flex-col gap-5">
        <TopBar name={person.parent.full_name || person.parent.phone} />
        <div className="rounded-3xl bg-gradient-to-br from-[#0d2a5c] to-[#1a4590] p-5 text-white shadow-md">
          <p className="text-xs uppercase tracking-[0.2em] text-[#f3d98a]">Parent</p>
          <h1 className="font-classic mt-1 text-3xl font-semibold">Welcome{person.parent.full_name ? `, ${person.parent.full_name}` : ""}</h1>
          <p className="mt-3 text-xs uppercase tracking-wide text-white/70">Total to pay ({kids.length} {kids.length === 1 ? "child" : "children"})</p>
          <p className="text-3xl font-bold">{cedis(total)}</p>
        </div>
        <h2 className="font-classic border-b border-[#d9c79a] pb-1.5 text-xl font-semibold text-[#0d2a5c]">My children</h2>
        {kids.length === 0 ? (
          <p className="rounded-2xl border border-[#e6d9b8] bg-white p-4 text-sm text-[#6b5e4c]">No learner is linked to this phone yet. Please contact the teacher on WhatsApp.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {kids.map((k, i) => (
              <li key={k.id}>
                <Link href={`/students/child/${k.id}`} className="flex items-center gap-3 rounded-2xl border border-[#e6d9b8] bg-white p-4 shadow-sm">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#b08a2e] text-lg font-bold text-white">{k.full_name.charAt(0)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-[#0d2a5c]">{k.full_name}</span>
                    <span className="block text-xs text-[#6b5e4c]">
                      {k.class_level || "Class not set"} · owes {cedis(money[i].balance)}
                    </span>
                  </span>
                  <span className="text-xl text-[#b08a2e]" aria-hidden="true">
                    ›
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
