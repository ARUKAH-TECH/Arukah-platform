import type { Metadata } from "next";
import Link from "next/link";
import { PasswordHelpForm } from "@/features/zec/requestForms";
import { Card } from "../Card";

export const metadata: Metadata = { title: "Password help" };

export default function HelpPage() {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold tracking-tight">Lost your password and recovery code?</h1>
      <Card>
        <p className="mb-4 text-sm leading-6 text-foreground/75">
          Send this request. ZIVA will check that the account is yours, then give you a one-time reset code to use on the &quot;Forgot your password?&quot; page.
          Nobody can see your old password.
        </p>
        <PasswordHelpForm />
      </Card>
      <p className="text-center text-sm">
        <Link href="/zec/recover" className="underline">
          I have a reset or recovery code
        </Link>
      </p>
    </div>
  );
}
