import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Container } from "@/components/ui/Container";
import { getShopProduct, getShopProducts } from "@/db/shop";
import { DELIVERY_NOTE, SHOP_SECTIONS, sectionLabel } from "@/config/shop";
import { ProductBuy } from "@/features/shop/ProductBuy";
import { BasketButton } from "@/features/shop/BasketCheckout";
import { ProductGallery } from "@/features/shop/ProductGallery";
import { ProductCard, priceLabel } from "@/features/shop/ui";

export const revalidate = 60;

export async function generateMetadata({ params }: PageProps<"/classic/p/[id]">): Promise<Metadata> {
  const { id } = await params;
  const p = await getShopProduct(id);
  if (!p) return { title: "Item not found", robots: { index: false } };
  const description = (p.description || `${p.name} from ARUKAH CLASSIC, ${sectionLabel(p.section)}.`).slice(0, 160);
  return {
    title: `${p.name} | ARUKAH CLASSIC`,
    description,
    alternates: { canonical: `/classic/p/${p.id}` },
    openGraph: { title: `${p.name} | ARUKAH CLASSIC`, description, images: p.photos[0] ? [p.photos[0].url] : undefined },
  };
}

export default async function ProductPage({ params }: PageProps<"/classic/p/[id]">) {
  const { id } = await params;
  const p = await getShopProduct(id);
  if (!p) notFound();
  const related = (await getShopProducts()).filter((o) => o.section === p.section && o.id !== p.id).slice(0, 4);
  const icon = SHOP_SECTIONS.find((s) => s.id === p.section)?.icon;

  return (
    <div className="py-6 sm:py-10">
      <Container>
        <nav aria-label="Breadcrumb" className="text-xs text-[#8a7766]">
          <Link href="/classic" className="hover:underline">ARUKAH CLASSIC</Link>
          <span className="mx-2 text-[#b8893b]">›</span>
          <Link href={`/classic#${p.section}`} className="hover:underline">{sectionLabel(p.section)}</Link>
          <span className="mx-2 text-[#b8893b]">›</span>
          <span className="text-[#2b1a12]">{p.name}</span>
        </nav>

        <div className="mt-5 grid grid-cols-1 gap-8 md:grid-cols-2 md:gap-12">
          <ProductGallery photos={p.photos} name={p.name} icon={icon} />

          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-[#9a7330]">{sectionLabel(p.section)}</p>
            <h1 className="font-classic mt-1 text-3xl font-semibold leading-tight text-[#2b1a12] sm:text-4xl">{p.name}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <p className={`text-2xl font-bold ${p.soldOut ? "text-[#a3958a] line-through" : "text-[#6b3016]"}`}>{priceLabel(p)}</p>
              {p.kind === "ready" && !p.soldOut && (
                <span className="rounded-full bg-[#e8f3e4] px-3 py-1 text-xs font-semibold text-[#2f6b2a]">In stock</span>
              )}
              {p.soldOut && <span className="rounded-full bg-[#2b1a12] px-3 py-1 text-xs font-semibold text-white">Sold out</span>}
              {p.kind === "custom" && <span className="rounded-full bg-[#f3e7cf] px-3 py-1 text-xs font-semibold text-[#6b3016]">Made for you</span>}
            </div>
            {p.description && <p className="mt-4 whitespace-pre-line text-sm leading-7 text-[#4d3b2f]">{p.description}</p>}

            <div className="mt-6 rounded-3xl border border-[#e7dccb] bg-[#fffdf8] p-4 shadow-[0_1px_2px_rgba(43,26,18,0.06)] sm:p-6">
              <ProductBuy
                product={{
                  id: p.id,
                  kind: p.kind,
                  name: p.name,
                  priceGhs: p.priceGhs,
                  sizes: p.sizes,
                  colours: p.colours,
                  stock: p.stock,
                  soldOut: p.soldOut,
                  photo: p.photos[0]?.url ?? null,
                }}
              />
            </div>

            <ul className="mt-5 grid grid-cols-1 gap-2 text-sm text-[#4d3b2f]">
              <li className="flex gap-3"><span aria-hidden="true">🚚</span><span>{DELIVERY_NOTE}</span></li>
              <li className="flex gap-3"><span aria-hidden="true">🔒</span><span>Secure payment with Mobile Money or card by Paystack.</span></li>
              <li className="flex gap-3"><span aria-hidden="true">💬</span><span>Questions? Chat with us on WhatsApp from your order page.</span></li>
            </ul>
          </div>
        </div>

        {related.length > 0 && (
          <section className="mt-14 border-t border-[#e7dccb] pt-10">
            <h2 className="font-classic text-center text-2xl font-semibold text-[#2b1a12] sm:text-3xl">You may also like</h2>
            <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-5">
              {related.map((r) => (
                <ProductCard key={r.id} p={r} />
              ))}
            </ul>
          </section>
        )}
      </Container>
      <BasketButton />
    </div>
  );
}
