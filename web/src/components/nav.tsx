"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Item = { href: string; label: string };

export function Nav({ items, label, prefetch }: { items: Item[]; label: string; prefetch?: boolean }) {
  // On the server the year page still has its internal address, /year/2027.
  const path = usePathname().replace(/^\/year(?=\/)/, "");
  const isCurrent = (href: string) =>
    path === href || (href !== "/" && href !== "/admin" && path.startsWith(`${href}/`));

  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[0.875rem] min-[25rem]:gap-x-4 min-[25rem]:text-[0.9375rem]">
        {items.map(({ href, label }) => (
          <li key={href}>
            <Link
              href={href}
              prefetch={prefetch}
              aria-current={isCurrent(href) ? "page" : undefined}
              className="inline-block py-1 text-muted decoration-accent decoration-2 underline-offset-[0.4em] transition-colors hover:text-ink aria-[current=page]:text-ink aria-[current=page]:underline"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
