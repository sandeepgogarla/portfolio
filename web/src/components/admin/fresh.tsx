"use client";

import { useRouter } from "next/navigation";
import { Fragment, type ReactNode } from "react";

/**
 * Next.js keeps the last few pages in the background, with everything typed into them. That is right for
 * the Back button. A link should open a page as it is now, or "Add a post" would show the previous post.
 */
export function Fresh({ children }: { children: ReactNode }) {
  return <Fragment key={useRouter().bfcacheId}>{children}</Fragment>;
}
