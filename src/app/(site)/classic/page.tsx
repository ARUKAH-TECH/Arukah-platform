import type { Metadata } from "next";
import Link from "next/link";
import { ProgrammesSection } from "@/features/programmes/ProgrammesSection";
import { Hero } from "@/components/ui/Hero";
import { Container } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { brands } from "@/config/brands";
import { ProjectsSection } from "@/features/projects/ProjectsSection";
import { GallerySection } from "@/features/gallery/GallerySection";
import { AnnouncementBar } from "@/features/announcements/AnnouncementBar";
import { AdSlot } from "@/features/ads/AdSlot";
import { AdBanner } from "@/features/ads/AdBanner";
import { wearPage } from "@/config/pages";
import { getPageText, textReader } from "@/db/pageContent";
import { SharePage } from "@/components/ui/SharePage";
import { whatsappLink } from "@/config/forms";
import { getShopProducts, type PublicProduct } from "@/db/shop";
import { CLASSIC_NAME, DELIVERY_NOTE, formatCedis, SHOP_SECTIONS } from "@/config/shop";
import { BasketButton } from "@/features/shop/BasketCheckout";

// Refreshed at most every minute, and immediately after an order or an admin edit.
export const revalidate = 60;

const DESCRIPTION =
  "ARUKAH CLASSIC: Ghana-made slippers, boutique clothes, custom cups and flasks, custom T-shirts, key holders and picture frames. Order online and get delivery anywhere in Ghana.";

export const metadata: Metadata = {
  title: "ARUKAH CLASSIC: Slippers, Boutique and Custom Gifts in Ghana",
  description: DESCRIPTION,
  alternates: { canonical: "/classic" },
  openGraph: { title: "ARUKAH CLASSIC | ZIVARUKAH", description: DESCRIPTION },
};

function ProductCard({ p }: { p: PublicProduct }) {
  const photo = p.photos[0];
  return (
    <li>
      <Link
        href={`/classic/p/${p.id}`}
        className="flex h-full flex-col overflow-hidden rounded-2xl border border-black/10 bg-white shadow-sm dark:border-white/10 dark:bg-white/5"
      >
        <div className="relative aspect-square bg-black/5 dark:bg-white/10">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo.url} alt={p.name} loading="lazy" className="h-full w-full object-cover" />
          ) : (
            <span className="flex h-full items-center justify-center text-4xl" aria-hidden="true">
              {SHOP_SECTIONS.find((s) => s.id === p.section)?.icon}
            </span>
          )}
          {p.soldOut && (
            <span className="absolute left-2 top-2 rounded-full bg-black/80 px-2.5 py-1 text-xs font-bold text-white">Sold out</span>
          )}
          {p.kind === "custom" && (
            <span className="absolute left-2 top-2 rounded-full bg-amber-400 px-2.5 py-1 text-xs font-bold text-black">Custom</span>
          )}
        </div>
        <div className="flex flex-1 flex-col p-3">
          <p className="text-sm font-semibold leading-5">{p.name}</p>
          <p className="mt-auto pt-2 text-sm font-bold text-brand-primary-text">
            {p.kind === "ready" && p.priceGhs != null
              ? formatCedis(p.priceGhs)
              : p.priceGhs != null
                ? `From ${formatCedis(p.priceGhs)}`
                : "Price agreed on WhatsApp"}
          </p>
        </div>
      </Link>
    </li>
  );
}

export default async function ClassicPage() {
  // Admin-edited text over the original wording (Admin → Page text).
  const [text, products] = await Promise.all([getPageText(wearPage), getShopProducts()]);
  const t = textReader(text);
  const sections = SHOP_SECTIONS.map((s) => ({ ...s, products: products.filter((p) => p.section === s.id) }));

  return (
    <div data-brand="footwear">
      <AnnouncementBar branch="wear" />
      <AdBanner branch="wear" />
      <Hero
        logo={brands.footwear.logo}
        title={CLASSIC_NAME}
        tagline={t.text("heroTagline")}
        primaryCta={{ label: "Shop now", href: "#shop" }}
        secondaryCta={{ label: "Track my order", href: "/classic/order" }}
      />

      <section id="shop" className="scroll-mt-20 py-10">
        <Container>
          <SectionHeading eyebrow="Shop" title={t.text("productsTitle")} align="center" />
          <nav aria-label="Shop sections" className="mt-6 flex gap-2 overflow-x-auto pb-2">
            {sections.map((s) => (
              <a
                key={s.id}
                href={`#${s.id}`}
                className="flex-none rounded-full border border-black/15 px-4 py-2 text-sm font-medium dark:border-white/15"
              >
                <span aria-hidden="true">{s.icon}</span> {s.label}
              </a>
            ))}
          </nav>
          <p className="mx-auto mt-4 max-w-2xl rounded-xl bg-blue-50 p-3 text-center text-sm text-blue-950 dark:bg-blue-950 dark:text-blue-100">
            🚚 {DELIVERY_NOTE}
          </p>

          {sections.map((s) => (
            <div key={s.id} id={s.id} className="scroll-mt-20 pt-10">
              <h2 className="text-xl font-bold tracking-tight">
                <span aria-hidden="true">{s.icon}</span> {s.label}
              </h2>
              <p className="mt-1 text-sm text-foreground/70">{s.blurb}</p>
              {s.products.length ? (
                <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {s.products.map((p) => (
                    <ProductCard key={p.id} p={p} />
                  ))}
                </ul>
              ) : (
                <a
                  href={whatsappLink(`Hello ARUKAH CLASSIC, I would like to ask about ${s.label.toLowerCase()}.`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 flex items-center justify-between rounded-xl border border-dashed border-black/20 p-4 text-sm dark:border-white/20"
                >
                  <span>New items are coming soon. Ask us what is available today.</span>
                  <span className="font-semibold text-[#128C7E]">WhatsApp →</span>
                </a>
              )}
            </div>
          ))}
        </Container>
      </section>

      <section className="bg-black/[0.03] py-14 dark:bg-white/[0.03]">
        <Container>
          <SectionHeading align="center" eyebrow="How it works" title="Two easy ways to order" />
          <div className="mx-auto mt-8 grid max-w-4xl grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-white/5">
              <h3 className="font-bold">Ready items</h3>
              <p className="mt-2 text-sm leading-6 text-foreground/75">
                Slippers, boutique clothes and plain frames. Add to your basket, then pay online now with Mobile Money or card, or pay on delivery.
              </p>
            </div>
            <div className="rounded-2xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-white/5">
              <h3 className="font-bold">Custom items</h3>
              <p className="mt-2 text-sm leading-6 text-foreground/75">
                Cups, flasks, T-shirts, key holders and photo frames made for you. Send a request with your name, message or photo. We agree the price on WhatsApp, you pay online, and we start work.
              </p>
            </div>
          </div>
          <p className="mt-6 text-center text-sm">
            <Link href="/classic/order" className="font-semibold underline">
              Track an order
            </Link>
          </p>
        </Container>
      </section>

      <section className="py-14">
        <Container>
          <SectionHeading align="center" eyebrow="Craftsmanship" title={t.text("craftTitle")} description={t.text("craftText")} />
        </Container>
      </section>

      <ProgrammesSection branch="wear" />
      <AdSlot branch="wear" />
      <GallerySection branch="wear" />
      <ProjectsSection branch="wear" />
      <SharePage
        path="/classic"
        title={CLASSIC_NAME}
        message={"🛍️ *ARUKAH CLASSIC*\n\nGhana-made slippers, boutique clothes and custom gifts. Order online 👇"}
        heading="📣 Share ARUKAH CLASSIC"
      />
      <BasketButton />
    </div>
  );
}
