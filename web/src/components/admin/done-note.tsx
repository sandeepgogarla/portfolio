import type { ReactNode } from "react";

/** Says that something worked. The empty element is always there, so screen readers notice the text. */
export function DoneNote({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="text-muted">
      {children}
    </p>
  );
}
