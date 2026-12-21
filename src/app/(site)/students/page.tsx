import Image from "next/image";
import { redirect } from "next/navigation";
import { currentPerson } from "@/server/portal/core";
import { SignInForm } from "@/features/portal/SignInForm";

export const dynamic = "force-dynamic";

export default async function StudentsSignInPage() {
  if (await currentPerson()) redirect("/students/home");
  return (
    <section className="px-4 py-10">
      <div className="mx-auto max-w-md rounded-3xl border-2 border-[#b08a2e] bg-[#fffdf7] p-6 shadow-[0_10px_30px_rgba(13,42,92,0.12)] sm:p-8">
        <div className="text-center">
          <Image src="/branding/ziva/ziva-logo.jpg" alt="ZIVA Special Classes logo" width={96} height={98} priority className="mx-auto h-24 w-auto rounded-full ring-2 ring-[#b08a2e]" />
          <h1 className="font-classic mt-3 text-3xl font-semibold text-[#0d2a5c]">Students Portal</h1>
          <p className="mt-1 text-sm italic text-[#6b1d24]">ZIVA Online &amp; Special Classes · Excellence our Hallmark</p>
          <p className="mt-3 text-sm text-[#5b5145]">Results, reports, online tasks, bills and notices for our learners and their parents.</p>
        </div>
        <div className="mt-6">
          <SignInForm />
        </div>
      </div>
    </section>
  );
}
