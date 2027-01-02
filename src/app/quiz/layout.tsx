import type { Metadata } from "next";

// Private pages: reached only from the link in an invitation letter. Kept out of search
// engines here, and deliberately not named in robots.ts, which anyone can read.
export const metadata: Metadata = {
  title: "Competition registration",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function QuizLayout({ children }: LayoutProps<"/quiz">) {
  return <main className="flex-1 bg-[#f6f7fb] text-black print:bg-white">{children}</main>;
}
