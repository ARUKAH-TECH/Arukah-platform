import { Playfair_Display } from "next/font/google";
import { TechBottomNav } from "@/features/tech/TechBottomNav";

// ARUKAH TECH uses the same classic black and gold look as ARUKAH CLASSIC:
// an elegant serif for headings, black, gold and cream. Light theme only,
// so the colours stay the same on every phone.
const classicSerif = Playfair_Display({
  variable: "--font-classic",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
});

export default function TechLayout({ children }: LayoutProps<"/tech">) {
  return (
    <div data-brand="tech" className={`${classicSerif.variable} classic-shop flex flex-1 flex-col bg-[#faf7f0] text-[#111111]`}>
      {children}
      <TechBottomNav />
    </div>
  );
}
