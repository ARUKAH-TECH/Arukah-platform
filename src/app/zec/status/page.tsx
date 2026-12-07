import type { Metadata } from "next";
import Link from "next/link";
import { StatusForm } from "@/features/zec/forms";
import { Card } from "../Card";

export const metadata: Metadata = { title: "Application status" };

export default function StatusPage() {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-tight">Check my application</h1>
      <Card>
        <StatusForm />
      </Card>
      <p className="text-center text-sm">
        <Link href="/zec" className="underline">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
