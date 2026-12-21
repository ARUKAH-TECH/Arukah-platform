import type { Metadata } from "next";
import { Playfair_Display } from "next/font/google";

// ZIVA Special Classes Students Portal: navy, gold and cream, like the report card.
const classicSerif = Playfair_Display({
  variable: "--font-classic",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Students Portal", template: "%s · ZIVA Students Portal" },
  robots: { index: false, follow: false },
};

export default function StudentsLayout({ children }: LayoutProps<"/students">) {
  return (
    <div data-brand="ziva" className={`${classicSerif.variable} flex flex-1 flex-col bg-[#f4f8fd] text-[#0f172a] [color-scheme:light]`}>
      {children}
    </div>
  );
}
