import type { Metadata } from "next";

import { saveProfile } from "@/app/admin/actions";
import { EditForm } from "@/components/admin/edit-form";
import { Fresh } from "@/components/admin/fresh";
import { PageTitle } from "@/components/section";
import type { Schemas } from "@/lib/api";
import { profileFields } from "@/lib/collections";
import { readAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Profile" };
export const instant = false; // `loading.tsx` one folder up covers the way here.

export default async function ProfilePage() {
  const profile = await readAdmin<Schemas["Profile"]>("/profile");
  return (
    <Fresh>
      <PageTitle>Profile</PageTitle>
      <div className="mt-10">
        <EditForm fields={profileFields} item={profile} action={saveProfile} button="Save profile" page="/" />
      </div>
    </Fresh>
  );
}
