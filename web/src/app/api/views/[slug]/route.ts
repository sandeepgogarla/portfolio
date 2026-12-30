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
  // Without a database there is no count, which the page knows how to handle.
  return result.ok ? Response.json(result.data) : new Response(null, { status: 503 });
}
