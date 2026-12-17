import type { Metadata } from "next";
import Link from "next/link";
import { Container } from "@/components/ui/Container";
import { BasketCheckout } from "@/features/shop/BasketCheckout";
import { shopPaymentsEnabled } from "@/server/shop";

export const metadata: Metadata = { title: "Basket | ARUKAH CLASSIC", robots: { index: false } };
export const dynamic = "force-dynamic";

export default function ClassicBasketPage() {
  return (
    <div data-brand="footwear" className="py-8">
      <Container>
        <div className="mx-auto max-w-xl">
          <Link href="/classic" className="text-sm font-semibold underline">
            ← Keep shopping
          </Link>
          <h1 className="mt-3 font-classic text-3xl font-semibold">Your basket</h1>
          <div className="mt-5">
            <BasketCheckout onlineEnabled={shopPaymentsEnabled()} />
          </div>
        </div>
      </Container>
    </div>
  );
}
