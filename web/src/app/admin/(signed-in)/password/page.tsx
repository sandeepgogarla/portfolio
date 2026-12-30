import type { Metadata } from "next";

import { ChangePasswordForm } from "@/components/admin/password-forms";
import { PageTitle } from "@/components/section";
import { readAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Change password" };
export const instant = false; // `loading.tsx` one folder up covers the way here.

export default async function PasswordPage() {
  await readAdmin("/session");
  return (
    <>
      <PageTitle>Change password</PageTitle>
      <div className="mt-10">
        <ChangePasswordForm />
      </div>
    </>
  );
}
