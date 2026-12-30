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
      <PageTitle note="Say hello, tell me what you are making, or leave a kind word.">Sign my guestbook</PageTitle>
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
            <ul className="divide-y divide-faint">
              {entries.map(({ id, name, message, day }) => (
                <li key={id} className="py-4 first:pt-0">
                  <p className="wrap-anywhere whitespace-pre-line">
                    <span className="font-semibold">{name}</span>
                    {` — ${message}`}
                  </p>
                  <time dateTime={day} className="mt-1 block text-[0.8125rem] text-muted">
                    {formatDate(day)}
                  </time>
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
