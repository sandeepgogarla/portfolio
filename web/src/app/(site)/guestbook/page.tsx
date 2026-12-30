import type { Metadata } from "next";

import { GuestbookForm } from "@/components/guestbook-form";
import { PageTitle, Section } from "@/components/section";
import { getGuestbook, getSite } from "@/lib/content";
import { formatDate } from "@/lib/format";
import { describe } from "@/lib/metadata";

export async function generateMetadata(): Promise<Metadata> {
  const { profile } = await getSite();
  return describe({
    title: "Guestbook",
    description: `Leave a message for ${profile.name}.`,
    path: "/guestbook",
  });
}

export default async function GuestbookPage() {
  const entries = await getGuestbook();
  return (
    <>
      <PageTitle>Guestbook</PageTitle>
      <p className="mt-4 text-muted">Say hello, tell me what you are making, or leave a kind word.</p>
      <div className="mt-8">
        {entries ? (
          <GuestbookForm />
        ) : (
          <p className="text-muted">The guestbook opens as soon as this site has a database to keep it in.</p>
        )}
      </div>
      {entries && (
        <Section title="Messages">
          {entries.length > 0 ? (
            <ul className="grid gap-y-5">
              {entries.map(({ id, name, message, day }) => (
                <li key={id}>
                  <p className="flex flex-wrap items-baseline justify-between gap-x-6">
                    <span className="font-medium wrap-anywhere">{name}</span>
                    <time dateTime={day} className="text-[0.9375rem] text-muted">
                      {formatDate(day)}
                    </time>
                  </p>
                  <p className="wrap-anywhere whitespace-pre-line">{message}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted">No messages yet. Yours can be the first.</p>
          )}
        </Section>
      )}
    </>
  );
}
