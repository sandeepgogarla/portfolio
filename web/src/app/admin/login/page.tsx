import type { Metadata } from "next";
import Link from "next/link";

import { SignInForm } from "@/components/admin/password-forms";
import { PageTitle } from "@/components/section";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <main className="column grid max-w-80 gap-8 py-24">
      <PageTitle>Sign in</PageTitle>
      <SignInForm />
      <p className="text-[0.9375rem] text-muted">
        <Link href="/" className="link">
          Back to the site
        </Link>
      </p>
    </main>
  );
}
