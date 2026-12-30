import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";

const digest = (value: string) => createHash("sha256").update(value).digest();

/**
 * Does the request carry this secret as "Authorization: Bearer ..."? An empty secret lets nobody in.
 * Both sides are hashed first, so the comparison takes the same time whatever was sent.
 */
export function hasBearer(request: Request, secret: string | undefined) {
  const sent = request.headers.get("authorization") ?? "";
  return Boolean(secret) && timingSafeEqual(digest(sent), digest(`Bearer ${secret}`));
}

export const refuse = () =>
  Response.json({ error: { code: "WRONG_SECRET", message: "The secret is missing or wrong." } }, { status: 401 });
