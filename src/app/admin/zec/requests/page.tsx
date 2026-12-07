import type { Metadata } from "next";
import { requireAdmin } from "@/server/auth";
import { db } from "@/server/zec/core";
import { AdminShell } from "@/features/admin/AdminShell";
import { DecideRequest } from "@/features/zec/DecideRequest";
import { ZecNav, box, when } from "../ZecNav";

export const metadata: Metadata = { title: "ZEC requests" };
export const dynamic = "force-dynamic";

const KIND: Record<string, string> = {
  correction: "✏️ Correction of details",
  deletion: "🗑️ Delete my account",
  password_reset: "🔑 Password help (no recovery code)",
};

type Row = {
  id: string;
  kind: string;
  detail: string;
  new_school: string | null;
  created_at: string;
  zec_learners: { ziva_id: string; school: string; zec_classes: { name: string } } | null;
  new_class: { name: string } | null;
};

export default async function ZecRequests() {
  const admin = await requireAdmin();
  const { data } = await db()
    .from("zec_requests")
    .select("id, kind, detail, new_school, created_at, zec_learners(ziva_id, school, zec_classes(name)), new_class:zec_classes(name)")
    .eq("status", "pending")
    .order("created_at");
  const rows = (data ?? []) as unknown as Row[];
  return (
    <AdminShell email={admin.email}>
      <h1 className="text-2xl font-semibold tracking-tight">📝 ZEC requests</h1>
      <ZecNav active="requests" />
      {rows.length === 0 && <p className="mt-6 text-sm text-foreground/60">No requests waiting.</p>}
      <ul className="mt-6 flex flex-col gap-3">
        {rows.map((r) => (
          <li key={r.id} className={box}>
            <p className="font-semibold">{KIND[r.kind]}</p>
            <p className="mt-1 text-sm">
              <span className="font-mono font-semibold">{r.zec_learners?.ziva_id}</span> · {r.zec_learners?.school} · {r.zec_learners?.zec_classes.name} · {when(r.created_at)}
            </p>
            {r.kind === "correction" && (
              <p className="mt-1 text-sm">
                Change to: {r.new_school ? <strong>school “{r.new_school}”</strong> : null}
                {r.new_school && r.new_class ? " and " : ""}
                {r.new_class ? <strong>class {r.new_class.name}</strong> : null}
              </p>
            )}
            {r.kind === "deletion" && <p className="mt-1 text-sm text-red-700">Approving permanently deletes this learner&apos;s account, answers, marks and results. Questions and papers stay.</p>}
            {r.detail && <p className="mt-1 rounded-lg bg-black/5 p-2 text-sm dark:bg-white/10">“{r.detail}”</p>}
            <DecideRequest id={r.id} kind={r.kind} />
          </li>
        ))}
      </ul>
    </AdminShell>
  );
}
