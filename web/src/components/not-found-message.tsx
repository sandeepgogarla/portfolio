import Link from "next/link";

import { PageTitle } from "./section";

export function NotFoundMessage() {
  return (
    <>
      <PageTitle>There is no page here</PageTitle>
      <p className="mt-4 text-muted">
        The address may have a typo, or the page has moved. Everything I have made is on the{" "}
        <Link href="/work" className="link text-ink">
          work
        </Link>{" "}
        and{" "}
        <Link href="/writing" className="link text-ink">
          writing
        </Link>{" "}
        pages.
      </p>
    </>
  );
}
