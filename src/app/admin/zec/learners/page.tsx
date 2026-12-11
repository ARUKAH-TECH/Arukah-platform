import type { Metadata } from "next";
import { requireAdmin } from "@/server/auth";
import { db } from "@/server/zec/core";
import { AdminShell } from "@/features/admin/AdminShell";
import { fieldClasses, secondaryButtonClasses } from "@/features/admin/ui";
import { newReferral, promoteLearner, revokeReferral, setLearnerStatus } from "@/features/zec/adminActions";
import { setBeceFree, setFeeExempt } from "@/features/zec/feeAdminActions";
import { resetLearnerPassword, setLearnerName } from "@/features/zec/requestActions";
import { ActionForm } from "@/features/zec/ActionForm";
import { deleteLearner } from "@/features/zec/deleteActions";
import { ZecNav, box, when } from "../ZecNav";

export const metadata: Metadata = { title: "ZEC learners" };
export const dynamic = "force-dynamic";

type Row = {
  fee_exempt: boolean;
  bece_free: boolean;
  paid_until: string | null;
  id: string;
  ziva_id: string;
  full_name: string;
  school: string;
  school_location: string;
  status: string;
  class_id: string;
  missed_count: number;
  last_login_at: string | null;
  decided_at: string | null;
  zec_classes: { name: string };
  inviter_learner_id: string | null;
  inviter?: { ziva_id: string } | null;
};

const BADGE: Record<string, string> = {
  approved: "bg-green-100 text-green-800",
  inactive: "bg-amber-100 text-amber-900",
  suspended: "bg-red-100 text-red-800",
};

export default async function ZecLearners({ searchParams }: PageProps<"/admin/zec/learners">) {
  const admin = await requireAdmin();
  const q = String((await searchParams).q ?? "").trim().toLowerCase();
  const s = db();
  const [{ data }, { data: classes }, { data: refs }] = await Promise.all([
    s
      .from("zec_learners")
      .select("id, ziva_id, full_name, school, school_location, status, class_id, missed_count, last_login_at, decided_at, fee_exempt, bece_free, paid_until, zec_classes(name), inviter_learner_id")
      .in("status", ["approved", "inactive", "suspended"])
      .eq("is_monitor", false)
      .order("ziva_id"),
    s.from("zec_classes").select("id, name").eq("is_active", true).order("sort"),
    s.from("zec_invite_codes").select("code, owner_learner_id").eq("kind", "referral").is("revoked_at", null),
  ]);
  const refOf = new Map((refs ?? []).map((r) => [r.owner_learner_id as string, r.code as string]));
  // The inviter is another learner: looked up separately (a self-join embed is ambiguous to the database API).
  const all = (data ?? []) as unknown as Row[];
  const zidOf = new Map(all.map((r) => [r.id, r.ziva_id]));
  const missing = [...new Set(all.map((r) => r.inviter_learner_id).filter((x): x is string => Boolean(x) && !zidOf.has(x!)))];
  if (missing.length) for (const r of (await s.from("zec_learners").select("id, ziva_id").in("id", missing)).data ?? []) zidOf.set(r.id, r.ziva_id);
  for (const r of all) r.inviter = r.inviter_learner_id && zidOf.get(r.inviter_learner_id) ? { ziva_id: zidOf.get(r.inviter_learner_id)! } : null;
  const rows = all.filter((r) => !q || r.ziva_id.toLowerCase().includes(q) || r.school.toLowerCase().includes(q) || r.full_name.toLowerCase().includes(q));

  return (
    <AdminShell email={admin.email}>
      <h1 className="text-2xl font-semibold tracking-tight">📝 ZEC learners</h1>
      <ZecNav active="learners" />
      <form className="mt-4 flex gap-2">
        <input name="q" defaultValue={q} placeholder="Search ZEC ID, name or school" className={`${fieldClasses} mt-0`} />
        <button className={secondaryButtonClasses}>Search</button>
      </form>
      <p className="mt-3 text-sm text-foreground/60">
        {rows.length} learners · Download the list:{" "}
        <a href="/api/zec/export?type=learners&format=xlsx" className="underline">
          Excel
        </a>{" "}
        ·{" "}
        <a href="/api/zec/export?type=learners&format=pdf" className="underline">
          PDF
        </a>
      </p>
      <ul className="mt-3 flex flex-col gap-3">
        {rows.map((r) => (
          <li key={r.id} className={box}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p>
                <span className="font-mono text-lg font-bold">{r.ziva_id}</span>
                <span className="block text-sm font-semibold">{r.full_name || <span className="font-normal text-foreground/50">name not added yet</span>}</span>
              </p>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${BADGE[r.status] ?? ""}`}>{r.status === "approved" ? "active" : r.status}</span>
            </div>
            <p className="mt-1 text-sm">
              {r.school}
              {r.school_location ? ` (${r.school_location})` : ""} · {r.zec_classes.name}
            </p>
            <p className="text-xs text-foreground/60">
              Fee: {r.fee_exempt ? "marked free" : r.bece_free ? "BECE free group" : r.paid_until && Date.parse(r.paid_until) > Date.now() ? `paid until ${when(r.paid_until)}` : "not paid"} · Approved{" "}
              {when(r.decided_at)} · last sign-in {r.last_login_at ? when(r.last_login_at) : "never"} · invited by {r.inviter?.ziva_id ?? "general code"} · missed in a row: {r.missed_count}
            </p>
            <p className="mt-1 text-xs">
              Referral code: <span className="font-mono font-semibold">{refOf.get(r.id) ?? "none"}</span> · Report:{" "}
              <a href={`/api/zec/export?type=learner&learner=${r.id}&format=pdf`} className="underline">
                PDF
              </a>{" "}
              ·{" "}
              <a href={`/api/zec/export?type=learner&learner=${r.id}&format=xlsx`} className="underline">
                Excel
              </a>
            </p>
            <ActionForm action={resetLearnerPassword} submit="🔑 Reset password" className="mt-2 flex flex-col" buttonClass={`${secondaryButtonClasses} self-start`}>
              <input type="hidden" name="id" value={r.id} />
            </ActionForm>
            <details className="mt-2">
              <summary className="cursor-pointer text-sm font-medium">Manage</summary>
              <div className="mt-3 flex flex-wrap items-end gap-2">
                <form action={setFeeExempt}>
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="on" value={r.fee_exempt ? "0" : "1"} />
                  <button className={secondaryButtonClasses}>{r.fee_exempt ? "Make paying" : "Make free (no fee)"}</button>
                </form>
                <ActionForm action={setLearnerName} submit="Save name" className="flex items-end gap-1" buttonClass={secondaryButtonClasses}>
                  <input type="hidden" name="id" value={r.id} />
                  <input name="full_name" defaultValue={r.full_name} placeholder="Full name" className={`${fieldClasses} mt-0 max-w-[12rem]`} />
                </ActionForm>
                <form action={setBeceFree}>
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="on" value={r.bece_free ? "0" : "1"} />
                  <button className={secondaryButtonClasses}>{r.bece_free ? "Remove from BECE free group" : "Add to BECE free group"}</button>
                </form>
                {r.status !== "suspended" && (
                  <form action={setLearnerStatus}>
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="move" value="suspend" />
                    <button className={secondaryButtonClasses}>Suspend</button>
                  </form>
                )}
                {r.status === "approved" && (
                  <form action={setLearnerStatus}>
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="move" value="inactive" />
                    <button className={secondaryButtonClasses}>Mark inactive</button>
                  </form>
                )}
                {r.status !== "approved" && (
                  <form action={setLearnerStatus}>
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="move" value="reactivate" />
                    <button className={secondaryButtonClasses}>Reactivate</button>
                  </form>
                )}
                <form action={promoteLearner} className="flex items-end gap-2">
                  <input type="hidden" name="id" value={r.id} />
                  <select name="class" defaultValue={r.class_id} className={`${fieldClasses} mt-0 w-auto`}>
                    {(classes ?? []).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <button className={secondaryButtonClasses}>Change class</button>
                </form>
                {refOf.get(r.id) ? (
                  <form action={revokeReferral}>
                    <input type="hidden" name="id" value={r.id} />
                    <button className={secondaryButtonClasses}>Revoke referral code</button>
                  </form>
                ) : (
                  r.status !== "suspended" && (
                    <form action={newReferral}>
                      <input type="hidden" name="id" value={r.id} />
                      <button className={secondaryButtonClasses}>New referral code</button>
                    </form>
                  )
                )}
              </div>
              <ActionForm action={deleteLearner} submit="Delete this learner" className="mt-4 flex flex-col gap-1 border-t border-black/10 pt-3 text-sm dark:border-white/10" buttonClass="self-start rounded-full border border-red-400 px-4 py-1.5 font-semibold text-red-700">
                <input type="hidden" name="id" value={r.id} />
                <label>
                  Type DELETE to remove {r.ziva_id} and all their records (questions and payment totals are kept)
                  <input name="confirm" autoComplete="off" className={fieldClasses} />
                </label>
              </ActionForm>
            </details>
          </li>
        ))}
      </ul>
    </AdminShell>
  );
}
