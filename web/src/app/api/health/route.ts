import { connection } from "next/server";

import { callApi } from "@/lib/api";

/**
 * Is everything behind this site working? Point an uptime monitor here.
 *
 * "content/ only" means that there is no database yet. The site works, so that counts as healthy.
 */
export async function GET() {
  await connection();
  const result = await callApi("/readyz");
  if (result.ok) return Response.json({ ok: true, database: "connected" });
  if (result.problem.code === "NOT_CONFIGURED") {
    return Response.json({ ok: true, database: "none, showing content/ only" });
  }
  return Response.json({ ok: false, database: result.problem.code }, { status: 503 });
}
