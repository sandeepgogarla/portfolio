import { callApi, type Schemas } from "@/lib/api";
import { getPost } from "@/lib/content";
import { getVisitor } from "@/lib/visitor";

/** Called by the page of a post once it is open. The API counts each visitor once a day. */
export async function POST(_: Request, { params }: RouteContext<"/api/views/[slug]">) {
  const { slug } = await params;
  if (!(await getPost(slug))) return new Response(null, { status: 404 });
  const result = await callApi<Schemas["Views"]>(`/v1/posts/${slug}/views`, {
    method: "POST",
    visitor: await getVisitor(),
  });
  if (result.ok) return Response.json(result.data);
  // Without a database nothing is counted, and nothing is wrong either.
  return Response.json(null, { status: result.problem.code === "NOT_CONFIGURED" ? 200 : 503 });
}
