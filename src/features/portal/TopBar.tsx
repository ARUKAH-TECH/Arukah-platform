import Link from "next/link";
import { signOut } from "@/features/portal/actions";

export function TopBar({ name, back }: { name: string; back?: { href: string; label: string } }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-[#e6d9b8] pb-3">
      {back ? (
        <Link href={back.href} className="text-sm font-semibold text-[#0d2a5c]">
          ← {back.label}
        </Link>
      ) : (
        <p className="text-sm text-[#5b5145]">
          Signed in as <span className="font-semibold text-[#0d2a5c]">{name}</span>
        </p>
      )}
      <form action={signOut}>
        <button className="rounded-full border border-[#0d2a5c] px-3 py-1.5 text-xs font-semibold text-[#0d2a5c]">Sign out</button>
      </form>
    </div>
  );
}
