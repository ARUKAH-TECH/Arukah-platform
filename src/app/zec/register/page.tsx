import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/server/zec/core";
import { RegisterForm } from "@/features/zec/forms";
import { Card } from "../Card";

export const metadata: Metadata = { title: "Register" };
export const dynamic = "force-dynamic";

export default async function RegisterPage() {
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
            <RegisterForm classes={classes ?? []} />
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
