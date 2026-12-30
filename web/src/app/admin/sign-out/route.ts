import { callAdmin, endSession } from "@/lib/session";

/**
 * A plain form sends this, so the browser loads the next page from scratch. Pages of the admin that were
 * open before are then really gone, and the Back button cannot show them to somebody else.
 */
export async function POST() {
  await callAdmin("/session", { method: "DELETE" });
  await endSession();
  return new Response(null, { status: 303, headers: { location: "/" } });
}
