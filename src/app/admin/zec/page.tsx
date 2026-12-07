import type { Metadata } from "next";
import { requireAdmin } from "@/server/auth";
import { db } from "@/server/zec/core";
import { AdminShell } from "@/features/admin/AdminShell";
import { fieldClasses, primaryButtonClasses, secondaryButtonClasses } from "@/features/admin/ui";
import { activateYear, addYear, renewGeneralCode, saveClass } from "@/features/zec/adminActions";
import { markAlertsRead } from "@/features/zec/requestActions";
import Link from "next/link";
import { ZecNav, box } from "./ZecNav";

export const metadata: Metadata = { title: "ZEC" };
export const dynamic = "force-dynamic";

export default async function ZecOverview() {
  const admin = await requireAdmin();
  const s = db();
  const [{ data: years }, { data: classes }, { data: general }, { data: learners }, { data: alerts }, { count: requests }] = await Promise.all([
    s.from("zec_academic_years").select("id, label, is_active, activated_at").order("label", { ascending: false }),
    s.from("zec_classes").select("id, code, name, is_active").order("sort"),
    s.from("zec_invite_codes").select("code, zec_academic_years(label)").eq("kind", "general").is("revoked_at", null).maybeSingle(),
    s.from("zec_learners").select("status, class_id"),
    s.from("zec_admin_alerts").select("id, message, created_at").is("read_at", null).order("created_at", { ascending: false }).limit(20),
    s.from("zec_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
  ]);
  const count = (st: string) => (learners ?? []).filter((l) => l.status === st).length;
  const stats = [
    { label: "Pending", n: count("pending") },
    { label: "Active", n: count("approved") },
    { label: "Inactive", n: count("inactive") },
    { label: "Suspended", n: count("suspended") },
    { label: "Rejected", n: count("rejected") },
  ];
  const gen = general as unknown as { code: string; zec_academic_years: { label: string } } | null;

  return (
    <AdminShell email={admin.email}>
      <h1 className="text-2xl font-semibold tracking-tight">📝 ZIVA EXAMINATION CONSULT</h1>
      <p className="mt-1 text-sm text-foreground/60">Learners, applications and invitation codes for zec.zivarukah.com.</p>
      <ZecNav active="overview" />

      {(alerts ?? []).length > 0 && (
        <section className="mt-6 rounded-2xl border-2 border-amber-500 bg-amber-50 p-4 text-amber-950">
          <h2 className="font-semibold">⚠️ Alerts</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {(alerts ?? []).map((a) => (
              <li key={a.id}>{a.message}</li>
            ))}
          </ul>
          <form action={markAlertsRead} className="mt-2">
            <button className="text-sm font-semibold underline">Mark as seen</button>
          </form>
        </section>
      )}
      {(requests ?? 0) > 0 && (
        <p className="mt-4 text-sm">
          <Link href="/admin/zec/requests" className="font-semibold underline">
            {requests} learner request(s) waiting
          </Link>
        </p>
      )}

      <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {stats.map((st) => (
          <li key={st.label} className={box}>
            <p className="text-2xl font-bold tabular-nums">{st.n}</p>
            <p className="text-sm text-foreground/60">{st.label}</p>
          </li>
        ))}
      </ul>

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">General registration code</h2>
        {gen ? (
          <>
            <p className="mt-2 font-mono text-2xl font-bold tracking-wider">{gen.code}</p>
            <p className="text-sm text-foreground/60">For {gen.zec_academic_years.label}. Share it with new learners; it stops working when a new year is activated.</p>
            <form action={renewGeneralCode} className="mt-3">
              <button className={secondaryButtonClasses}>Replace with a new code</button>
            </form>
          </>
        ) : (
          <p className="mt-2 text-sm text-foreground/70">No active academic year. Add one below and activate it to get a general code.</p>
        )}
      </section>

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Academic years</h2>
        <ul className="mt-3 divide-y divide-black/5 dark:divide-white/10">
          {(years ?? []).map((y) => (
            <li key={y.id} className="flex items-center justify-between gap-3 py-2">
              <span className="font-medium">
                {y.label} {y.is_active && <span className="ml-2 rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-800">Active</span>}
              </span>
              {!y.is_active && (
                <form action={activateYear}>
                  <input type="hidden" name="id" value={y.id} />
                  <button className={secondaryButtonClasses}>Activate</button>
                </form>
              )}
            </li>
          ))}
        </ul>
        <form action={addYear} className="mt-3 flex items-end gap-2">
          <label className="flex-1 text-sm">
            New academic year
            <input name="label" placeholder="2026/2027" pattern="\d{4}/\d{4}" required className={fieldClasses} />
          </label>
          <button className={primaryButtonClasses}>Add</button>
        </form>
      </section>

      <section className={`${box} mt-6`}>
        <h2 className="font-semibold">Classes</h2>
        <ul className="mt-3 space-y-1 text-sm">
          {(classes ?? []).map((c) => (
            <li key={c.id}>
              <span className="font-mono font-semibold">{c.code}</span> · {c.name} · {(learners ?? []).filter((l) => l.class_id === c.id && l.status !== "rejected").length} learners
            </li>
          ))}
        </ul>
        <form action={saveClass} className="mt-3 grid grid-cols-[6rem_1fr_auto] items-end gap-2">
          <label className="text-sm">
            Code
            <input name="code" placeholder="B7" required className={fieldClasses} />
          </label>
          <label className="text-sm">
            Name
            <input name="name" placeholder="JHS 1 (B7)" required className={fieldClasses} />
          </label>
          <button className={primaryButtonClasses}>Save</button>
        </form>
        <p className="mt-2 text-xs text-foreground/60">Using an existing code renames that class.</p>
      </section>
    </AdminShell>
  );
}
