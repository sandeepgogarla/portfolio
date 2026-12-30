import type { Metadata } from "next";

import { NotFoundMessage } from "@/components/not-found-message";
import { SiteChrome } from "@/components/site-chrome";

export const metadata: Metadata = { title: "Page not found" };

/** For addresses that match nothing at all. Pages that are gone use (site)/not-found.tsx. */
export default function NotFound() {
  return (
    <SiteChrome>
      <NotFoundMessage />
    </SiteChrome>
  );
}
