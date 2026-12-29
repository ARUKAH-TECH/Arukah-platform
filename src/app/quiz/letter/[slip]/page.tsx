import Link from "next/link";
import { notFound } from "next/navigation";
import { getQuizSchoolBySlip } from "@/server/quiz";
import { AcceptanceLetter } from "@/features/quiz/AcceptanceLetter";
import { FitToWidth, PrintButton } from "@/features/portal/FitToWidth";
import { QUIZ_PHONE, QUIZ_WHATSAPP, quizNumber } from "@/features/quiz/shared";

export const dynamic = "force-dynamic";

const PRINT_CSS = `@media print { @page { size: A4; margin: 0; } html, body { margin: 0; background: #fff; } .quiz-sheet > div { height: auto !important; } }`;

export default async function QuizLetterPage({ params }: PageProps<"/quiz/letter/[slip]">) {
  const { slip } = await params;
  const school = await getQuizSchoolBySlip(slip);
  if (!school) notFound();
  const site = (process.env.SITE_URL || "https://zivarukah.com").replace(/\/+$/, "");
  const number = quizNumber(school.seq);
  const message = `Hello, this is the signed acceptance letter of ${school.school_name}, ${school.town} (${number}).`;

  return (
    <div className="mx-auto max-w-[826px] px-4 py-6 print:max-w-none print:p-0">
      <style>{PRINT_CSS}</style>
      <div className="mb-5 print:hidden">
        <h1 className="text-2xl font-bold text-[#0b1f5c]">{school.school_name} is registered</h1>
        <p className="mt-1">
          Your number is <b>{number}</b>. {school.letter_received_at ? "We have received your signed letter." : "Three steps are left:"}
        </p>
        {!school.letter_received_at && (
          <ol className="mt-2 list-decimal pl-6">
            <li>Print this letter, or save it as a PDF and print it elsewhere.</li>
            <li>The headteacher signs and stamps it.</li>
            <li>Send a clear photo on WhatsApp to {QUIZ_PHONE}, or give us the printed letter.</li>
          </ol>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <PrintButton />
          <a href={`https://wa.me/${QUIZ_WHATSAPP}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer" className="rounded-full bg-[#25D366] px-5 py-2.5 text-sm font-bold text-black">
            Send signed letter
          </a>
          <Link href="/" className="rounded-full border border-black/25 bg-white px-5 py-2.5 text-sm font-bold">
            Explore our website
          </Link>
        </div>
        <p className="mt-3 text-sm text-black/70">Keep this page&apos;s address so you can open the letter again. For a correction, call {QUIZ_PHONE}.</p>
      </div>
      <div className="quiz-sheet">
        <FitToWidth width={794}>
          <AcceptanceLetter school={school} url={`${site}/quiz/letter/${school.slip_token}`} />
        </FitToWidth>
      </div>
    </div>
  );
}
