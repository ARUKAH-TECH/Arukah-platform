import { redirect } from "next/navigation";

// Short link for social media: zivarukah.com/join → the ZEC registration page (keeps ?code=…).
export default async function JoinShort({ searchParams }: PageProps<"/join">) {
  const code = (await searchParams).code;
  redirect(typeof code === "string" && code ? `/zec/join?code=${encodeURIComponent(code)}` : "/zec/join");
}
