import "server-only";

import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";

import { callApi, type Result, type Schemas } from "./api";
import { SESSION } from "./session-cookie";

export async function startSession({ token, expires_at }: Schemas["Session"]) {
  (await cookies()).set({
    ...SESSION,
    value: token,
    expires: new Date(expires_at),
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
}

export async function endSession() {
  (await cookies()).delete(SESSION);
}

/** Talk to the API as the signed-in admin. The API decides whether the session is still good. */
export async function callAdmin<T>(
  path: string,
  options?: Omit<Parameters<typeof callApi>[1], "token">,
): Promise<Result<T>> {
  const token = (await cookies()).get(SESSION.name)?.value;
  const result = await callApi<T>(`/v1/admin${path}`, { ...options, token: token || "none" });
  if (result.ok || result.problem.code !== "SIGNED_OUT") return result;
  const message = "You were signed out. Sign in again in another tab, then come back and try this once more.";
  return { ok: false, problem: { ...result.problem, message } };
}

/** The same, for pages. Whatever is in the way, the right page comes up. */
export async function readAdmin<T>(path: string): Promise<T> {
  await connection(); // Links prepare the page they lead to. That should not ask the database already.
  const result = await callAdmin<T>(path);
  if (result.ok) return result.data;
  const { code } = result.problem;
  if (code === "SIGNED_OUT") redirect("/admin/login");
  if (code === "NOT_FOUND") notFound();
  throw new Error(`Could not load ${path}: ${code}`);
}
