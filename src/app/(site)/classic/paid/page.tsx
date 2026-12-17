import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Container } from "@/components/ui/Container";
import { confirmShopPayment, orderLink } from "@/server/shop";

export const metadata: Metadata = { title: "Payment | ARUKAH CLASSIC", robots: { index: false } };
export const dynamic = "force-dynamic";

// Paystack sends the buyer back here with ?reference=ZC-…. We ask Paystack
// directly (never trusting the redirect) and then open the order page.
export default async function ClassicPaidPage({ searchParams }: PageProps<"/classic/paid">) {
  const params = await searchParams;
  const reference = String(params.reference ?? params.trxref ?? "");
  const result = await confirmShopPayment(reference);
  if (result.state === "paid") redirect(`${orderLink(result.reference, result.key)}&paid=1`);

  return (
    <div className="py-16">
      <Container>
        <div className="mx-auto max-w-xl rounded-2xl border border-black/10 p-6 dark:border-white/10">
          {result.state === "pending" ? (
            <>
              <h1 className="text-2xl font-bold">Payment is still being confirmed</h1>
              <p className="mt-3 text-sm text-foreground/70">
                Mobile Money can take a minute. Approve the prompt on your phone with your PIN, then refresh this page.
              </p>
            </>
          ) : result.state === "failed" ? (
            <>
              <h1 className="text-2xl font-bold">The payment didn&apos;t go through</h1>
              <p className="mt-3 text-sm text-foreground/70">No money was taken. Open your order and try again, or message us on WhatsApp.</p>
            </>
          ) : (
            <>
              <h1 className="text-2xl font-bold">We couldn&apos;t find that payment</h1>
              <p className="mt-3 text-sm text-foreground/70">If money left your account, please message us on WhatsApp with your receipt.</p>
            </>
          )}
          <p className="mt-4 text-sm">Payment reference: <span className="font-mono">{reference || "none"}</span></p>
          <div className="mt-6 flex gap-4 text-sm font-semibold">
            <Link href="/classic/order" className="underline">Open my order</Link>
            <Link href="/classic" className="underline">Shop</Link>
          </div>
        </div>
      </Container>
    </div>
  );
}
