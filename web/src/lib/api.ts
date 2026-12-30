import "server-only";

import type { components } from "./api-types";

export type Schemas = components["schemas"];

/** `code` never changes its meaning, so code can depend on it. `message` is for people. */
export type Problem = { code: string; message: string; fields: Record<string, string> };

export type Result<T> = { ok: true; data: T } | { ok: false; problem: Problem };

export type Visitor = { address: string; agent: string };

type Options = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  /** The signed-in session, for admin routes. */
  token?: string;
  visitor?: Visitor;
};

const TIMEOUT = 10_000;

const problem = (code: string, message: string): { ok: false; problem: Problem } => ({
  ok: false,
  problem: { code, message, fields: {} },
});

/**
 * Talk to the Python API. It never throws: every way this can go wrong comes back as a `Problem`, so
 * whoever calls it has to decide what happens next.
 */
export async function callApi<T>(path: string, options: Options = {}): Promise<Result<T>> {
  const { method = "GET", body, token, visitor } = options;
  const address = process.env.API_URL?.replace(/\/$/, "");
  const secret = process.env.API_SECRET;
  if (!address || !secret) return problem("NOT_CONFIGURED", "The site is not connected to its API.");

  const headers = new Headers({ "x-api-key": secret, accept: "application/json" });
  if (body !== undefined) headers.set("content-type", "application/json");
  if (token) headers.set("authorization", `Bearer ${token}`);
  if (visitor) {
    headers.set("x-visitor-address", visitor.address);
    headers.set("x-visitor-agent", visitor.agent);
  }

  let response: Response;
  let text: string;
  try {
    response = await fetch(`${address}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT),
    });
    text = await response.text();
  } catch (error) {
    log("api.unreachable", { method, path, reason: String(error) });
    return problem("API_UNREACHABLE", "The server did not answer. Try again in a minute.");
  }

  let answer: unknown;
  try {
    answer = text ? JSON.parse(text) : null;
  } catch {
    answer = null;
  }
  if (response.ok) return { ok: true, data: answer as T };

  if (response.status >= 500) {
    log("api.failed", {
      method,
      path,
      status: response.status,
      request_id: response.headers.get("x-request-id"),
    });
  }
  const error = (answer as { error?: Partial<Problem> } | null)?.error;
  if (!error?.code || !error.message) {
    return problem("UNEXPECTED_ANSWER", "The server answered with an error. Try again in a minute.");
  }
  return { ok: false, problem: { code: error.code, message: error.message, fields: error.fields ?? {} } };
}

/** One line of JSON per event, the same shape the API writes. */
export function log(event: string, details: Record<string, unknown>) {
  console.error(
    JSON.stringify({ level: "error", time: new Date().toISOString(), service: "web", event, ...details }),
  );
}
