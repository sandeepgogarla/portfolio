import type { ReactNode } from "react";

import { SmartLink } from "./smart-link";

/** A titled part of a page, with a link to the rest of it. */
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
    <section className="mt-14 sm:mt-16">
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h2 className="font-semibold">{title}</h2>
        {more && (
          <SmartLink href={more.href} className="link text-[0.9375rem] text-muted">
            {more.label}
          </SmartLink>
        )}
      </div>
      {children}
    </section>
  );
}

export function PageTitle({ children }: { children: ReactNode }) {
  return <h1 className="text-[2rem] leading-[1.15] font-semibold tracking-[-0.03em]">{children}</h1>;
}
