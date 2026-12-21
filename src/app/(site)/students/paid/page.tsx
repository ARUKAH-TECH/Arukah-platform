import Link from "next/link";
import { cedis } from "@/server/portal/core";
import { BILL_REF, confirmBillPayment } from "@/server/portal/payments";

export const dynamic = "force-dynamic";
export const metadata = { title: "Payment" };

// Paystack sends the payer here with ?reference=ZB-… (also as ?trxref=).
export default async function PortalPaidPage({ searchParams }: PageProps<"/students/paid">) {
  const params = await searchParams;
  const raw = params.reference ?? params.trxref;
  const reference = typeof raw === "string" ? raw : "";
  const result = BILL_REF.test(reference) ? await confirmBillPayment(reference) : { state: "unknown" as const };

  return (
    <section className="px-4 py-12">
      <div className="mx-auto max-w-md rounded-3xl border-2 border-[#b08a2e] bg-white p-6 text-center shadow-md">
        {result.state === "paid" ? (
          <>
            <p className="text-4xl" aria-hidden="true">
              ✅
            </p>
            <h1 className="font-classic mt-2 text-2xl font-semibold text-[#0d2a5c]">Payment received</h1>
            <p className="mt-2">
              {cedis(result.amount)} for <b>{result.title}</b>. Thank you!
            </p>
          </>
        ) : result.state === "pending" ? (
          <>
            <h1 className="font-classic text-2xl font-semibold text-[#0d2a5c]">Payment still processing</h1>
            <p className="mt-2 text-sm text-[#5b5145]">Paystack hasn&apos;t confirmed it yet. Please check the Bills section again in a few minutes.</p>
          </>
        ) : result.state === "failed" ? (
          <>
            <h1 className="font-classic text-2xl font-semibold text-[#6b1d24]">Payment not completed</h1>
            <p className="mt-2 text-sm text-[#5b5145]">No money was taken for this attempt. You can try again from the Bills section.</p>
          </>
        ) : (
          <h1 className="font-classic text-2xl font-semibold text-[#0d2a5c]">This payment link is not complete.</h1>
        )}
        <Link href="/students/home#bills" className="mt-5 inline-block rounded-full bg-[#0d2a5c] px-6 py-3 font-bold text-white">
          Back to the portal
        </Link>
      </div>
    </section>
  );
}
