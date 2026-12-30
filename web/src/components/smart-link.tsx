import Link from "next/link";
import type { ReactNode } from "react";

/** A link that knows whether it stays on this site. */
export function SmartLink({
  href,
  children,
  className = "link",
}: {
  href: string;
  children: ReactNode;
  className?: string;
}) {
  const isPage = /^\/(?!\/)/.test(href) && !/\.\w+$/.test(href);
  return isPage ? (
    <Link href={href} prefetch className={className}>
      {children}
    </Link>
  ) : (
    <a href={href} className={className}>
      {children}
    </a>
  );
}
