import type { Metadata } from "next";

import { deleteMessage, moderate } from "@/app/admin/actions";
import { ActionButton, DeleteButton } from "@/components/admin/buttons";
import { Filters } from "@/components/admin/filters";
import { Fresh } from "@/components/admin/fresh";
import { PageTitle } from "@/components/section";
import type { Schemas } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { messageStatuses } from "@/lib/labels";
import { readAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Guestbook" };
export const instant = false; // `loading.tsx` one folder up covers the way here.

const emptyNotes = {
  pending: "No messages are waiting. New ones stay here until you decide.",
  approved: "No messages on the site yet.",
  hidden: "No hidden messages.",
};

export default async function GuestbookPage({ searchParams }: PageProps<"/admin/guestbook">) {
  const { status } = await searchParams;
  const current = status === "approved" || status === "hidden" ? status : "pending";
  const messages = await readAdmin<Schemas["Signature"][]>(`/guestbook?status=${current}`);

  return (
    <Fresh>
      <PageTitle>Guestbook</PageTitle>
      <Filters path="/admin/guestbook" options={messageStatuses} current={current} />
      {messages.length === 0 && <p className="mt-10 text-muted">{emptyNotes[current]}</p>}
      <ul className="mt-10 grid gap-8">
        {messages.map(({ id, name, message, created_at }) => (
          <li key={id}>
            <p className="flex flex-wrap items-baseline justify-between gap-x-6">
              <span className="font-medium wrap-anywhere">{name}</span>
              <time dateTime={created_at} className="text-[0.9375rem] text-muted">
                {formatDate(created_at.slice(0, 10))}
              </time>
            </p>
            <p className="wrap-anywhere whitespace-pre-line">{message}</p>
            <div className="mt-2 flex flex-wrap items-start gap-x-5 gap-y-2 text-[0.9375rem]">
              {current !== "approved" && (
                <ActionButton action={moderate.bind(null, id, "approved")}>Put on the site</ActionButton>
              )}
              {current !== "hidden" && (
                <ActionButton action={moderate.bind(null, id, "hidden")}>Hide</ActionButton>
              )}
              <DeleteButton action={deleteMessage.bind(null, id)} what="this message" />
            </div>
          </li>
        ))}
      </ul>
    </Fresh>
  );
}
