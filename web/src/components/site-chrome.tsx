import type { ReactNode } from "react";

import { getSite } from "@/lib/content";

import { Menu } from "./nav";
import { SmartLink } from "./smart-link";
import { ThemeToggle } from "./theme-toggle";

/** What every page of the site has around it. */
export async function SiteChrome({ children }: { children: ReactNode }) {
  const { profile } = await getSite();
  const year = profile.focus_year;

  return (
    <div className="shell">
      <a
        href="#content"
        className="button fixed top-3 left-4 z-20 -translate-y-20 focus-visible:translate-y-0 print:hidden"
      >
        Skip to the text
      </a>
      <header className="menu">
        <Menu
          pages={[
            { href: "/", label: "Home", icon: "home" },
            { href: "/work", label: "Work", icon: "work" },
            { href: "/writing", label: "Writing", icon: "writing" },
            { href: `/${year}`, label: String(year), icon: "year" },
            { href: "/guestbook", label: "Guestbook", icon: "guestbook" },
            ...(profile.availability === "closed"
              ? []
              : [{ href: "/hire", label: "Hire me", icon: "hire" } as const]),
          ]}
        />
      </header>
      <div className="flex min-h-dvh min-w-0 flex-col">
        {profile.is_sample && <SampleNote />}
        <div className="page grow">
          <main id="content" tabIndex={-1} className="pt-16 pb-20 outline-none md:pt-32">
            {children}
          </main>
          <footer className="flex flex-wrap items-baseline gap-x-5 gap-y-2 pb-12 text-sm text-muted">
            <SmartLink href="/guestbook" className="plain-link">
              Sign my guestbook
            </SmartLink>
            <a href="/rss.xml" className="plain-link">
              RSS
            </a>
            <ThemeToggle />
          </footer>
        </div>
      </div>
    </div>
  );
}

function SampleNote() {
  return (
    <p className="border-b border-faint px-5 py-2.5 text-center text-sm text-muted">
      This site still shows sample content. To make it yours, change the files in{" "}
      <code className="text-ink">content/</code> and run <code className="text-ink">npm run content</code>.
    </p>
  );
}
