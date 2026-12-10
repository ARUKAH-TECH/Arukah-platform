import type { Metadata } from "next";
import { db } from "@/server/zec/core";
import { LEVELS, periodTitle } from "@/server/zec/certificates";
import { DISCLAIMER } from "@/features/zec/policies";
import { Card } from "../Card";

export const metadata: Metadata = {
  title: "Check a ZEC certificate",
  description: "Check that a ZIVA EXAMINATION CONSULT (ZEC) certificate of consistency is genuine.",
  alternates: { canonical: "/zec/verify" },
  robots: { index: true, follow: true },
};
export const dynamic = "force-dynamic";

export default async function Verify({ searchParams }: PageProps<"/zec/verify">) {
  const raw = String((await searchParams).no ?? "").trim().toUpperCase().replace(/\s+/g, "");
  const valid = /^ZEC-C-\d{2}Q[1-4]-[A-Z0-9]{6}$/.test(raw);
  const { data: c } = valid
    ? await db().from("zec_certificates").select("cert_no, name_on_cert, ziva_id, school, class_name, period, level, status, issued_at").eq("cert_no", raw).maybeSingle()
    : { data: null };
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-tight">Check a ZEC certificate</h1>
      <Card>
        <form className="flex gap-2">
          <input name="no" defaultValue={raw} placeholder="ZEC-C-27Q1-ABC123" className="w-full rounded-lg border border-black/20 px-3 py-2 font-mono dark:border-white/20 dark:bg-zinc-900" />
          <button className="rounded-full bg-[#0b3d91] px-5 py-2 font-semibold text-white">Check</button>
        </form>
      </Card>
      {raw &&
        (c && c.status === "issued" ? (
          <Card title="✅ Genuine ZEC certificate">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-foreground/60">Certificate</dt>
              <dd className="font-mono">{c.cert_no}</dd>
              <dt className="text-foreground/60">Learner</dt>
              <dd className="font-semibold">{c.name_on_cert}</dd>
              <dt className="text-foreground/60">ZEC ID</dt>
              <dd className="font-mono">{c.ziva_id}</dd>
              <dt className="text-foreground/60">School</dt>
              <dd>
                {c.school}
                {c.class_name && ` · ${c.class_name}`}
              </dd>
              <dt className="text-foreground/60">Award</dt>
              <dd>
                {LEVELS[c.level as keyof typeof LEVELS]?.label} certificate of consistency, {periodTitle(c.period)}
              </dd>
              <dt className="text-foreground/60">Issued</dt>
              <dd>{new Date(c.issued_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Accra" })}</dd>
            </dl>
          </Card>
        ) : (
          <Card title="❌ Not a valid ZEC certificate">
            <p className="text-sm">
              {c?.status === "revoked" ? "This certificate was withdrawn by ZEC." : "No ZEC certificate has this number. Check the number and try again."}
            </p>
          </Card>
        ))}
      <p className="text-xs leading-5 text-foreground/60">{DISCLAIMER}</p>
    </div>
  );
}
