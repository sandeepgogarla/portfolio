"use client";

/**
 * A script that runs while the browser is still reading the page, before it draws anything. Scripts
 * do nothing when React adds them later, so React only gets an inert copy.
 */
export function InlineScript({ children }: { children: string }) {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: children }}
    />
  );
}
