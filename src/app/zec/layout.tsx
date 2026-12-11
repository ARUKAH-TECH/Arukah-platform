import { DISCLAIMER } from "@/features/zec/policies";
import { ZecWatermark } from "@/features/zec/ZecWatermark";
import { AwardNote } from "@/features/zec/AwardNote";
import { GhanaClock } from "@/features/zec/GhanaClock";
import type { Metadata, Viewport } from "next";
import Image from "next/image";
import Link from "next/link";
import { brands } from "@/config/brands";
import { ZecAppSetup } from "@/features/zec/ZecApp";

export const metadata: Metadata = {
  title: { default: "ZIVA EXAMINATION CONSULT (ZEC)", template: "%s · ZEC" },
  description: "ZIVA EXAMINATION CONSULT: online class tests, mock examinations and BECE practice for JHS learners, by ZIVA Online and Special Classes.",
  robots: { index: false, follow: false },
  manifest: "/zec.webmanifest",
  appleWebApp: { capable: true, title: "ZEC", statusBarStyle: "default" },
  icons: { apple: "/zec-icons/apple-180.png" },
  // Shared links (WhatsApp, Facebook) show the ZIVA logo picture, not the ZIVARUKAH one.
  openGraph: {
    title: "ZIVA EXAMINATION CONSULT (ZEC)",
    description: "JHS learners (B7–B9): write exams on your phone and get marked results, grades and positions. BECE practice by ZIVA Online and Special Classes.",
    siteName: "ZIVA EXAMINATION CONSULT",
    locale: "en_GH",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "ZIVA EXAMINATION CONSULT (ZEC)",
    description: "JHS exams and BECE practice on your phone.",
  },
};

export const viewport: Viewport = { themeColor: "#0b3d91" };

// ZEC has its own bare frame: no website header, footer or chat bubble.
export default function ZecLayout({ children }: LayoutProps<"/zec">) {
  const logo = brands.ziva.logo;
  return (
    <div className="relative flex min-h-full flex-1 flex-col bg-[#f4f7fc] text-foreground dark:bg-zinc-950">
      <ZecWatermark />
      <ZecAppSetup />
      <header className="relative z-10 border-b-[3px] border-[#f2b705] bg-[#0b3d91] text-white">
        <div className="mx-auto flex w-full max-w-3xl items-center gap-3 px-4 py-3">
          <Link href="/zec" className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-white">
              <Image src={logo.src} alt="ZIVA logo" width={38} height={(38 * logo.height) / logo.width} />
            </span>
            <span className="leading-tight">
              <span className="block text-base font-bold tracking-tight">ZIVA EXAMINATION CONSULT</span>
              <span className="block text-xs text-white/75">ZEC · by ZIVA Online and Special Classes</span>
            </span>
          </Link>
          <GhanaClock className="ml-auto hidden text-xs text-white/85 sm:inline" />
        </div>
        <div className="border-t border-white/10 px-4 py-1 text-center text-[11px] text-white/85 sm:hidden">
          <GhanaClock />
        </div>
      </header>
      <AwardNote />
      <main className="relative z-10 mx-auto w-full max-w-3xl flex-1 px-4 py-6">{children}</main>
      <footer className="relative z-10 px-4 py-6 text-center text-xs text-foreground/60">
        <p>ZIVA EXAMINATION CONSULT is part of ZIVA Online and Special Classes, a division of ZIVARUKAH VENTURES (registered business, ORC, Kumasi).</p>
        <p className="mx-auto mt-2 max-w-xl">{DISCLAIMER}</p>
        <p className="mt-2">
          <Link href="/zec/policies" className="underline">
            ZEC policies and rules
          </Link>
          {" · "}
          <Link href="/zec/verify" className="underline">
            Check a certificate
          </Link>
        </p>
        <p className="mt-3 text-sm">
          Built by <strong className="text-foreground/80">ARUKAH TECH</strong> ·{" "}
          <a
            href="https://wa.me/ShepherdJusticeSarpongOduro"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-full bg-[#25D366] px-3 py-1 font-semibold text-white"
          >
            WhatsApp us
          </a>
        </p>
      </footer>
    </div>
  );
}
