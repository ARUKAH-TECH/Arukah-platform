import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/server/zec/core";
import { RegisterForm } from "@/features/zec/forms";
import { Card } from "../Card";

export const metadata: Metadata = {
  title: "Register as a learner",
  description: "Register for ZIVA EXAMINATION CONSULT (ZEC): BECE mock examinations and practice for JHS learners in Ghana.",
  alternates: { canonical: "/zec/register" },
  robots: { index: true, follow: true },
};
export const dynamic = "force-dynamic";

export default async function RegisterPage({ searchParams }: PageProps<"/zec/register">) {
  const sp = await searchParams;
  const code = typeof sp.code === "string" ? sp.code.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 24) : "";
  const s = db();
  const [{ data: year }, { data: classes }] = await Promise.all([
    s.from("zec_academic_years").select("label").eq("is_active", true).maybeSingle(),
    s.from("zec_classes").select("id, name").eq("is_active", true).order("sort"),
  ]);
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-tight">Register for ZEC</h1>
      <Card>
        {year ? (
          <>
            <p className="mb-4 text-sm text-foreground/70">Academic year {year.label}</p>
            <RegisterForm classes={classes ?? []} code={code} />
          </>
        ) : (
          <p>Registration is closed at the moment. Please check again later.</p>
        )}
      </Card>
      <p className="text-center text-sm">
        <Link href="/zec" className="underline">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
