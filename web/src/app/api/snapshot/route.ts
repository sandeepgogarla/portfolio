import { callApi } from "@/lib/api";
import { hasBearer, refuse } from "@/lib/bearer";

/** Everything visitors can see, for the next build (see scripts/live-content.mjs). */
export async function GET(request: Request) {
  if (!hasBearer(request, process.env.API_SECRET)) return refuse();
  const result = await callApi("/v1/snapshot");
  return result.ok ? Response.json(result.data) : Response.json({ error: result.problem }, { status: 503 });
}
