import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Container } from "@/components/ui/Container";
import { getShopProduct } from "@/db/shop";
import { DELIVERY_NOTE, formatCedis, sectionLabel } from "@/config/shop";
import { ProductBuy } from "@/features/shop/ProductBuy";
import { BasketButton } from "@/features/shop/BasketCheckout";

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

  return (
    <div data-brand="footwear" className="py-8">
      <Container>
        <nav className="text-sm">
          <Link href={`/classic#${p.section}`} className="font-semibold underline">
            ← {sectionLabel(p.section)}
          </Link>
        </nav>
        <div className="mt-4 grid grid-cols-1 gap-8 md:grid-cols-2">
          <div>
            {p.photos.length ? (
              <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto">
                {p.photos.map((photo, i) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={photo.path}
                    src={photo.url}
                    alt={i === 0 ? p.name : `${p.name}, photo ${i + 1}`}
                    className="aspect-square w-full flex-none snap-center rounded-2xl object-cover"
                  />
                ))}
              </div>
            ) : (
              <div className="aspect-square w-full rounded-2xl bg-black/5 dark:bg-white/10" />
            )}
            {p.photos.length > 1 && <p className="mt-2 text-center text-xs text-foreground/60">Swipe to see {p.photos.length} photos</p>}
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{p.name}</h1>
            <p className="mt-2 text-xl font-bold text-brand-primary-text">
              {p.kind === "ready" && p.priceGhs != null
                ? formatCedis(p.priceGhs)
                : p.priceGhs != null
                  ? `From ${formatCedis(p.priceGhs)}`
                  : "Price agreed on WhatsApp"}
            </p>
            {p.description && <p className="mt-4 whitespace-pre-line text-sm leading-6 text-foreground/80">{p.description}</p>}
            <div className="mt-6">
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
            {p.kind === "ready" && <p className="mt-4 text-xs text-foreground/70">🚚 {DELIVERY_NOTE}</p>}
          </div>
        </div>
      </Container>
      <BasketButton />
    </div>
  );
}
