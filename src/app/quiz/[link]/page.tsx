import Link from "next/link";
import { notFound } from "next/navigation";
import { getQuizEventByLink, isQuizOpen } from "@/server/quiz";
import { RegisterForm } from "@/features/quiz/RegisterForm";
import { kindOf, QUIZ_PHONE, quizDate } from "@/features/quiz/shared";

export const dynamic = "force-dynamic";

export default async function QuizRegisterPage({ params }: PageProps<"/quiz/[link]">) {
  const { link } = await params;
  const event = await getQuizEventByLink(link);
  if (!event) notFound();
  const open = isQuizOpen(event);
  const org = kindOf(event.kind).org.toLowerCase();

  return (
    <div className="mx-auto max-w-xl px-4 py-8">
      <p className="text-sm font-bold text-[#8a6108]">ZIVARUKAH VENTURES</p>
      <h1 className="mt-1 text-2xl font-bold text-[#0b1f5c]">{event.name}</h1>
      {(event.event_when || event.venue) && <p className="mt-2 font-semibold">{[event.event_when, event.venue].filter(Boolean).join(" · ")}</p>}
      {open ? (
        <>
          <p className="mt-2">Register your {org} here, then print your acceptance letter for signing and stamping.</p>
          {event.info && <p className="mt-2 whitespace-pre-line">{event.info}</p>}
          {event.fee && <p className="mt-2 text-sm font-semibold">Entry fee: {event.fee}</p>}
          {event.closes_on && <p className="mt-2 text-sm font-semibold">Registration closes on {quizDate(event.closes_on)}.</p>}
          <div className="mt-6">
            <RegisterForm event={{ kind: event.kind, link: event.link_token, towns: event.towns, groups: event.groups, team_size: event.team_size, reserves: event.reserves, photo_medal: event.photo_medal }} />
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
