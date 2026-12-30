"use client";

import { startTransition, type SubmitEvent, useActionState } from "react";

import type { FormState } from "@/lib/form-state";

/**
 * Sends a form to a server action and leaves it alone otherwise. React would empty the form after
 * each attempt, and nobody should have to type a long post twice.
 */
export function useSend(action: (state: FormState, form: FormData) => Promise<FormState>) {
  const [state, send, pending] = useActionState(action, {});
  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(() => send(form));
  }
  return { state, pending, onSubmit };
}
