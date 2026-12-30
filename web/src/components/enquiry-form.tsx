"use client";

import { useActionState } from "react";

import { sendEnquiry } from "@/app/actions";
import { budgets } from "@/lib/labels";

import { FormDone, FormError, HiddenFields, Select, SubmitButton, TextArea, TextField } from "./form";

export function EnquiryForm({ services }: { services: string[] }) {
  const [state, action] = useActionState(sendEnquiry, {});
  const { done, fields, values } = state;

  if (done) {
    return (
      <FormDone>
        <p className="font-medium">Enquiry sent</p>
        <p className="text-muted">Thank you. I will write back to {done}.</p>
      </FormDone>
    );
  }

  return (
    <form action={action} className="grid gap-5">
      <HiddenFields withSource />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          name="name"
          label="Your name"
          autoComplete="name"
          maxLength={120}
          defaultValue={values?.name}
          error={fields?.name}
        />
        <TextField
          name="email"
          type="email"
          label="Your email"
          autoComplete="email"
          maxLength={254}
          defaultValue={values?.email}
          error={fields?.email}
        />
        <Select
          name="need"
          label="What you need"
          defaultValue={values?.need ?? ""}
          error={fields?.need}
          options={[
            { value: "", label: "Choose one" },
            ...[...services, "Something else"].map((title) => ({ value: title.slice(0, 120), label: title })),
          ]}
          optional
        />
        <Select
          name="budget"
          label="Budget"
          defaultValue={values?.budget ?? ""}
          error={fields?.budget}
          options={Object.entries(budgets).map(([value, label]) => ({ value, label }))}
          optional
        />
      </div>
      <TextArea
        name="message"
        label="Your project"
        hint="What you have now, what you want instead, and when you need it."
        maxLength={5000}
        defaultValue={values?.message}
        error={fields?.message}
      />
      <FormError state={state} />
      <div>
        <SubmitButton busy="Sending your enquiry">Send enquiry</SubmitButton>
      </div>
    </form>
  );
}
