import { notFound } from "next/navigation";

import { getYear } from "@/lib/content";
import { socialImage } from "@/lib/social-image";
import { summarize } from "@/lib/summary";

export { generateStaticParams } from "./page";

export const alt = "The title of this page, under a ruler with one mark for each day of the year.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ year: string }> }) {
  const { year } = await params;
  const report = await getYear(Number(year));
  if (!report) notFound();
  return socialImage({ title: year, text: summarize(report), marks: report.events.map((event) => event.day) });
}
