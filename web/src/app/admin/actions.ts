"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";

import { callApi, type Problem, type Schemas } from "@/lib/api";
import { collections, isCollection, profileFields, readForm } from "@/lib/collections";
import { CONTENT, GUESTBOOK } from "@/lib/content";
import { failed, type FormState, textOf } from "@/lib/form-state";
import { formatDate } from "@/lib/format";
import { publish } from "@/lib/publish";
import { callAdmin, startSession } from "@/lib/session";
import { getVisitor } from "@/lib/visitor";

// Anyone can send a request to these functions, signed in or not. Each one goes through callAdmin(),
// and the API refuses whatever comes without a good session.

const DAY = /^\d{4}-\d{2}-\d{2}$/;

const wrong = (problem: Problem): FormState => ({
  error:
    problem.fields.form ??
    (Object.keys(problem.fields).length > 0 ? "Something above needs another look." : problem.message),
  fields: problem.fields,
});

// ─── Signing in ──────────────────────────────────────────────────────────────────

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const result = await callApi<Schemas["Session"]>("/v1/admin/session", {
    method: "POST",
    visitor: await getVisitor(),
    body: { password: String(form.get("password") ?? "") },
  });
  if (!result.ok) {
    const { problem } = result;
    if (problem.code === "NOT_CONFIGURED") {
      return { error: "There is no database yet, so there is nothing to sign in to. The README shows how to add one." };
    }
    return problem.fields.password ? { fields: problem.fields } : failed(problem, form);
  }
  await startSession(result.data);
  redirect("/admin");
}

export async function changePassword(_: FormState, form: FormData): Promise<FormState> {
  const password = String(form.get("password") ?? "");
  const new_password = String(form.get("new_password") ?? "");
  const visitor = await getVisitor();
  const result = await callAdmin("/password", { method: "PUT", visitor, body: { password, new_password } });
  if (!result.ok) return wrong(result.problem);

  // That ended every session, this one included. Start a new one here, and only here.
  const session = await callApi<Schemas["Session"]>("/v1/admin/session", {
    method: "POST",
    visitor,
    body: { password: new_password },
  });
  if (!session.ok) redirect("/admin/login");
  await startSession(session.data);
  return { done: "Password changed. Every other device was signed out." };
}

// ─── Content ─────────────────────────────────────────────────────────────────────

export async function saveItem(
  name: string,
  id: number | null,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  if (!isCollection(name) || !(id === null || Number.isSafeInteger(id))) return { error: "This does not exist." };
  const result = await callAdmin<Schemas["Saved"]>(id === null ? `/${name}` : `/${name}/${id}`, {
    method: id === null ? "POST" : "PUT",
    body: readForm(collections[name].fields, form),
  });
  if (!result.ok) return wrong(result.problem);
  publish(CONTENT);
  if (id === null) redirect(name === "metrics" ? `/admin/metrics/${result.data.id}` : `/admin/${name}`);
  return { done: "Saved" };
}

export async function deleteItem(name: string, id: number): Promise<FormState> {
  if (!isCollection(name) || !Number.isSafeInteger(id)) return { error: "This does not exist." };
  const result = await callAdmin(`/${name}/${id}`, { method: "DELETE" });
  if (!result.ok) return wrong(result.problem);
  publish(CONTENT);
  redirect(`/admin/${name}`);
}

export async function saveProfile(_: FormState, form: FormData): Promise<FormState> {
  const result = await callAdmin("/profile", { method: "PUT", body: readForm(profileFields, form) });
  if (!result.ok) return wrong(result.problem);
  publish(CONTENT);
  return { done: "Saved" };
}

export async function addToLog(_: FormState, form: FormData): Promise<FormState> {
  const body = { ...readForm(collections.log.fields, form), is_public: true };
  const result = await callAdmin("/log", { method: "POST", body });
  if (!result.ok) return { ...wrong(result.problem), values: { title: textOf(form, "title") } };
  publish(CONTENT);
  return { done: "Added to the log" };
}

// ─── Numbers ─────────────────────────────────────────────────────────────────────

/** Several numbers for one day. The ones left empty stay as they are. */
export async function saveNumbers(_: FormState, form: FormData): Promise<FormState> {
  const day = textOf(form, "day");
  if (!DAY.test(day)) return { fields: { day: "Pick a day." } };

  const filled = [...form.keys()]
    .filter((name) => /^number-\d+$/.test(name) && textOf(form, name) !== "")
    .map((name) => ({ name, id: name.slice("number-".length), value: textOf(form, name) }));
  if (filled.length === 0) return { error: "Fill in at least one number." };

  const problems = await Promise.all(
    filled.map(async ({ name, id, value }) => {
      const result = await callAdmin(`/metrics/${id}/points/${day}`, { method: "PUT", body: { value } });
      return result.ok ? null : { name, problem: result.problem };
    }),
  );
  publish(CONTENT);

  const failures = problems.filter((problem) => problem !== null);
  if (failures.length === 0) return { done: `Saved for ${formatDate(day)}` };
  return {
    error: failures.length < filled.length ? "The others were saved." : undefined,
    fields: Object.fromEntries(
      failures.map(({ name, problem }) => [name, problem.fields.value ?? problem.message]),
    ),
  };
}

export async function deletePoint(metric: number, day: string): Promise<FormState> {
  if (!Number.isSafeInteger(metric) || !DAY.test(day)) return { error: "This does not exist." };
  const result = await callAdmin(`/metrics/${metric}/points/${day}`, { method: "DELETE" });
  if (!result.ok) return wrong(result.problem);
  publish(CONTENT);
  return {};
}

// ─── What visitors sent ──────────────────────────────────────────────────────────

export async function saveLead(id: number, _: FormState, form: FormData): Promise<FormState> {
  if (!Number.isSafeInteger(id)) return { error: "This does not exist." };
  const result = await callAdmin(`/leads/${id}`, {
    method: "PATCH",
    body: { status: textOf(form, "status"), notes: textOf(form, "notes") },
  });
  if (!result.ok) return wrong(result.problem);
  refresh();
  return { done: "Saved" };
}

export async function deleteLead(id: number): Promise<FormState> {
  if (!Number.isSafeInteger(id)) return { error: "This does not exist." };
  const result = await callAdmin(`/leads/${id}`, { method: "DELETE" });
  if (!result.ok) return wrong(result.problem);
  refresh();
  return {};
}

export async function moderate(id: number, status: Schemas["Signature"]["status"]): Promise<FormState> {
  if (!Number.isSafeInteger(id)) return { error: "This does not exist." };
  const result = await callAdmin(`/guestbook/${id}`, { method: "PATCH", body: { status } });
  if (!result.ok) return wrong(result.problem);
  publish(GUESTBOOK);
  return {};
}

export async function deleteMessage(id: number): Promise<FormState> {
  if (!Number.isSafeInteger(id)) return { error: "This does not exist." };
  const result = await callAdmin(`/guestbook/${id}`, { method: "DELETE" });
  if (!result.ok) return wrong(result.problem);
  publish(GUESTBOOK);
  return {};
}
