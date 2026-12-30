"use client";

import "./globals.css";

import { PageError } from "@/components/page-error";

/** The last resort, for when even the layout around the pages fails. */
export default function GlobalError(props: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body>
        <title>This page did not load</title>
        <main className="column py-24">
          <PageError {...props} />
        </main>
      </body>
    </html>
  );
}
