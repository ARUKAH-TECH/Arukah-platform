import type { Metadata } from "next";
import { ProgrammesSection } from "@/features/programmes/ProgrammesSection";
import { Hero } from "@/components/ui/Hero";
import { Container } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { brands } from "@/config/brands";
import { ProjectsSection } from "@/features/projects/ProjectsSection";
import { GallerySection } from "@/features/gallery/GallerySection";
import { LiteracyPromo } from "@/features/literacy/LiteracyPromo";
import { AnnouncementBar } from "@/features/announcements/AnnouncementBar";
import { AdSlot } from "@/features/ads/AdSlot";
import { AdBanner } from "@/features/ads/AdBanner";
import { zivaPage } from "@/config/pages";
import { getPageText, textReader } from "@/db/pageContent";
import { SharePage } from "@/components/ui/SharePage";
import { whatsappLink } from "@/config/forms";
import { NursingClass } from "@/features/ziva/NursingClass";
import { getPublicProgrammes, registrationState } from "@/db/programmes";
import { FaqSection } from "@/components/ui/FaqSection";

const ZIVA_FAQ = [
  {
    q: "Which classes do you teach?",
    a: "Primary 1 to SHS 3. For Primary and JHS: Maths, Science, English, Creative Arts, Career Technology and R.M.E. For SHS: subjects such as Core Mathematics, Integrated Science, Economics, English, Literature, Geography, GKA and Leatherwork.",
  },
  {
    q: "Who teaches the classes?",
    a: "ZIVA Online and Special Classes was founded by Shepherd Justice Sarpong Oduro, an NTC-licensed Ghanaian teacher with a Bachelor in Basic Education.",
  },
  {
    q: "Is it home tuition or online?",
    a: "Both: home service or online classes, depending on where the learner lives.",
  },
  {
    q: "How do I apply, and how much are the fees?",
    a: "Tap Apply now on WhatsApp and send the learner's class, subjects, home or online, and your town. We reply with the details, including fees.",
  },
];

// Refreshed at most every minute, and immediately after an admin edit.
export const revalidate = 60;

export const metadata: Metadata = {
  title: "ZIVA Online and Special Classes: Admissions Open, Primary 1 to SHS 3",
  description:
    "Admissions open at ZIVA Online and Special Classes by ZIVARUKAH: special teaching for Primary 1 to SHS 3, by home service or online: Maths, Science, English and more for Primary and JHS, and SHS subjects from Core Maths and Integrated Science to Economics, Literature, Geography, GKA and Leatherwork. Plus a free Saturday Zoom class for nursing students.",
  alternates: { canonical: "/ziva" },
  openGraph: { title: "ZIVA Online and Special Classes: Admissions Open, Primary 1 to SHS 3 | ZIVARUKAH", description: "Admissions open at ZIVA Online and Special Classes by ZIVARUKAH: special teaching for Primary 1 to SHS 3, by home service or online: Maths, Science, English and more for Primary and JHS, and SHS subjects from Core Maths and Integrated Science to Economics, Literature, Geography, GKA and Leatherwork. Plus a free Saturday Zoom class for nursing students." },
};

export default async function ZivaPage() {
  // Admin-edited text over the original wording (Admin → Page text).
  const t = textReader(await getPageText(zivaPage));
  // Once a nursing programme is published under Online programmes, this page
  // sends students there (names, codes and messages are handled there).
  const nursingProgramme = (await getPublicProgrammes()).find(
    (p) => /nurs|midwi/i.test(`${p.category} ${p.title}`) && registrationState(p).open,
  );

  return (
    <div data-brand="ziva">
      <AnnouncementBar branch="ziva" />
      <AdBanner branch="ziva" />
      <Hero
        logo={brands.ziva.logo}
        title="ZIVA Special Classes"
        tagline={t.text("heroTagline")}
        primaryCta={{ label: "Apply for admission", href: "#admissions" }}
        secondaryCta={{ label: "🩺 Free nursing class", href: nursingProgramme ? `/programmes/${nursingProgramme.slug}` : "#nursing" }}
      />
      {/* Students Portal for current learners and their parents (21 Dec 2026). */}
      <section className="pt-6">
        <Container>
          <a href="/students" className="mx-auto flex max-w-4xl items-center gap-4 rounded-3xl border-2 border-[#b08a2e] bg-[#0d2a5c] p-5 text-white shadow-md">
            <span className="text-3xl" aria-hidden="true">🎓</span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-bold uppercase tracking-wide text-[#f3d98a]">For our learners and parents</span>
              <span className="block text-lg font-bold">Students Portal: results, reports, tasks and bills</span>
            </span>
            <span className="shrink-0 rounded-full bg-[#b08a2e] px-4 py-2 text-sm font-bold">Sign in</span>
          </a>
        </Container>
      </section>
      <ProgrammesSection branch="ziva" />

      <section id="zec" className="scroll-mt-20 py-10">
        <Container>
          <div className="mx-auto max-w-4xl rounded-3xl border-2 border-brand-primary bg-white p-6 shadow-md sm:p-8 dark:bg-white/5">
            <p className="text-xs font-bold uppercase tracking-wide text-brand-primary-text">New · Online examinations</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight">ZIVA Examination Consult (ZEC)</h2>
            <p className="mt-3 leading-7 text-foreground/80">
              Examinations for JHS learners (B7 to B9), written on a phone or computer. Learners register with only their school name and class, and
              use the ZEC ID they are given as their index number. Answers are typed or chosen on the screen, so no handwriting upload is needed.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <a href="/zec" className="inline-flex items-center justify-center rounded-full bg-brand-primary px-6 py-3 text-sm font-semibold text-brand-on-primary hover:bg-brand-primary-hover">
                Open ZEC: sign in
              </a>
              <a href="/zec/join" className="inline-flex items-center justify-center rounded-full border border-brand-primary-text px-6 py-3 text-sm font-semibold text-brand-primary-text hover:bg-brand-primary hover:text-brand-on-primary">
                Register for ZEC
              </a>
            </div>
          </div>
        </Container>
      </section>

      <div id="learners-work" className="scroll-mt-20">
        <ProjectsSection branch="ziva" eyebrow="Our learners" title="Learners' work and projects" />
      </div>

      <section id="admissions" className="scroll-mt-20 py-16">
        <Container>
          <div className="mx-auto max-w-4xl rounded-3xl border-2 border-brand-primary bg-white p-6 shadow-md sm:p-10 dark:bg-white/5">
            <p className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold uppercase tracking-wide text-emerald-900">
              <span aria-hidden="true">🎓</span> {t.text("admissionsBadge")}
            </p>
            <h2 className="mt-4 text-2xl font-bold tracking-tight sm:text-3xl">{t.text("admissionsTitle")}</h2>
            <p className="mt-3 leading-7 text-foreground/80">{t.text("admissionsText")}</p>

            {[
              { title: "Subjects: Primary 1 to JHS 3", list: t.list("subjects") },
              { title: "Subjects: SHS 1 to SHS 3", list: t.list("shsSubjects") },
            ].map((group) => (
              <div key={group.title}>
                <h3 className="mt-8 text-sm font-semibold uppercase tracking-wide text-brand-primary-text">{group.title}</h3>
                <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {group.list.map((subject) => (
                    <li key={subject} className="flex items-center gap-2 rounded-xl border border-black/10 px-4 py-3 text-sm font-semibold dark:border-white/10">
                      <span aria-hidden="true" className="text-brand-primary-text">✓</span>
                      {subject}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <p className="mt-4 text-sm text-foreground/70">
              {t.text("subjectsNote")}{" "}
              <a
                href={whatsappLink("Hello ZIVA Online and Special Classes, do you teach this subject?\n\nLearner's class: \nSubject: ")}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold underline"
              >
                Ask on WhatsApp
              </a>
            </p>

            <h3 className="mt-8 text-sm font-semibold uppercase tracking-wide text-brand-primary-text">How we teach</h3>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-2xl bg-black/5 p-5 dark:bg-white/10">
                <p className="text-lg font-bold">🏠 {t.text("homeTitle")}</p>
                <p className="mt-1 text-sm leading-6 text-foreground/80">{t.text("homeText")}</p>
              </div>
              <div className="rounded-2xl bg-black/5 p-5 dark:bg-white/10">
                <p className="text-lg font-bold">💻 {t.text("onlineTitle")}</p>
                <p className="mt-1 text-sm leading-6 text-foreground/80">{t.text("onlineText")}</p>
              </div>
            </div>
            <p className="mt-3 text-sm text-foreground/70">Primary 1 to SHS 3 · home or online, depending on your location.</p>

            <div className="mt-8 rounded-2xl bg-amber-50 p-5 dark:bg-white/10">
              <p className="text-sm leading-6 text-foreground/80">{t.text("applyText")}</p>
              <a
                href={whatsappLink(
                  "Hello ZIVA Online and Special Classes, I would like to apply for admission.\n\nLearner's class (P1 to SHS 3): \nSubjects: \nHome or online: \nTown / area: ",
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex items-center justify-center gap-2 rounded-full bg-[#25D366] px-6 py-3 text-sm font-bold text-black hover:opacity-90"
              >
                🎓 Apply now on WhatsApp
              </a>
            </div>
          </div>
        </Container>
      </section>

      {!nursingProgramme && (
      <section id="nursing" className="scroll-mt-20 pb-16">
        <Container>
          <div className="mx-auto max-w-4xl rounded-3xl bg-gradient-to-br from-sky-50 to-emerald-50 p-6 shadow-md sm:p-10 dark:from-white/5 dark:to-white/5">
            <p className="inline-flex items-center gap-2 rounded-full bg-sky-100 px-3 py-1 text-xs font-bold uppercase tracking-wide text-sky-900">
              <span aria-hidden="true">🩺</span> Nursing students only · Free
            </p>
            <h2 className="mt-4 text-2xl font-bold tracking-tight sm:text-3xl">Free online class for nursing students</h2>
            <p className="mt-3 leading-7 text-foreground/80">
              Are you a nursing or midwifery student who needs help with a subject? Join our free Saturday class on Zoom.
            </p>
            <ul className="mt-5 grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
              <li className="rounded-xl bg-white p-4 shadow-sm dark:bg-white/10">
                <span className="block text-xs font-semibold uppercase text-foreground/60">When</span>
                <span className="font-bold">Every Saturday, 3:00pm to 4:00pm</span>
              </li>
              <li className="rounded-xl bg-white p-4 shadow-sm dark:bg-white/10">
                <span className="block text-xs font-semibold uppercase text-foreground/60">Where</span>
                <span className="font-bold">Online on Zoom</span>
              </li>
              <li className="rounded-xl bg-white p-4 shadow-sm dark:bg-white/10">
                <span className="block text-xs font-semibold uppercase text-foreground/60">Cost</span>
                <span className="font-bold">Free for now</span>
              </li>
            </ul>
            <p className="mt-4 text-sm leading-6 text-foreground/80">
              The Zoom link and any time changes are shared in our WhatsApp group. Tell us your school, course and the subject you need help with, then join the group.
            </p>
            <NursingClass />
          </div>
        </Container>
      </section>
      )}


      <FaqSection items={ZIVA_FAQ} />

      <AdSlot branch="ziva" />


      <LiteracyPromo />
      <GallerySection branch="ziva" />
      <SharePage
        path="/ziva"
        title="ZIVA Special Classes"
        message={"🎓 *ZIVA Online and Special Classes: admissions open!*\n\nSpecial teaching from Primary 1 to SHS 3: Maths, Science, English and more, plus SHS subjects like Core Maths, Economics, Literature, Geography, GKA and Leatherwork. Home service or online, depending on your location. Apply here 👇"}
        heading="📣 Share ZIVA Special Classes"
        note="Know a parent or teacher who would like this?"
      />
    </div>
  );
}
