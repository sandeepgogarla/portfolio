import type { YearReport } from "./content.ts";
import { inWords, plural } from "./format.ts";

/** "2 products and 5 posts." */
export function summarize({ counts }: Pick<YearReport, "counts">) {
  const parts = [
    counts.products && plural(counts.products, "product"),
    counts.clients && plural(counts.clients, "client project"),
    counts.projects && plural(counts.projects, "side project"),
    counts.writing && plural(counts.writing, "post"),
  ].filter((part) => part !== 0);
  return parts.length > 0 ? `${inWords(parts)}.` : "What I plan to make, and what I made.";
}
