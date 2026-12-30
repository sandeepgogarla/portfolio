import type { ReactNode } from "react";

import { getSite, getYear } from "@/lib/content";

import { Nav } from "./nav";
import { type Mark, Ruler } from "./ruler";
import { SmartLink } from "./smart-link";
import { ThemeToggle } from "./theme-toggle";

/** What every page of the site has around it. */
export async function SiteChrome({ children }: { children: ReactNode }) {
  const { profile, links } = await getSite();
  const report = await getYear(profile.focus_year);

  const marks: Mark[] = [...Map.groupBy(report?.events ?? [], (event) => event.day)].map(
    ([day, events]) => ({ day, titles: events.map((event) => event.title) }),
  );
  const pages = [
    { href: "/", label: "Home" },
    { href: "/work", label: "Work" },
    { href: "/writing", label: "Writing" },
    { href: `/${profile.focus_year}`, label: String(profile.focus_year) },
    { href: "/guestbook", label: "Guestbook" },
    ...(profile.availability === "closed" ? [] : [{ href: "/hire", label: "Hire me" }]),
  ];

  return (
    <div className="relative isolate flex min-h-dvh flex-col">
      <a
        href="#content"
        className="button fixed top-3 left-4 z-10 -translate-y-20 focus-visible:translate-y-0"
      >
        Skip to the text
      </a>
      <header>
        <Ruler year={profile.focus_year} marks={marks} />
        <div className="glow" />
        <div className="column mt-4 sm:mt-8">
          <Nav items={pages} label="Pages" prefetch />
          {profile.is_sample && <SampleNote />}
        </div>
      </header>
      <main id="content" tabIndex={-1} className="column grow py-14 outline-none sm:py-20">
        {children}
      </main>
      <footer className="column flex flex-wrap items-baseline gap-x-5 gap-y-1 pt-6 pb-10 text-[0.9375rem] text-muted">
        {links.map((link) => (
          <SmartLink key={link.url} href={link.url}>
            {link.label}
          </SmartLink>
        ))}
        <a href={`mailto:${profile.email}`} className="link">
          Email
        </a>
        <a href="/rss.xml" className="link">
          RSS
        </a>
        <span className="ml-auto">
          <ThemeToggle />
        </span>
      </footer>
    </div>
  );
}

function SampleNote() {
  return (
    <p className="mt-6 border-l-2 border-accent pl-3 text-sm text-muted">
      This site still shows sample content. To make it yours, change the files in{" "}
      <code className="text-ink">content/</code> and run <code className="text-ink">npm run content</code>.
    </p>
  );
}
