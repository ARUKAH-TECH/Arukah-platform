import Link from "next/link";
import { notFound } from "next/navigation";
import { getQuizSettings, isQuizOpen } from "@/server/quiz";
import { RegisterForm } from "@/features/quiz/RegisterForm";
import { QUIZ_NAME, QUIZ_PHONE, quizDate } from "@/features/quiz/shared";

export const dynamic = "force-dynamic";

export default async function QuizRegisterPage({ params }: PageProps<"/quiz/[link]">) {
  const { link } = await params;
  const settings = await getQuizSettings();
  if (!settings || link !== settings.link_token) notFound();
  const open = isQuizOpen(settings);

  return (
    <div className="mx-auto max-w-xl px-4 py-8">
      <p className="text-sm font-bold text-[#8a6108]">ZIVARUKAH VENTURES</p>
      <h1 className="mt-1 text-2xl font-bold text-[#0b1f5c]">{QUIZ_NAME}</h1>
      {(settings.event_when || settings.venue) && <p className="mt-2 font-semibold">{[settings.event_when, settings.venue].filter(Boolean).join(" · ")}</p>}
      {open ? (
        <>
          <p className="mt-2">Register your school here, then print your acceptance letter for signing and stamping.</p>
          {settings.closes_on && <p className="mt-2 text-sm font-semibold">Registration closes on {quizDate(settings.closes_on)}.</p>}
          <div className="mt-6">
            <RegisterForm link={settings.link_token} towns={settings.towns} />
          </div>
        </>
      ) : (
        <div className="mt-6 rounded-2xl border border-black/10 bg-white p-5">
          <p className="font-bold">Registration is closed.</p>
          <p className="mt-1">For help, call or WhatsApp {QUIZ_PHONE}.</p>
          <Link href="/" className="mt-4 inline-block rounded-full bg-[#0b1f5c] px-5 py-2.5 font-bold text-white">
            Visit our website
          </Link>
        </div>
      )}
    </div>
  );
}
