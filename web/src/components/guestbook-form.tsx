"use client";

import { useActionState } from "react";

import { signGuestbook } from "@/app/actions";

import { FormDone, FormError, HiddenFields, SubmitButton, TextArea, TextField } from "./form";

export function GuestbookForm() {
  const [state, action] = useActionState(signGuestbook, {});
  const { done, fields, values } = state;

  if (done) {
    return (
      <FormDone>
        <p className="font-medium">Thank you, {done}</p>
        <p className="text-muted">Your message appears here once I have read it.</p>
      </FormDone>
    );
  }

  return (
    <form action={action} className="grid gap-5">
      <HiddenFields />
      <TextField
        name="name"
        label="Your name"
        autoComplete="name"
        maxLength={60}
        defaultValue={values?.name}
        error={fields?.name}
      />
      <TextArea
        name="message"
        label="Your message"
        hint="280 characters at most."
        maxLength={280}
        style={{ minHeight: "5rem" }}
        defaultValue={values?.message}
        error={fields?.message}
      />
      <FormError state={state} />
      <div>
        <SubmitButton busy="Signing the guestbook">Sign the guestbook</SubmitButton>
      </div>
    </form>
  );
}
