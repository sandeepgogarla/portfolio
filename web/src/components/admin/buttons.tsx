"use client";

import { useActionState } from "react";

import type { FormState } from "@/lib/form-state";

import { FormError } from "../form";

type Action = () => Promise<FormState>;

/** One press, one change. */
export function ActionButton({ action, children }: { action: Action; children: string }) {
  const [state, send, pending] = useActionState(action, {});
  return (
    <form action={send}>
      <button type="submit" disabled={pending} className="link cursor-pointer disabled:text-muted">
        {children}
      </button>
      <FormError state={state} />
    </form>
  );
}

/** Asks first, because nothing brings it back. */
export function DeleteButton({ action, what }: { action: Action; what: string }) {
  const [state, send, pending] = useActionState(action, {});
  return (
    <details className="group">
      <summary className="link w-fit cursor-pointer list-none text-muted group-open:text-ink [&::-webkit-details-marker]:hidden">
        Delete
      </summary>
      <form action={send} className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="submit" disabled={pending} className="button">
          Delete {what}
        </button>
        <span className="text-muted">You cannot undo this.</span>
        <FormError state={state} />
      </form>
    </details>
  );
}
