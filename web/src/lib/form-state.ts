import type { Problem } from "./api";

/** What a form knows after it was sent. `values` puts back what somebody typed when something is wrong. */
export type FormState = {
  done?: string;
  error?: string;
  fields?: Record<string, string>;
  values?: Record<string, string>;
};

export const textOf = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
};

/** Every text in a form, by name. React adds fields of its own, which start with "$". */
export const valuesOf = (form: FormData) =>
  Object.fromEntries(
    [...form].filter((entry): entry is [string, string] => {
      const [name, value] = entry;
      return typeof value === "string" && !name.startsWith("$");
    }),
  );

export function failed(problem: Problem, form: FormData): FormState {
  const hasFields = Object.keys(problem.fields).length > 0;
  return {
    error: hasFields ? "Something above needs another look." : problem.message,
    fields: problem.fields,
    values: valuesOf(form),
  };
}
