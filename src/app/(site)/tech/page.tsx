import type { Metadata } from "next";
import Image from "next/image";
import { ProgrammesSection } from "@/features/programmes/ProgrammesSection";
import { Container } from "@/components/ui/Container";
import { brands } from "@/config/brands";
import { ProjectsSection } from "@/features/projects/ProjectsSection";
import { GallerySection } from "@/features/gallery/GallerySection";
import { AnnouncementBar } from "@/features/announcements/AnnouncementBar";
import { AdSlot } from "@/features/ads/AdSlot";
import { AdBanner } from "@/features/ads/AdBanner";
import { techPage } from "@/config/pages";
import { getPageText, textReader } from "@/db/pageContent";
import { SharePage } from "@/components/ui/SharePage";
import { CompletedWork } from "@/features/portfolio/CompletedWork";
import { JsonLd } from "@/components/seo/JsonLd";
import { TECH_MOVING_ITEMS, TECH_NAME, TECH_PHONE_DISPLAY, TECH_PHONE_TEL, TECH_SERVICES, techWhatsApp } from "@/config/tech";
import { ClassicHeading, Eyebrow, shopButtonGold } from "@/features/shop/ui";

const STEPS = [
  { title: "Tell us what you need", text: "Message us on WhatsApp or call: what the website, system or app is for and what it should do." },
  { title: "Agree on the plan and price", text: "We suggest the pages and features, then agree the price and timeline with you before work starts." },
  { title: "Review a preview", text: "You see and test a working preview, and ask for changes before anything goes live." },
  { title: "Go live", text: "We publish it on your web address and show you how to use it." },
];

const TECH_FAQ = [
  {
    q: "How much does a website or management system cost?",
    a: "It depends on the pages and features you need. Tell us what you want on WhatsApp or call us, and we will give you a clear price before any work starts.",
  },
  {
    q: "Do you build church management systems?",
    a: "Yes. We built a church management system and a website for Bethel Inspiration Foundation. You can see them under Our work on this page.",
  },
  {
    q: "Do you only work in Kumasi?",
    a: "We are based in the Ashanti Region, and websites and systems can be planned and reviewed online, so we can work with churches, schools and businesses anywhere in Ghana.",
  },
  {
    q: "Will it work on my customers' phones?",
    a: "Yes. Everything we build is made for phones first, including older phones and slow internet.",
  },
];

// Refreshed at most every minute, and immediately after an admin edit.
export const revalidate = 60;

const DESCRIPTION =
  "ARUKAH TECH builds websites, online shops, apps and management systems for churches, schools and businesses in Ghana. Ask for a price on WhatsApp or call 059 757 3842.";

export const metadata: Metadata = {
  title: { absolute: "Websites, Apps & Management Systems in Ghana | ARUKAH TECH" },
  description: DESCRIPTION,
  alternates: { canonical: "/tech" },
  openGraph: { title: "Websites, Apps & Management Systems in Ghana | ARUKAH TECH", description: DESCRIPTION },
};

function MovingServices() {
  const row = (hidden: boolean) => (
    <ul className="flex shrink-0 items-center gap-6 pr-6" aria-hidden={hidden || undefined}>
      {TECH_MOVING_ITEMS.map((item) => (
        <li key={item} className="flex items-center gap-6 whitespace-nowrap">
          <span className="font-classic text-lg font-semibold text-[#f5e6b8] sm:text-xl">{item}</span>
          <span className="text-sm text-[#d4a017]" aria-hidden="true">◆</span>
        </li>
      ))}
    </ul>
  );
  return (
    <div className="overflow-hidden border-y border-[#d4a017]/60 bg-[#0b0b0b] py-3" aria-label="What we build">
      <div className="classic-marquee flex w-max">
        {row(false)}
        {row(true)}
      </div>
    </div>
  );
}

export default async function TechPage() {
  // Admin-edited text over the original wording (Admin → Page text).
  const t = textReader(await getPageText(techPage));
  const logo = brands.tech.logo;

  return (
    <>
      <AnnouncementBar branch="tech" />
      <AdBanner branch="tech" />

      {/* Promo strip */}
      <div className="border-b border-[#d4a017]/60 bg-[#0b0b0b] text-[#f5e6b8]">
        <Container>
          <p className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 py-2 text-center text-[11px] font-medium uppercase tracking-[0.18em]">
            <span>Websites, apps and systems</span>
            <span className="text-[#d4a017]" aria-hidden="true">◆</span>
            <span>Anywhere in Ghana</span>
            <span className="text-[#d4a017]" aria-hidden="true">◆</span>
            <a href={TECH_PHONE_TEL} className="text-[#f3c64b] underline-offset-2 hover:underline">
              Call {TECH_PHONE_DISPLAY}
            </a>
          </p>
        </Container>
      </div>

      {/* Hero banner */}
      <section className="relative overflow-hidden bg-[#111111]">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_30%,#4a3a0e_0%,#1c1a14_45%,#0b0b0b_80%)]" />
        <Container>
          <div className="relative flex min-h-[440px] flex-col items-center justify-end gap-5 pb-12 pt-14 text-center sm:min-h-[500px]">
            {/* The logo has dark lettering, so it sits on a cream badge with a gold ring. */}
            <span className="flex h-44 w-44 items-center justify-center rounded-full bg-[radial-gradient(circle,#fffaf0_0%,#f5e6b8_70%)] p-3 shadow-[0_10px_30px_rgba(0,0,0,0.6)] ring-4 ring-[#d4a017] sm:h-52 sm:w-52">
              <Image src={logo.src} alt={`${TECH_NAME} logo`} width={200} height={200} priority className="h-auto w-full" />
            </span>
            <Eyebrow light>{TECH_NAME}</Eyebrow>
            <h1 className="font-classic max-w-2xl text-4xl font-semibold leading-tight text-white sm:text-6xl">Websites, apps and systems that work</h1>
            <p className="max-w-xl text-sm leading-6 text-[#f5e6b8] sm:text-base">{t.text("heroTagline")}</p>
            <div className="flex flex-wrap justify-center gap-3">
              <a href="#services" className={shopButtonGold}>
                See our services
              </a>
              <a
                href={techWhatsApp("Hello ARUKAH TECH, I would like a quote. Here is what I need: ")}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center rounded-full border border-[#f5e6b8] px-6 py-3 text-sm font-semibold tracking-wide text-[#f5e6b8] hover:bg-white/10"
              >
                Get a quote
              </a>
            </div>
          </div>
        </Container>
      </section>

      <MovingServices />

      <ProgrammesSection branch="tech" />

      {/* Services: each one asks for a price on WhatsApp or by phone */}
      <section id="services" className="scroll-mt-20 py-14">
        <Container>
          <ClassicHeading eyebrow="What we build" title={t.text("servicesTitle")} text="Tap WhatsApp or Call on any service. We agree the price with you before work starts." />
          <ul className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {TECH_SERVICES.map((s) => (
              <li key={s.title} className="flex flex-col rounded-2xl border border-[#ebe2c9] bg-[#ffffff] p-5 shadow-[0_1px_2px_rgba(17,17,17,0.06)]">
                <div className="flex items-start gap-3">
                  <span className="flex h-12 w-12 flex-none items-center justify-center rounded-full bg-[#111111] text-2xl ring-2 ring-[#d4a017]" aria-hidden="true">
                    {s.icon}
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-classic text-lg font-semibold leading-6 text-[#111111]">{s.title}</h3>
                    <p className="mt-1 text-sm leading-5 text-[#5c5546]">{s.text}</p>
                  </div>
                </div>
                <p className="mt-4 text-center text-xs font-bold uppercase tracking-[0.2em] text-[#8a6410]">Ask for price</p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <a
                    href={techWhatsApp(`Hello ARUKAH TECH, I would like the price for: ${s.title}. Here is what I need: `)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#25D366] px-3 py-2.5 text-sm font-bold text-black"
                  >
                    <span aria-hidden="true">💬</span> WhatsApp
                  </a>
                  <a href={TECH_PHONE_TEL} className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#111111] px-3 py-2.5 text-sm font-bold text-[#f3c64b]">
                    <span aria-hidden="true">📞</span> Call
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </Container>
      </section>

      {/* Our work */}
      <section id="work" className="scroll-mt-20 bg-[#f3ecda] py-14">
        <Container>
          <ClassicHeading eyebrow="Our work" title={t.text("projectsTitle")} text={t.text("projectsText")} />
          <div className="mt-8">
            <CompletedWork />
          </div>
        </Container>
      </section>

      {/* How it works */}
      <section id="how" className="scroll-mt-20 py-14">
        <Container>
          <ClassicHeading eyebrow="How it works" title="From your idea to a working website" />
          <ol className="mx-auto mt-8 grid max-w-5xl grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, i) => (
              <li key={step.title} className="rounded-2xl border border-[#ebe2c9] bg-[#ffffff] p-5 shadow-[0_1px_2px_rgba(17,17,17,0.06)]">
                <p className="font-classic flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-b from-[#f3c64b] to-[#d4a017] text-base font-bold text-[#111111]">{i + 1}</p>
                <h3 className="font-classic mt-3 text-lg font-semibold">{step.title}</h3>
                <p className="mt-1 text-sm leading-6 text-[#5c5546]">{step.text}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      {/* Contact */}
      <section id="contact" className="scroll-mt-20 bg-[#0b0b0b] py-14">
        <div className="mx-auto max-w-3xl px-4">
          <div className="text-center">
            <Eyebrow light>Contact us</Eyebrow>
            <h2 className="font-classic mt-2 text-3xl font-semibold text-white sm:text-4xl">Call or chat with ARUKAH TECH</h2>
            <a href={TECH_PHONE_TEL} className="font-classic mt-3 inline-block text-3xl font-semibold tracking-wide text-[#f3c64b]">
              {TECH_PHONE_DISPLAY}
            </a>
            <p className="mt-1 text-sm text-[#f5e6b8]/80">Websites, systems, apps and questions.</p>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <a href={TECH_PHONE_TEL} className={`${shopButtonGold} gap-2`}>
              <span aria-hidden="true">📞</span> Call us
            </a>
            <a
              href={techWhatsApp("Hello ARUKAH TECH, I would like to start a project. Here is what I need: ")}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[#25D366] px-6 py-3 text-sm font-bold text-black"
            >
              <span aria-hidden="true">💬</span> WhatsApp
            </a>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-20 py-14">
        <Container>
          <JsonLd
            data={{
              "@context": "https://schema.org",
              "@type": "FAQPage",
              mainEntity: TECH_FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
            }}
          />
          <ClassicHeading eyebrow="Questions" title="Common questions" />
          <dl className="mx-auto mt-8 flex max-w-3xl flex-col gap-4">
            {TECH_FAQ.map((f) => (
              <div key={f.q} className="rounded-2xl border border-[#ebe2c9] bg-[#ffffff] p-5 shadow-[0_1px_2px_rgba(17,17,17,0.06)]">
                <dt className="font-classic text-lg font-semibold">{f.q}</dt>
                <dd className="mt-2 text-sm leading-6 text-[#5c5546]">{f.a}</dd>
              </div>
            ))}
          </dl>
        </Container>
      </section>

      <AdSlot branch="tech" />
      <GallerySection branch="tech" />
      <ProjectsSection branch="tech" />
      <SharePage
        path="/tech"
        title="ARUKAH TECH"
        message={"💻 *ARUKAH TECH*\n\nWebsites, apps and management systems for schools, churches and businesses 👇"}
        heading="📣 Share ARUKAH TECH"
      />
    </>
  );
}
