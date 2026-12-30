"use client";

import type { Field, Item } from "@/lib/collections";
import type { FormState } from "@/lib/form-state";

import { Checkbox, FormError, Select, SubmitButton, TextArea, TextField } from "../form";
import { SmartLink } from "../smart-link";
import { useToday } from "../standing";
import { DoneNote } from "./done-note";
import { useSend } from "./use-send";

/** Turns a description from lib/collections.ts into a form. */
export function EditForm({
  fields,
  item,
  action,
  button,
  page,
}: {
  fields: Record<string, Field>;
  item: Item;
  action: (state: FormState, form: FormData) => Promise<FormState>;
  button: string;
  /** Where visitors can see it. */
  page?: string | null;
}) {
  const { state, pending, onSubmit } = useSend(action);
  return (
    <form onSubmit={onSubmit} className="grid gap-5">
      {Object.entries(fields).map(([name, field]) => (
        <Control key={name} name={name} field={field} value={item[name]} error={state.fields?.[name]} />
      ))}
      <FormError state={state} />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <SubmitButton busy="Saving" pending={pending}>
          {button}
        </SubmitButton>
        <DoneNote>
          {state.done && !pending && (
            <>
              {state.done}. {page && <SmartLink href={page}>See it on the site</SmartLink>}
            </>
          )}
        </DoneNote>
      </div>
    </form>
  );
}

function Control({
  name,
  field: { kind, label, hint, required = false, options },
  value,
  error,
}: {
  name: string;
  field: Field;
  value: unknown;
  error?: string;
}) {
  const today = useToday();
  const common = { name, label, hint, error, required };
  const text = value === null || value === undefined ? "" : String(value);

  switch (kind) {
    case "checkbox":
      return <Checkbox {...common} required={false} defaultChecked={value === true} />;
    case "choice":
      return (
        <Select
          {...common}
          defaultValue={text}
          options={Object.entries(options ?? {}).map(([value, label]) => ({ value, label }))}
        />
      );
    case "text":
      return <TextArea {...common} defaultValue={text} />;
    case "markdown":
      return <TextArea {...common} defaultValue={text} spellCheck className="min-h-96 font-mono text-sm" />;
    case "lines":
      return <TextArea {...common} defaultValue={Array.isArray(value) ? value.join("\n") : ""} />;
    case "tags":
      return <TextField {...common} defaultValue={Array.isArray(value) ? value.join(", ") : ""} />;
    case "date":
      // Something that needs a day most likely happened today.
      return <TextField {...common} type="date" defaultValue={text || (required ? (today ?? "") : "")} />;
    case "number":
      return <TextField {...common} inputMode="decimal" autoComplete="off" defaultValue={text} />;
    case "email":
      return <TextField {...common} type="email" defaultValue={text} />;
    case "line":
      return <TextField {...common} defaultValue={text} />;
  }
}
