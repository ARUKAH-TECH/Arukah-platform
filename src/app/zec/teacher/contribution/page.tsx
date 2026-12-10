import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/server/zec/core";
import { requireTeacher } from "@/server/zec/teacher";
import { contributions, monthTitle } from "@/server/zec/finance";
import { Card } from "../../Card";

export const metadata: Metadata = { title: "My contribution" };
export const dynamic = "force-dynamic";

// A teacher sees only their own record. Proposed amounts are not shown: only what the Director approved or paid.
export default async function MyContribution() {
  const me = await requireTeacher();
  const now = new Date();
  const months = Array.from({ length: 6 }, (_, i) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)).toISOString().slice(0, 7));
  const [rows, { data: appr }] = await Promise.all([
    Promise.all(months.map(async (m) => ({ m, c: (await contributions(m, me.id))[0] }))),
    db().from("zec_appreciation").select("month, approved_ghs, status, paid_at, payment_ref").eq("teacher_id", me.id).in("status", ["approved", "paid"]).order("month", { ascending: false }),
  ]);
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-tight">My contribution &amp; appreciation</h1>
      <p className="text-sm leading-6 text-foreground/80">
        Taking part in ZEC is free. ZEC intends to provide monthly teacher appreciation payments from June 2027, subject to available programme funds.
        Appreciation amounts may vary. Unless a separate written agreement specifies a fixed amount, no teacher is guaranteed a fixed monthly payment.
      </p>
      <Card title="Your contribution by month">
        <ul className="flex flex-col gap-2 text-sm">
          {rows.map(({ m, c }) => (
            <li key={m} className="rounded-xl border border-black/10 p-3 dark:border-white/10">
              <p className="font-semibold">{monthTitle(m)}</p>
              {c ? (
                <p className="text-foreground/80">
                  Papers sent {c.submitted} · approved {c.approved}
                  {c.avgScore !== null && ` (average quality score ${Math.round(c.avgScore)}/100)`} · returned for correction {c.returned} · reviews done{" "}
                  {c.reviews} · learners who wrote your papers {c.learnersWrote}
                </p>
              ) : (
                <p className="text-foreground/60">No record.</p>
              )}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-foreground/60">Quality counts more than the number of questions: accurate papers with complete marking schemes score best.</p>
      </Card>
      <Card title="Approved appreciation">
        {!(appr ?? []).length && <p className="text-sm text-foreground/70">None yet.</p>}
        <ul className="flex flex-col gap-1 text-sm">
          {(appr ?? []).map((a) => (
            <li key={a.month}>
              {monthTitle(a.month)}: GH₵{Number(a.approved_ghs).toFixed(2)} · {a.status === "paid" ? `paid (reference ${a.payment_ref})` : "approved, not yet paid"}
            </li>
          ))}
        </ul>
      </Card>
      <Link href="/zec/teacher/home" className="text-center text-sm underline">
        Back
      </Link>
    </div>
  );
}
