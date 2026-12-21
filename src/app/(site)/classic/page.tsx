import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Container } from "@/components/ui/Container";
import { GallerySection } from "@/features/gallery/GallerySection";
import { AdSlot } from "@/features/ads/AdSlot";
import { ProjectsSection } from "@/features/projects/ProjectsSection";
import { ProgrammesSection } from "@/features/programmes/ProgrammesSection";
import { AnnouncementBar } from "@/features/announcements/AnnouncementBar";
import { AdBanner } from "@/features/ads/AdBanner";
import { wearPage } from "@/config/pages";
import { getPageText, textReader } from "@/db/pageContent";
import { SharePage } from "@/components/ui/SharePage";
import { getShopLook, getShopProducts } from "@/db/shop";
import { CLASSIC_NAME, SHOP_SECTIONS, classicWhatsApp } from "@/config/shop";
import { ClassicHeading, Eyebrow, ImageSlot, MovingProducts, PackageWhatsAppList, PackagingSection, ProductCard, ShopContact, TrustRow, shopButton, shopButtonGold } from "@/features/shop/ui";

const LOGO_INTRO_VIDEO = "/branding/classic/works/logo-intro.mp4";
const LOGO_INTRO_POSTER = "/branding/classic/works/logo-intro-poster.jpg";
const PACKING_VIDEO = "/branding/classic/works/packing-video.mp4";
const PACKING_VIDEO_POSTER = "/branding/classic/works/packing-video-poster.jpg";

// Refreshed at most every minute, and immediately after an order or an admin edit.
export const revalidate = 60;

const DESCRIPTION =
  "ARUKAH CLASSIC: Ghana-made slippers, boutique clothes, custom cups and flasks, custom T-shirts, key holders, picture frames, packaging boxes and customised poly bags. Order online and get delivery anywhere in Ghana.";

export const metadata: Metadata = {
  title: "ARUKAH CLASSIC: Slippers, Boutique and Custom Gifts in Ghana",
  description: DESCRIPTION,
  alternates: { canonical: "/classic" },
  openGraph: { title: "ARUKAH CLASSIC | ZIVARUKAH", description: DESCRIPTION },
};

export default async function ClassicPage() {
  const [text, products, look] = await Promise.all([getPageText(wearPage), getShopProducts(), getShopLook()]);
  const t = textReader(text);
  // Gift packages show only when there is one (e.g. the Christmas package).
  const sections = SHOP_SECTIONS.map((s) => ({ ...s, products: products.filter((p) => p.section === s.id) })).filter(
    (s) => s.id !== "gift_packages" || s.products.length > 0,
  );
  const gifts = products.filter((p) => p.section === "gift_packages" && !p.soldOut);
  const newest = [...products].filter((p) => !p.soldOut).slice(-8).reverse();
  const heroTitle = look.heroTitle || "Classic, custom and made with care";
  const heroText = look.heroSubtitle || t.text("heroTagline");

  return (
    <>
      <AnnouncementBar branch="wear" />
      <AdBanner branch="wear" />

      {/* Promo strip */}
      <div className="border-b border-[#d4a017]/60 bg-[#0b0b0b] text-[#f5e6b8]">
        <Container>
          <p className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 py-2 text-center text-[11px] font-medium uppercase tracking-[0.18em]">
            <span>Delivery anywhere in Ghana</span>
            <span className="text-[#d4a017]" aria-hidden="true">◆</span>
            <span>Pay with MoMo, card or on delivery</span>
            <span className="text-[#d4a017]" aria-hidden="true">◆</span>
            <a href="tel:+233597573842" className="text-[#f3c64b] underline-offset-2 hover:underline">Call 059 757 3842</a>
          </p>
        </Container>
      </div>

      {/* Hero banner */}
      <section className="relative overflow-hidden bg-[#111111]">
        <div className="absolute inset-0">
          {look.hero ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={look.hero.url} alt="" className="h-full w-full object-cover opacity-55" />
          ) : (
            <div className="h-full w-full bg-[radial-gradient(circle_at_50%_30%,#4a3a0e_0%,#1c1a14_45%,#0b0b0b_80%)]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#111111]/90 via-[#111111]/30 to-transparent" />
        </div>
        <Container>
          <div className="relative flex min-h-[460px] flex-col items-center justify-end gap-5 pb-12 pt-16 text-center sm:min-h-[520px]">
            {/* Logo intro video: plays once, muted, then rests on the logo (its last frame is the poster). */}
            <video
              src={LOGO_INTRO_VIDEO}
              poster={LOGO_INTRO_POSTER}
              autoPlay
              muted
              playsInline
              preload="auto"
              aria-label={`${CLASSIC_NAME} logo`}
              className="aspect-video w-full max-w-md rounded-2xl border border-[#d4a017]/50 bg-black object-cover shadow-[0_10px_30px_rgba(0,0,0,0.6)] sm:max-w-lg"
            />
            <Eyebrow light>{CLASSIC_NAME}</Eyebrow>
            <h1 className="font-classic max-w-2xl text-4xl font-semibold leading-tight text-white sm:text-6xl">{heroTitle}</h1>
            <p className="max-w-xl text-sm leading-6 text-[#f5e6b8] sm:text-base">{heroText}</p>
            <div className="flex flex-wrap justify-center gap-3">
              <a href="#categories" className={shopButtonGold}>
                Shop the collection
              </a>
              <Link href="/classic/order" className="inline-flex items-center justify-center rounded-full border border-[#f5e6b8] px-6 py-3 text-sm font-semibold tracking-wide text-[#f5e6b8] hover:bg-white/10">
                Track my order
              </Link>
            </div>
            {!look.hero && <p className="text-[10px] uppercase tracking-[0.25em] text-[#d4a017]/80">Banner photo coming soon</p>}
          </div>
        </Container>
      </section>

      <MovingProducts />

      <Container>
        <div className="mt-6 relative z-10">
          <TrustRow />
        </div>
      </Container>

      {/* Gift packages (e.g. Christmas promo) */}
      {gifts.length > 0 && (
        <section className="pt-10">
          <Container>
            {gifts.slice(0, 2).map((g) => (
              <div key={g.id} className="mb-4 grid overflow-hidden rounded-3xl border-2 border-[#d4a017] bg-gradient-to-br from-[#5a0f0f] via-[#3a0808] to-[#111111] text-[#f5e6b8] shadow-[0_12px_30px_rgba(90,15,15,0.35)] sm:grid-cols-2">
                <Link href={`/classic/p/${g.id}`} className="block aspect-[4/3.6] sm:aspect-auto">
                  <ImageSlot src={g.photos[0]?.url} alt={g.name} label="Package photo" rounded="rounded-none" priority />
                </Link>
                <div className="flex flex-col justify-center gap-4 p-6 sm:p-8">
                  <Eyebrow light>🎄 Special offer</Eyebrow>
                  <h2 className="font-classic text-center text-3xl font-semibold text-white sm:text-left sm:text-4xl">{g.name}</h2>
                  {g.description && <p className="text-sm leading-6 text-[#f5e6b8]/90">{g.description.split("\n")[0]}</p>}
                  {Object.keys(g.optionPrices).length > 0 && (
                    <>
                      <p className="text-center text-xs font-semibold text-[#f3c64b] sm:text-left">Tap a package to order on WhatsApp:</p>
                      <PackageWhatsAppList name={g.name} prices={g.optionPrices} light />
                    </>
                  )}
                  <Link href={`/classic/p/${g.id}`} className={`${shopButtonGold} self-center sm:self-start`}>
                    Or order and pay online
                  </Link>
                  <p className="text-center text-[11px] text-[#f5e6b8]/70 sm:text-left">Delivered anywhere in Ghana. Call or WhatsApp 059 757 3842.</p>
                </div>
              </div>
            ))}
          </Container>
        </section>
      )}

      {/* Shop by category */}
      <section id="categories" className="scroll-mt-20 py-14">
        <Container>
          <ClassicHeading eyebrow="Our collections" title={t.text("productsTitle")} text="From Ghana-made slippers and boutique wear to gifts, packaging and bags made just for you." />
          <ul className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
            {sections.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="group relative block aspect-[4/5] overflow-hidden rounded-2xl sm:aspect-[4/3]">
                  <ImageSlot src={look.sections[s.id]?.url} alt={s.label} icon={s.icon} label="Collection photo" className={look.sections[s.id] ? "transition duration-500 group-hover:scale-105" : ""} />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#111111]/85 via-[#111111]/10 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-3 sm:p-4">
                    <p className="font-classic text-lg font-semibold leading-6 text-white sm:text-xl">{s.label}</p>
                    <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#f3c64b]">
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
        <section className="bg-[#ffffff] py-14">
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
      <section id="custom" className="scroll-mt-20 py-14">
        <Container>
          <div className="grid overflow-hidden rounded-3xl bg-[#111111] text-[#f5e6b8] sm:grid-cols-2">
            <div className="aspect-[4/3] sm:aspect-auto">
              <ImageSlot src={look.customBanner?.url} alt="Custom orders by ARUKAH CLASSIC" icon="🎁" label="Custom orders photo" rounded="rounded-none" />
            </div>
            <div className="flex flex-col justify-center gap-4 p-6 sm:p-10">
              <Eyebrow light>Made just for you</Eyebrow>
              <h2 className="font-classic text-center text-3xl font-semibold text-white sm:text-left">Custom gifts, packaging and bags with your name or logo</h2>
              <ol className="flex flex-col gap-3 text-sm">
                {[
                  "Choose a cup, flask, T-shirt, key holder, frame, box or poly bag and send your request.",
                  "We agree the price with you on WhatsApp.",
                  "Pay online with Mobile Money or card. We start work once payment is confirmed.",
                ].map((step, i) => (
                  <li key={step} className="flex gap-3">
                    <span className="font-classic flex h-7 w-7 flex-none items-center justify-center rounded-full border border-[#d4a017] text-sm text-[#f3c64b]">{i + 1}</span>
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

      {/* The owner's gift box packing video until another is chosen in Admin → Shop look. */}
      <PackagingSection video={look.packagingVideo ?? { kind: "file", url: PACKING_VIDEO }} poster={look.packagingVideo ? undefined : PACKING_VIDEO_POSTER} />

      {/* Recent work */}
      <section className="bg-[#0b0b0b] py-14 text-[#f5e6b8]">
        <Container>
          <div className="text-center">
            <Eyebrow light>From our workshop</Eyebrow>
            <h2 className="font-classic mt-2 text-3xl font-semibold text-white sm:text-4xl">Our recent work</h2>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[#f5e6b8]/80">Customised poly bags and packaging boxes, printed for our customers.</p>
          </div>
          <div className="mx-auto mt-8 grid max-w-4xl grid-cols-1 gap-4 sm:grid-cols-5">
            <figure className="overflow-hidden rounded-3xl border border-[#d4a017]/50 sm:col-span-2">
              <video
                src="/branding/classic/works/poly-bags.mp4"
                poster="/branding/classic/works/poly-bags.webp"
                muted
                loop
                autoPlay
                playsInline
                controls
                preload="metadata"
                className="aspect-[9/16] w-full bg-black object-cover"
              />
              <figcaption className="bg-[#111111] px-4 py-3 text-sm">Customised poly bags for a smoothie business</figcaption>
            </figure>
            <figure className="flex flex-col overflow-hidden rounded-3xl border border-[#d4a017]/50 sm:col-span-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/branding/classic/works/packaging-box.webp" alt="ARUKAH CLASSIC packaging box" loading="lazy" className="w-full flex-1 bg-white object-cover" />
              <figcaption className="bg-[#111111] px-4 py-3 text-sm">Branded packaging box</figcaption>
              <div className="flex flex-wrap gap-3 bg-[#111111] px-4 pb-4">
                <a href="#packaging_boxes" className={shopButtonGold}>Order boxes</a>
                <a href="#poly_bags" className="inline-flex items-center justify-center rounded-full border border-[#f3c64b] px-6 py-3 text-sm font-semibold text-[#f3c64b]">Order poly bags</a>
              </div>
            </figure>
          </div>
        </Container>
      </section>

      {/* Every collection */}
      <section className="pb-14">
        <Container>
          {sections.map((s) => (
            <div key={s.id} id={s.id} className="scroll-mt-20 border-t border-[#ebe2c9] pt-10 pb-4 first:border-t-0">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-[#8a6410]">{s.products[0]?.kind === "custom" || ["gift_packages", "cups_flasks", "tshirts", "key_holders", "poly_bags"].includes(s.id) ? "Made for you" : "Ready to buy"}</p>
                  <h2 className="font-classic text-2xl font-semibold text-[#111111] sm:text-3xl">{s.label}</h2>
                  <p className="mt-1 text-sm text-[#5c5546]">{s.blurb}</p>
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
                    href={classicWhatsApp(`Hello ARUKAH CLASSIC, I would like to ask about ${s.label.toLowerCase()}.`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="col-span-2 flex flex-col items-center justify-center gap-2 rounded-2xl border border-[#ebe2c9] bg-[#ffffff] p-5 text-center"
                  >
                    <span className="font-classic text-lg font-semibold text-[#111111]">Looking for {s.label.toLowerCase()}?</span>
                    <span className="text-sm text-[#5c5546]">Ask us what is available today.</span>
                    <span className="mt-1 rounded-full bg-[#25D366] px-4 py-2 text-sm font-semibold text-black">Ask on WhatsApp</span>
                  </a>
                </div>
              )}
            </div>
          ))}
        </Container>
      </section>

      <ShopContact />

      {/* Promise */}
      <section className="bg-[#ffffff] py-14">
        <Container>
          <ClassicHeading eyebrow="Craftsmanship" title={t.text("craftTitle")} text={t.text("craftText")} />
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/classic/order" className={shopButton}>
              Track my order
            </Link>
            <a href={classicWhatsApp("Hello ARUKAH CLASSIC, I have a question.")} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center rounded-full bg-[#25D366] px-6 py-3 text-sm font-semibold text-black">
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
    </>
  );
}
