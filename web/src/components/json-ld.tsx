/** Facts for search engines, in the format they ask for. */
export function JsonLd({ data }: { data: Record<string, unknown> }) {
  // "<" is escaped so that no text in the data can end the script element.
  const json = JSON.stringify({ "@context": "https://schema.org", ...data }).replaceAll("<", "\\u003c");
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}
