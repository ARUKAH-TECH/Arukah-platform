import type { Metadata } from "next";
import { requireAdmin } from "@/server/auth";
import { db } from "@/server/zec/core";
import { AdminShell } from "@/features/admin/AdminShell";
import { fieldClasses, primaryButtonClasses, secondaryButtonClasses } from "@/features/admin/ui";
import { decideApplication } from "@/features/zec/adminActions";
import { ZecNav, box, when } from "../ZecNav";

export const metadata: Metadata = { title: "ZEC applications" };
export const dynamic = "force-dynamic";

type Row = {
  id: string;
  application_no: string;
  school: string;
  status: string;
  created_at: string;
  decided_at: string | null;
  reject_reason: string;
  zec_classes: { name: string };
  zec_invite_codes: { code: string; kind: string } | null;
  inviter_learner_id: string | null;
  inviter?: { ziva_id: string } | null;
};

export default async function ZecApplications() {
  const admin = await requireAdmin();
  const { data } = await db()
    .from("zec_learners")
    .select("id, application_no, school, status, created_at, decided_at, reject_reason, zec_classes(name), zec_invite_codes!zec_learners_invite_code_id_fkey(code, kind), inviter_learner_id")
    .in("status", ["pending", "rejected"])
    .order("created_at", { ascending: false })
    .limit(300);
  const rows = (data ?? []) as unknown as Row[];
  // The inviter is another learner: looked up separately (a self-join embed is ambiguous to the database API).
  const ids = [...new Set(rows.map((r) => r.inviter_learner_id).filter((x): x is string => Boolean(x)))];
  const { data: inv } = ids.length ? await db().from("zec_learners").select("id, ziva_id").in("id", ids) : { data: [] };
  const zidOf = new Map((inv ?? []).map((r) => [r.id, r.ziva_id as string]));
  for (const r of rows) r.inviter = r.inviter_learner_id && zidOf.get(r.inviter_learner_id) ? { ziva_id: zidOf.get(r.inviter_learner_id)! } : null;
  const pending = rows.filter((r) => r.status === "pending");
  const rejected = rows.filter((r) => r.status === "rejected").slice(0, 30);

  return (
    <AdminShell email={admin.email}>
      <h1 className="text-2xl font-semibold tracking-tight">📝 ZEC applications</h1>
      <ZecNav active="applications" />
      <h2 className="mt-6 font-semibold">Waiting for approval ({pending.length})</h2>
      {pending.length === 0 && <p className="mt-2 text-sm text-foreground/60">No pending applications.</p>}
      <ul className="mt-3 flex flex-col gap-3">
        {pending.map((r) => (
          <li key={r.id} className={box}>
            <p className="font-mono font-semibold">{r.application_no}</p>
            <p className="mt-1 text-sm">
              {r.school} · {r.zec_classes.name}
            </p>
            <p className="text-sm text-foreground/60">
              Invited by {r.inviter ? `learner ${r.inviter.ziva_id}` : r.zec_invite_codes?.kind === "general" ? "general code" : "a code no longer in use"}
              {r.zec_invite_codes ? ` (${r.zec_invite_codes.code})` : ""} · applied {when(r.created_at)}
            </p>
            <div className="mt-3 flex flex-wrap items-end gap-2">
              <form action={decideApplication}>
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="decision" value="approve" />
                <button className={primaryButtonClasses}>Approve</button>
              </form>
              <form action={decideApplication} className="flex flex-1 items-end gap-2">
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="decision" value="reject" />
                <input name="reason" maxLength={300} placeholder="Reason (shown to the applicant)" className={`${fieldClasses} mt-0`} />
                <button className={secondaryButtonClasses}>Reject</button>
              </form>
            </div>
          </li>
        ))}
      </ul>
      {rejected.length > 0 && (
        <>
          <h2 className="mt-8 font-semibold">Recently rejected</h2>
          <ul className="mt-3 space-y-1 text-sm text-foreground/70">
            {rejected.map((r) => (
              <li key={r.id}>
                <span className="font-mono">{r.application_no}</span> · {r.school} · {when(r.decided_at)}
                {r.reject_reason ? ` · ${r.reject_reason}` : ""}
              </li>
            ))}
          </ul>
        </>
      )}
    </AdminShell>
  );
}
