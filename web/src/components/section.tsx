import type { ReactNode } from "react";

import { SmartLink } from "./smart-link";

/** A named part of a page, with a link to the rest of it below. */
export function Section({
  title,
  more,
  children,
}: {
  title: string;
  more?: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <section className="mt-16">
      <h2 className="label mb-5">{title}</h2>
      {children}
      {more && (
        <p className="mt-5 text-sm">
          <SmartLink href={more.href} className="plain-link">
            {more.label}
            <span aria-hidden="true"> →</span>
          </SmartLink>
        </p>
      )}
    </section>
  );
}

/** The title of a page, and a line about it. */
export function PageTitle({ children, note }: { children: ReactNode; note?: ReactNode }) {
  return (
    <>
      <h1 className="text-3xl leading-tight font-bold tracking-[-0.025em]">{children}</h1>
      {note && <p className="mt-1.5 text-muted">{note}</p>}
    </>
  );
}
