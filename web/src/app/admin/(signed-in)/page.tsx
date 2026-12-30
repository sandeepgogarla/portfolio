import Link from "next/link";

import { Fresh } from "@/components/admin/fresh";
import { LogForm, NumbersForm } from "@/components/admin/today-forms";
import { PageTitle, Section } from "@/components/section";
import type { Schemas } from "@/lib/api";
import { plural } from "@/lib/format";
import { readAdmin } from "@/lib/session";

export default async function TodayPage() {
  const { new_leads, pending_guestbook, metrics } = await readAdmin<Schemas["Overview"]>("/overview");
  return (
    <Fresh>
      <PageTitle>Today</PageTitle>
      {new_leads + pending_guestbook === 0 ? (
        <p className="mt-4 text-muted">Nobody is waiting for an answer.</p>
      ) : (
        <ul className="mt-4 text-lg">
          {new_leads > 0 && (
            <li>
              <Link href="/admin/leads?status=new" className="link">
                {plural(new_leads, "new enquiry", "new enquiries")}
              </Link>
            </li>
          )}
          {pending_guestbook > 0 && (
            <li>
              <Link href="/admin/guestbook" className="link">
                {plural(pending_guestbook, "guestbook message")} to read
              </Link>
            </li>
          )}
        </ul>
      )}
      <Section title="What did you get done?" more={{ href: "/admin/log", label: "Whole log" }}>
        <LogForm />
      </Section>
      <Section title="Your numbers" more={{ href: "/admin/metrics", label: "All numbers" }}>
        {metrics.length > 0 ? (
          <NumbersForm metrics={metrics} />
        ) : (
          <p className="text-muted">
            Follow a number over the year, such as followers or monthly revenue.{" "}
            <Link href="/admin/metrics/new" className="link text-ink">
              Add a number
            </Link>
          </p>
        )}
      </Section>
      <p className="mt-16 border-t border-faint pt-6 text-[0.9375rem] text-muted">
        What you change here is saved in the database. To bring it into the files in{" "}
        <code className="text-ink">content/</code> as well, run{" "}
        <code className="text-ink">npm run content:pull</code>.
      </p>
    </Fresh>
  );
}
