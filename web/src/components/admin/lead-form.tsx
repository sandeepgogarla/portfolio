"use client";

import { saveLead } from "@/app/admin/actions";
import type { Schemas } from "@/lib/api";
import { leadStatuses } from "@/lib/labels";

import { FormError, Select, SubmitButton, TextArea } from "../form";
import { DoneNote } from "./done-note";
import { useSend } from "./use-send";

export function LeadForm({ id, status, notes }: Pick<Schemas["Lead"], "id" | "status" | "notes">) {
  const { state, pending, onSubmit } = useSend(saveLead.bind(null, id));
  return (
    <form onSubmit={onSubmit} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
        <Select
          name="status"
          label="Status"
          defaultValue={status}
          options={Object.entries(leadStatuses).map(([value, label]) => ({ value, label }))}
        />
        <TextArea
          name="notes"
          label="Your notes"
          defaultValue={notes}
          required={false}
          maxLength={5000}
          className="min-h-11!"
          error={state.fields?.notes}
        />
      </div>
      <FormError state={state} />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <SubmitButton busy="Saving" pending={pending}>
          Save
        </SubmitButton>
        <DoneNote>{!pending && state.done}</DoneNote>
      </div>
    </form>
  );
}
