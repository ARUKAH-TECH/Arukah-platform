import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DISCLAIMER, POLICIES, policyByKey } from "@/features/zec/policies";
import { Card } from "../../Card";

export function generateStaticParams() {
  return POLICIES.map((p) => ({ key: p.key }));
}

export async function generateMetadata({ params }: PageProps<"/zec/policies/[key]">): Promise<Metadata> {
  const key = (await params).key;
  return { title: policyByKey(key)?.title ?? "ZEC policy", alternates: { canonical: `/zec/policies/${key}` }, robots: { index: true, follow: true } };
}

export default async function PolicyPage({ params }: PageProps<"/zec/policies/[key]">) {
  const p = policyByKey((await params).key);
  if (!p) notFound();
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{p.title}</h1>
        <p className="text-sm text-foreground/70">
          For: {p.audience} · version {p.version}
        </p>
      </div>
      <Card>
        <div className="flex flex-col gap-4 text-sm leading-6">
          {p.sections.map((sec) => (
            <div key={sec.heading}>
              <h2 className="font-semibold">{sec.heading}</h2>
              <ul className="ml-5 list-disc">
                {sec.points.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Card>
      <p className="text-xs leading-5 text-foreground/70">{DISCLAIMER}</p>
      <Link href="/zec/policies" className="text-center text-sm underline">
        All ZEC policies
      </Link>
    </div>
  );
}
