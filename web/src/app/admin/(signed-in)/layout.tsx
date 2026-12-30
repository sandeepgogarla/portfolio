import Link from "next/link";
import { Suspense } from "react";

import { Nav } from "@/components/nav";
import { collections } from "@/lib/collections";

const pages = [
  { href: "/admin", label: "Today" },
  { href: "/admin/leads", label: "Enquiries" },
  { href: "/admin/guestbook", label: "Guestbook" },
  ...Object.entries(collections).map(([name, { title }]) => ({ href: `/admin/${name}`, label: title })),
  { href: "/admin/profile", label: "Profile" },
];

export default function SignedInLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="column flex min-h-dvh flex-col">
      <header className="pt-10">
        <Suspense fallback={<div className="h-16" />}>
          <Nav items={pages} label="Admin" />
        </Suspense>
      </header>
      <main className="grow py-12">
        <Suspense
          fallback={
            <p role="status" className="text-muted">
              Loading
            </p>
          }
        >
          {children}
        </Suspense>
      </main>
      <footer className="flex flex-wrap items-baseline gap-x-5 gap-y-1 pt-6 pb-10 text-[0.9375rem] text-muted">
        <Link href="/" className="link">
          See the site
        </Link>
        <Link href="/admin/password" className="link">
          Change password
        </Link>
        <form action="/admin/sign-out" method="post" className="ml-auto">
          <button type="submit" className="link cursor-pointer">
            Sign out
          </button>
        </form>
      </footer>
    </div>
  );
}
