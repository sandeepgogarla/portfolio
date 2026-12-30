import { notFound } from "next/navigation";

import { getPost } from "@/lib/content";
import { socialImage } from "@/lib/social-image";

export { generateStaticParams } from "./page";

export const alt = "The title of this page, under a ruler with one mark for each day of the year.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const post = await getPost((await params).slug);
  if (!post) notFound();
  return socialImage({ title: post.title, text: post.summary, day: post.published_on });
}
