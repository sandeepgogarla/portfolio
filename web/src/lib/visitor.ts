import "server-only";

import { headers } from "next/headers";

import type { Visitor } from "./api";

/**
 * Who is asking, for rate limits and for counting a visitor once. The API hashes both values before it
 * keeps anything.
 *
 * Vercel sets these headers itself and throws away whatever a visitor sent. Behind another host, put a
 * proxy in front that does the same.
 */
export async function getVisitor(): Promise<Visitor> {
  const incoming = await headers();
  const address =
    incoming.get("x-vercel-forwarded-for") ??
    incoming.get("x-real-ip") ??
    incoming.get("x-forwarded-for")?.split(",").at(0) ??
    "";
  return { address: address.trim(), agent: incoming.get("user-agent") ?? "" };
}
