import { connection } from "next/server";

import { callApi } from "@/lib/api";

/**
 * Is everything behind this site working? Point an uptime monitor here.
 *
 * "content/ only" means that there is no usable database yet. The site works, so that counts as healthy.
 */
export async function GET() {
  await connection();
  const result = await callApi("/readyz");
  if (result.ok) return Response.json({ ok: true, database: "connected" });
  const { code, message } = result.problem;
  return code === "NOT_CONFIGURED"
    ? Response.json({ ok: true, database: "none, showing content/ only", reason: message })
    : Response.json({ ok: false, database: code, reason: message }, { status: 503 });
}
