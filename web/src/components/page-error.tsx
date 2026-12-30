"use client";

import { PageTitle } from "./section";

export function PageError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <>
      <PageTitle>This page did not load</PageTitle>
      <p className="mt-3 text-muted">
        The server had a problem and has written down what it was. Trying again often helps.
      </p>
      <button type="button" onClick={() => retry()} className="button mt-6">
        Try again
      </button>
    </>
  );
}
