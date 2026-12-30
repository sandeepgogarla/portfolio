"use client";

import { PageTitle } from "@/components/section";

export default function PageError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <>
      <PageTitle>This page did not load</PageTitle>
      <p className="mt-4 text-muted">
        The server had a problem and has written down what it was. Trying again often helps.
      </p>
      <button type="button" onClick={() => retry()} className="button mt-6">
        Try again
      </button>
    </>
  );
}
