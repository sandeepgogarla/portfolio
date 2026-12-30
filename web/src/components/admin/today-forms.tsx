"use client";

import { useEffect, useRef } from "react";

import { addToLog, saveNumbers } from "@/app/admin/actions";
import type { Schemas } from "@/lib/api";
import type { FormState } from "@/lib/form-state";
import { formatAmount, formatDate } from "@/lib/format";

import { FormError, SubmitButton, TextField } from "../form";
import { useToday } from "../standing";
import { DoneNote } from "./done-note";
import { useSend } from "./use-send";

/** Empties a form once what was in it has been saved. */
function useEmptyWhenDone(state: FormState) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.done) form.current?.reset();
  }, [state]);
  return form;
}

export function LogForm() {
  const { state, pending, onSubmit } = useSend(addToLog);
  const form = useEmptyWhenDone(state);
  const today = useToday();
  return (
    <form ref={form} onSubmit={onSubmit} className="grid gap-5">
      <TextField name="title" label="What happened" maxLength={300} error={state.fields?.title} />
      <div className="grid gap-5 sm:grid-cols-[2fr_1fr]">
        <TextField name="url" label="Link" optional error={state.fields?.url} />
        <TextField name="day" type="date" label="Day" defaultValue={today ?? ""} error={state.fields?.day} />
      </div>
      <FormError state={state} />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <SubmitButton busy="Adding" pending={pending}>
          Add to the log
        </SubmitButton>
        <DoneNote>{state.done}</DoneNote>
      </div>
    </form>
  );
}

type Metric = Schemas["Overview"]["metrics"][number];

const latest = (metric: Metric) =>
  metric.day && metric.value !== null
    ? `${formatAmount(metric.value, metric)} on ${formatDate(metric.day)}`
    : "No value yet";

export function NumbersForm({ metrics }: { metrics: Metric[] }) {
  const { state, pending, onSubmit } = useSend(saveNumbers);
  const form = useEmptyWhenDone(state);
  const today = useToday();
  return (
    <form ref={form} onSubmit={onSubmit} className="grid gap-5">
      <div className="grid gap-5 sm:grid-cols-2">
        {metrics.map((metric) => (
          <TextField
            key={metric.id}
            name={`number-${metric.id}`}
            label={metric.label}
            hint={latest(metric)}
            inputMode="decimal"
            autoComplete="off"
            required={false}
            error={state.fields?.[`number-${metric.id}`]}
          />
        ))}
        <TextField
          name="day"
          type="date"
          label="Day"
          hint="Saving again for the same day replaces it."
          defaultValue={today ?? ""}
          error={state.fields?.day}
        />
      </div>
      <FormError state={state} />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <SubmitButton busy="Saving" pending={pending}>
          Save numbers
        </SubmitButton>
        <DoneNote>{state.done}</DoneNote>
      </div>
    </form>
  );
}
