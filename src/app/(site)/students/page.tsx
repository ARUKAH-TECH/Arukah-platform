import Image from "next/image";
import { redirect } from "next/navigation";
import { currentPerson } from "@/server/portal/core";
import { SignInForm } from "@/features/portal/SignInForm";

export const dynamic = "force-dynamic";

export default async function StudentsSignInPage() {
  if (await currentPerson()) redirect("/students/home");
  return (
    <section className="px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-md overflow-hidden rounded-3xl bg-white shadow-[0_12px_40px_rgba(6,48,107,0.18)] ring-1 ring-[#d6e2f2]">
        <div className="relative bg-gradient-to-br from-[#06306b] via-[#0b4f9c] to-[#1565c0] px-6 pb-8 pt-7 text-center text-white">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#d4a017] via-[#f3d98a] to-[#d4a017]" aria-hidden="true" />
          <Image src="/branding/ziva/ziva-logo.jpg" alt="ZIVA Special Classes logo" width={96} height={98} priority className="mx-auto h-24 w-24 rounded-full bg-white object-cover ring-4 ring-[#d4a017]" />
          <h1 className="mt-3 text-2xl font-bold tracking-tight">Students Portal</h1>
          <p className="mt-1 text-sm font-medium text-[#f3d98a]">ZIVA Online &amp; Special Classes</p>
          <p className="mt-2 text-xs text-white/80">Results, reports, tasks, bills and notices</p>
        </div>
        <div className="p-6">
          <SignInForm />
        </div>
      </div>
    </section>
  );
}
