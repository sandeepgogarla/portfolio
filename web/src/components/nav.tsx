"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { Icon, type IconName } from "./icons";

type Page = { href: string; label: string };

/** Says which of these pages you are on, or in. */
function useCurrent() {
  // On the server the year page still has its internal address, /year/2027.
  const path = usePathname().replace(/^\/year(?=\/)/, "");
  return (href: string) =>
    path === href || (href !== "/" && href !== "/admin" && path.startsWith(`${href}/`)) ? "page" : undefined;
}

/** The menu of the site: at the left, or at the bottom of a phone. The styles are in globals.css. */
export function Menu({ pages }: { pages: (Page & { icon: IconName })[] }) {
  const current = useCurrent();
  return (
    <nav aria-label="Pages">
      <ul>
        {pages.map(({ href, label, icon }) => (
          <li key={href}>
            <Link href={href} prefetch aria-current={current(href)}>
              {label}
              <Icon name={icon} />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** The menu of the admin: only words. */
export function Nav({ pages, label }: { pages: Page[]; label: string }) {
  const current = useCurrent();
  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[0.9375rem]">
        {pages.map(({ href, label }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={current(href)}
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
