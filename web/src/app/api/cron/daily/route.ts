import { callApi } from "@/lib/api";
import { hasBearer, refuse } from "@/lib/bearer";

/** Vercel calls this once a day (see vercel.json) and sends CRON_SECRET along. */
export async function GET(request: Request) {
  if (!hasBearer(request, process.env.CRON_SECRET)) return refuse();
  const result = await callApi("/v1/jobs/daily", { method: "POST" });
  if (result.ok) return Response.json(result.data);
  // Without a database there is nothing to do, and that is not a failure.
  const status = result.problem.code === "NOT_CONFIGURED" ? 200 : 502;
  return Response.json({ error: result.problem }, { status });
}
