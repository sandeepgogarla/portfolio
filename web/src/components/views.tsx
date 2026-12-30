"use client";

import { useEffect, useState } from "react";

import { plural } from "@/lib/format";

/** Counts this visit, then shows the new number. Nothing is shown until there is one. */
export function Views({ slug, count }: { slug: string; count: number }) {
  const [views, setViews] = useState(count);

  useEffect(() => {
    const leaving = new AbortController();
    fetch(`/api/views/${slug}`, { method: "POST", signal: leaving.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((answer: { view_count: number } | null) => {
        if (answer) setViews(answer.view_count);
      })
      .catch(() => {
        // A missing view count is not worth telling a reader about.
      });
    return () => leaving.abort();
  }, [slug]);

  return views > 0 ? <span>{plural(views, "view")}</span> : null;
}
