"use server";

import { randomUUID } from "node:crypto";

import { after } from "next/server";

import { callApi, type Schemas } from "@/lib/api";
import { failed, type FormState, textOf } from "@/lib/form-state";
import { getVisitor } from "@/lib/visitor";

type Received = Schemas["Received"];

/**
 * The browser makes one id for each form it shows, so sending the same form twice stores it once.
 * Without JavaScript there is no id, and every press of the button counts.
 */
const requestId = (form: FormData) => {
  const id = textOf(form, "request_id");
  return /^[0-9a-f-]{36}$/i.test(id) ? id : randomUUID();
};

/** People never see this field. Something that fills it in is not a person. */
const isRobot = (form: FormData) => textOf(form, "website") !== "";

export async function sendEnquiry(_: FormState, form: FormData): Promise<FormState> {
  const email = textOf(form, "email");
  const sent = { done: email };
  if (isRobot(form)) return sent;

  const result = await callApi<Received>("/v1/leads", {
    method: "POST",
    visitor: await getVisitor(),
    body: {
      request_id: requestId(form),
      name: textOf(form, "name"),
      email,
      need: textOf(form, "need"),
      budget: textOf(form, "budget"),
      message: textOf(form, "message"),
      came_from: textOf(form, "came_from").slice(0, 300),
    },
  });
  if (!result.ok) return failed(result.problem, form);

  // The enquiry is saved. The email about it can take its time, and the daily job tries again if it fails.
  after(() => callApi("/v1/jobs/emails", { method: "POST" }));
  return sent;
}

export async function signGuestbook(_: FormState, form: FormData): Promise<FormState> {
  const name = textOf(form, "name");
  const sent = { done: name };
  if (isRobot(form)) return sent;

  const result = await callApi<Received>("/v1/guestbook", {
    method: "POST",
    visitor: await getVisitor(),
    body: { request_id: requestId(form), name, message: textOf(form, "message") },
  });
  return result.ok ? sent : failed(result.problem, form);
}
