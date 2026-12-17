import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Container } from "@/components/ui/Container";
import { brands } from "@/config/brands";
import { GallerySection } from "@/features/gallery/GallerySection";
import { AdSlot } from "@/features/ads/AdSlot";
import { ProjectsSection } from "@/features/projects/ProjectsSection";
import { ProgrammesSection } from "@/features/programmes/ProgrammesSection";
import { AnnouncementBar } from "@/features/announcements/AnnouncementBar";
import { AdBanner } from "@/features/ads/AdBanner";
import { wearPage } from "@/config/pages";
import { getPageText, textReader } from "@/db/pageContent";
import { SharePage } from "@/components/ui/SharePage";
import { whatsappLink } from "@/config/forms";
import { getShopLook, getShopProducts } from "@/db/shop";
import { CLASSIC_NAME, SHOP_SECTIONS } from "@/config/shop";
import { BasketButton } from "@/features/shop/BasketCheckout";
import { ClassicHeading, Eyebrow, ImageSlot, ProductCard, TrustRow, shopButton, shopButtonGold } from "@/features/shop/ui";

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

export default async function ClassicPage() {
  const [text, products, look] = await Promise.all([getPageText(wearPage), getShopProducts(), getShopLook()]);
  const t = textReader(text);
  const sections = SHOP_SECTIONS.map((s) => ({ ...s, products: products.filter((p) => p.section === s.id) }));
  const newest = [...products].filter((p) => !p.soldOut).slice(-8).reverse();
  const heroTitle = look.heroTitle || "Classic, custom and made with care";
  const heroText = look.heroSubtitle || t.text("heroTagline");

  return (
    <>
      <AnnouncementBar branch="wear" />
      <AdBanner branch="wear" />

      {/* Promo strip */}
      <div className="bg-[#2b1a12] text-[#f3e7cf]">
        <Container>
          <p className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 py-2 text-center text-[11px] font-medium uppercase tracking-[0.18em]">
            <span>Delivery anywhere in Ghana</span>
            <span className="text-[#b8893b]" aria-hidden="true">◆</span>
            <span>Pay with MoMo, card or on delivery</span>
          </p>
        </Container>
      </div>

      {/* Hero banner */}
      <section className="relative overflow-hidden bg-[#2b1a12]">
        <div className="absolute inset-0">
          {look.hero ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={look.hero.url} alt="" className="h-full w-full object-cover opacity-55" />
          ) : (
            <div className="h-full w-full bg-[radial-gradient(circle_at_75%_30%,#7a4a24_0%,#3d2216_45%,#2b1a12_80%)]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#2b1a12]/90 via-[#2b1a12]/30 to-transparent" />
        </div>
        <Container>
          <div className="relative flex min-h-[460px] flex-col items-center justify-end gap-5 pb-12 pt-16 text-center sm:min-h-[520px]">
            <Image
              src={brands.footwear.logo.src}
              alt={`${CLASSIC_NAME} logo`}
              width={96}
              height={96}
              priority
              className="rounded-full border-2 border-[#b8893b] bg-white shadow-lg"
            />
            <Eyebrow light>{CLASSIC_NAME}</Eyebrow>
            <h1 className="font-classic max-w-2xl text-4xl font-semibold leading-tight text-white sm:text-6xl">{heroTitle}</h1>
            <p className="max-w-xl text-sm leading-6 text-[#f3e7cf] sm:text-base">{heroText}</p>
            <div className="flex flex-wrap justify-center gap-3">
              <a href="#categories" className={shopButtonGold}>
                Shop the collection
              </a>
              <Link href="/classic/order" className="inline-flex items-center justify-center rounded-full border border-[#f3e7cf] px-6 py-3 text-sm font-semibold tracking-wide text-[#f3e7cf] hover:bg-white/10">
                Track my order
              </Link>
            </div>
            {!look.hero && <p className="text-[10px] uppercase tracking-[0.25em] text-[#b8893b]/80">Banner photo coming soon</p>}
          </div>
        </Container>
      </section>

      <Container>
        <div className="-mt-6 relative z-10">
          <TrustRow />
        </div>
      </Container>

      {/* Shop by category */}
      <section id="categories" className="scroll-mt-20 py-14">
        <Container>
          <ClassicHeading eyebrow="Our collections" title={t.text("productsTitle")} text="Six collections, from Ghana-made slippers to gifts made just for you." />
          <ul className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
            {sections.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="group relative block aspect-[4/5] overflow-hidden rounded-2xl sm:aspect-[4/3]">
                  <ImageSlot src={look.sections[s.id]?.url} alt={s.label} icon={s.icon} label="Collection photo" className={look.sections[s.id] ? "transition duration-500 group-hover:scale-105" : ""} />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#2b1a12]/85 via-[#2b1a12]/10 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-3 sm:p-4">
                    <p className="font-classic text-lg font-semibold leading-6 text-white sm:text-xl">{s.label}</p>
                    <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#e6c98a]">
                      {s.products.length ? `${s.products.length} item${s.products.length === 1 ? "" : "s"}` : "Coming soon"} →
                    </p>
                  </div>
                </a>
              </li>
            ))}
          </ul>
        </Container>
      </section>

      {/* New arrivals */}
      {newest.length > 0 && (
        <section className="bg-[#fffdf8] py-14">
          <Container>
            <ClassicHeading eyebrow="Just in" title="New arrivals" />
            <ul className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
              {newest.map((p) => (
                <ProductCard key={p.id} p={p} />
              ))}
            </ul>
          </Container>
        </section>
      )}

      {/* Custom orders banner */}
      <section className="py-14">
        <Container>
          <div className="grid overflow-hidden rounded-3xl bg-[#2b1a12] text-[#f3e7cf] sm:grid-cols-2">
            <div className="aspect-[4/3] sm:aspect-auto">
              <ImageSlot src={look.customBanner?.url} alt="Custom orders by ARUKAH CLASSIC" icon="🎁" label="Custom orders photo" rounded="rounded-none" />
            </div>
            <div className="flex flex-col justify-center gap-4 p-6 sm:p-10">
              <Eyebrow light>Made just for you</Eyebrow>
              <h2 className="font-classic text-center text-3xl font-semibold text-white sm:text-left">Custom gifts with your name, photo or logo</h2>
              <ol className="flex flex-col gap-3 text-sm">
                {[
                  "Choose a cup, flask, T-shirt, key holder or frame and send your request.",
                  "We agree the price with you on WhatsApp.",
                  "Pay online with Mobile Money or card. We start work once payment is confirmed.",
                ].map((step, i) => (
                  <li key={step} className="flex gap-3">
                    <span className="font-classic flex h-7 w-7 flex-none items-center justify-center rounded-full border border-[#b8893b] text-sm text-[#e6c98a]">{i + 1}</span>
                    <span className="leading-6">{step}</span>
                  </li>
                ))}
              </ol>
              <a href="#cups_flasks" className={`${shopButtonGold} self-center sm:self-start`}>
                Start a custom order
              </a>
            </div>
          </div>
        </Container>
      </section>

      {/* Every collection */}
      <section className="pb-14">
        <Container>
          {sections.map((s) => (
            <div key={s.id} id={s.id} className="scroll-mt-20 border-t border-[#e7dccb] pt-10 pb-4 first:border-t-0">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-[#9a7330]">{s.products[0]?.kind === "custom" || ["cups_flasks", "tshirts", "key_holders"].includes(s.id) ? "Made for you" : "Ready to buy"}</p>
                  <h2 className="font-classic text-2xl font-semibold text-[#2b1a12] sm:text-3xl">{s.label}</h2>
                  <p className="mt-1 text-sm text-[#6d5a4a]">{s.blurb}</p>
                </div>
              </div>
              {s.products.length ? (
                <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
                  {s.products.map((p) => (
                    <ProductCard key={p.id} p={p} />
                  ))}
                </ul>
              ) : (
                <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-5">
                  {[0, 1].map((n) => (
                    <div key={n} className="aspect-[4/5] overflow-hidden rounded-2xl">
                      <ImageSlot alt="" icon={s.icon} label="New items coming soon" />
                    </div>
                  ))}
                  <a
                    href={whatsappLink(`Hello ARUKAH CLASSIC, I would like to ask about ${s.label.toLowerCase()}.`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="col-span-2 flex flex-col items-center justify-center gap-2 rounded-2xl border border-[#e7dccb] bg-[#fffdf8] p-5 text-center"
                  >
                    <span className="font-classic text-lg font-semibold text-[#2b1a12]">Looking for {s.label.toLowerCase()}?</span>
                    <span className="text-sm text-[#6d5a4a]">Ask us what is available today.</span>
                    <span className="mt-1 rounded-full bg-[#25D366] px-4 py-2 text-sm font-semibold text-black">Ask on WhatsApp</span>
                  </a>
                </div>
              )}
            </div>
          ))}
        </Container>
      </section>

      {/* Promise */}
      <section className="bg-[#fffdf8] py-14">
        <Container>
          <ClassicHeading eyebrow="Craftsmanship" title={t.text("craftTitle")} text={t.text("craftText")} />
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/classic/order" className={shopButton}>
              Track my order
            </Link>
            <a href={whatsappLink("Hello ARUKAH CLASSIC, I have a question.")} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center rounded-full bg-[#25D366] px-6 py-3 text-sm font-semibold text-black">
              Chat on WhatsApp
            </a>
          </div>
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
    </>
  );
}
