import type { Metadata } from "next";
import { requireAdmin } from "@/server/auth";
import { db } from "@/server/zec/core";
import { AdminShell } from "@/features/admin/AdminShell";
import { AnnounceForm, ShareMessage } from "@/features/zec/AnnounceForm";
import { ZecNav, box, when } from "../ZecNav";

export const metadata: Metadata = { title: "ZEC announcements" };
export const dynamic = "force-dynamic";

// For friends who are not part of ZEC, so they can pass it on (owner, 16 Dec 2026).
const FRIENDS = `Hello! 👋 Please help me share this with school owners, parents, teachers and JHS learners you know.

📚 ZIVA EXAMINATION CONSULT (ZEC) helps JHS 1, JHS 2 and JHS 3 learners prepare for the BECE with confidence:
✅ Class tests and mock examinations on their phone
✅ Papers marked, with results that show where to improve
✅ ZEC Certificates of Consistency for hard-working learners

🏫 School owners and heads: enrol your JHS learners as a school group with your own school invite code, and follow how they perform. Contact ZIVA through zivarukah.com to set it up.
👩‍🏫 Teachers can also join as contributors and set quality examinations.

👉 Learners register and teachers apply here: zivarukah.com/zec/join

Kindly forward this message to your groups. God bless you! 🙏
2027: Year of Divine Speed.`;

export default async function ZecAnnouncements() {
  const admin = await requireAdmin();
  const { data } = await db().from("zec_activity").select("detail, at").eq("action", "announcement sent").order("at", { ascending: false }).limit(20);
  const past = (data ?? []) as { detail: { to?: string; title?: string; learners?: number; teachers?: number }; at: string }[];
  return (
    <AdminShell email={admin.email}>
      <ZecNav active="announcements" />
      <h1 className="mt-6 text-2xl font-bold">📣 Announcements</h1>
      <section className={`${box} mt-4`}>
        <h2 className="mb-3 font-semibold">New announcement</h2>
        <AnnounceForm />
      </section>
      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Share message for friends who are not in ZEC</h2>
        <p className="mb-3 text-sm text-foreground/70">Send this to friends, churches and groups so they pass it on to school owners, parents, teachers and learners.</p>
        <ShareMessage text={FRIENDS} />
      </section>
      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Sent</h2>
        {past.length === 0 ? (
          <p className="mt-2 text-sm text-foreground/60">None yet.</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-1 text-sm">
            {past.map((p, i) => (
              <li key={i}>
                {when(p.at)} · <strong>{p.detail.title}</strong> · {p.detail.learners ?? 0} learners, {p.detail.teachers ?? 0} teachers
              </li>
            ))}
          </ul>
        )}
      </section>
    </AdminShell>
  );
}
