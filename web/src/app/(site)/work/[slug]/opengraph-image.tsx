import { notFound } from "next/navigation";

import { getWork } from "@/lib/content";
import { socialImage } from "@/lib/social-image";

export { generateStaticParams } from "./page";

export const alt = "The title of this page, under a ruler with one mark for each day of the year.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const work = await getWork((await params).slug);
  if (!work) notFound();
  return socialImage({ title: work.title, text: work.outcome || work.summary, day: work.shipped_on });
}
