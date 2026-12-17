import type { Metadata } from "next";
import Link from "next/link";
import { Container } from "@/components/ui/Container";
import { OrderLookup } from "@/features/shop/OrderTools";

export const metadata: Metadata = { title: "Track my order | ARUKAH CLASSIC", robots: { index: false } };

export default function ClassicOrderLookupPage() {
  return (
    <div data-brand="footwear" className="py-10">
      <Container>
        <div className="mx-auto max-w-md">
          <Link href="/classic" className="text-sm font-semibold underline">
            ← ARUKAH CLASSIC
          </Link>
          <h1 className="mt-3 font-classic text-3xl font-semibold">Track my order</h1>
          <p className="mt-2 text-sm text-foreground/70">Type your order number (it starts with AC) and the phone number you used.</p>
          <div className="mt-5">
            <OrderLookup />
          </div>
        </div>
      </Container>
    </div>
  );
}
