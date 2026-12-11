import type { Metadata } from "next";
import Link from "next/link";
import { DISCLAIMER, visiblePolicies } from "@/features/zec/policies";
import { feesAnnounced } from "@/server/zec/fees";
import { TEACHER_POLICY_TITLE } from "@/features/zec/teacherPolicy";
import { Card } from "../Card";

export const metadata: Metadata = {
  title: "ZEC policies",
  description: "Quality assurance, fees, learner terms and examination rules of ZIVA EXAMINATION CONSULT (ZEC).",
  alternates: { canonical: "/zec/policies" },
  robots: { index: true, follow: true },
};

export const dynamic = "force-dynamic";

export default async function Policies() {
  const POLICIES = visiblePolicies(await feesAnnounced());
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-tight">ZEC policies</h1>
      <Card>
        <ul className="flex flex-col gap-2">
          {POLICIES.map((p) => (
            <li key={p.key}>
              <Link href={`/zec/policies/${p.key}`} className="font-semibold underline">
                {p.title}
              </Link>
              <span className="block text-xs text-foreground/60">
                For: {p.audience} · version {p.version}
              </span>
            </li>
          ))}
          <li>
            <Link href="/zec/teacher/policy" className="font-semibold underline">
              {TEACHER_POLICY_TITLE}
            </Link>
            <span className="block text-xs text-foreground/60">For: teachers</span>
          </li>
        </ul>
      </Card>
      <p className="text-xs leading-5 text-foreground/70">{DISCLAIMER}</p>
    </div>
  );
}
