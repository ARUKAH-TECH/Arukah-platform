import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/server/zec/core";
import { Card } from "../Card";

export const metadata: Metadata = {
  title: { absolute: "Join ZIVA EXAMINATION CONSULT (ZEC): learners and teachers" },
  description:
    "Register for ZIVA EXAMINATION CONSULT (ZEC): BECE mock examinations, past questions and practice for JHS learners in Ghana. Teachers can apply to contribute papers for free.",
  alternates: { canonical: "/zec/join" },
  robots: { index: true, follow: true },
};
export const dynamic = "force-dynamic";

// One link for social media and the website: learners register with ZEC's general code already filled in
// (or a code in the link, e.g. ?code=PS), teachers apply. The general code changes each academic year; this page follows it.
export default async function Join({ searchParams }: PageProps<"/zec/join">) {
  const asked = String((await searchParams).code ?? "").trim().toUpperCase().slice(0, 30);
  const { data: general } = await db().from("zec_invite_codes").select("code").eq("kind", "general").is("revoked_at", null).maybeSingle();
  const code = /^[A-Z0-9-]{2,30}$/.test(asked) ? asked : (general?.code ?? "");
  const learnerHref = code ? `/zec/register?code=${encodeURIComponent(code)}` : "/zec/register";
  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-3xl bg-gradient-to-br from-[#0b3d91] via-[#1554b8] to-[#1d6fd8] p-6 text-center text-white shadow-lg">
        <p className="text-sm font-semibold tracking-wide opacity-90">ZIVA EXAMINATION CONSULT (ZEC)</p>
        <h1 className="mt-1 text-2xl font-bold">Learn, Practise, Excel.</h1>
        <p className="mt-2 text-sm opacity-90">BECE mock examinations, past questions, topic practice and results for JHS 1–3 learners, on your phone.</p>
      </section>

      <Link href={learnerHref} className="flex items-center justify-between gap-3 rounded-2xl bg-emerald-100 p-5 text-emerald-950 shadow-sm">
        <span>
          <span className="block text-lg font-bold">🎓 I am a learner</span>
          <span className="block text-sm">Register in 2 minutes. Your ZEC ID appears at once.</span>
        </span>
        <span className="text-2xl" aria-hidden="true">
          →
        </span>
      </Link>

      <Link href="/zec/teacher/apply" className="flex items-center justify-between gap-3 rounded-2xl bg-amber-100 p-5 text-amber-950 shadow-sm">
        <span>
          <span className="block text-lg font-bold">👩🏾‍🏫 I am a teacher</span>
          <span className="block text-sm">Apply to contribute examination papers. Free: no fees, ever.</span>
        </span>
        <span className="text-2xl" aria-hidden="true">
          →
        </span>
      </Link>

      <Card>
        <p className="text-sm">
          Already registered?{" "}
          <Link href="/zec/signin" className="font-semibold underline">
            Sign in here
          </Link>
          .
        </p>
        <p className="mt-2 text-sm">
          🏅 Learners who write their ZEC examinations and practise regularly receive a Certificate of Consistency every 3 months.
        </p>
      </Card>
    </div>
  );
}
