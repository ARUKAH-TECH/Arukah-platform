import { Playfair_Display } from "next/font/google";
import { ShopBottomNav } from "@/features/shop/ShopBottomNav";

// ARUKAH CLASSIC has its own classic look: an elegant serif for headings,
// warm cream background, espresso brown and gold. Light theme only, so the
// colours stay the same on every phone.
const classicSerif = Playfair_Display({
  variable: "--font-classic",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
});

export default function ClassicLayout({ children }: LayoutProps<"/classic">) {
  return (
    <div data-brand="footwear" className={`${classicSerif.variable} classic-shop flex flex-1 flex-col bg-[#faf7f0] text-[#111111]`}>
      {children}
      <ShopBottomNav />
    </div>
  );
}
