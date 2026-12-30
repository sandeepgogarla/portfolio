import type { Metadata } from "next";
import Link from "next/link";

import { deleteLead } from "@/app/admin/actions";
import { DeleteButton } from "@/components/admin/buttons";
import { Filters } from "@/components/admin/filters";
import { Fresh } from "@/components/admin/fresh";
import { LeadForm } from "@/components/admin/lead-form";
import { PageTitle } from "@/components/section";
import type { Schemas } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { budgets, leadStatuses } from "@/lib/labels";
import { readAdmin } from "@/lib/session";

type Lead = Schemas["Lead"];

export const metadata: Metadata = { title: "Enquiries" };
export const instant = false; // `loading.tsx` one folder up covers the way here.

const filters = { all: "All", ...leadStatuses };
const AT_ONCE = 20;

export default async function LeadsPage({ searchParams }: PageProps<"/admin/leads">) {
  const { status, before } = await searchParams;
  const current = typeof status === "string" && Object.hasOwn(filters, status) ? status : "all";

  const query = new URLSearchParams({ limit: String(AT_ONCE + 1) });
  if (current !== "all") query.set("status", current);
  if (typeof before === "string" && /^\d{1,18}$/.test(before)) query.set("before", before);
  const found = await readAdmin<Lead[]>(`/leads?${query}`);
  const leads = found.slice(0, AT_ONCE);
  const last = leads.at(-1);

  return (
    <Fresh>
      <PageTitle>Enquiries</PageTitle>
      <Filters path="/admin/leads" options={filters} current={current} />
      {leads.length === 0 && (
        <p className="mt-10 text-muted">
          {current === "all"
            ? "No enquiries yet. They arrive here from the form on the page “Hire me”."
            : "No enquiries with this status."}
        </p>
      )}
      <div className="mt-10 grid gap-10">
        {leads.map((lead) => (
          <LeadArticle key={lead.id} lead={lead} />
        ))}
      </div>
      {found.length > AT_ONCE && last && (
        <p className="mt-10">
          <Link
            href={`/admin/leads?${new URLSearchParams({ status: current, before: String(last.id) })}`}
            className="link"
          >
            Show older enquiries
          </Link>
        </p>
      )}
    </Fresh>
  );
}

function LeadArticle({ lead }: { lead: Lead }) {
  const subject = encodeURIComponent(lead.need ? `Your enquiry about ${lead.need}` : "Your enquiry");
  const facts = [
    { label: "Needs", value: lead.need },
    { label: "Budget", value: lead.budget && budgets[lead.budget] },
    { label: "Came from", value: lead.came_from },
  ].filter((fact) => fact.value);

  return (
    <article className="border-t border-faint pt-8" aria-label={`Enquiry from ${lead.name}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6">
        <h2 className="font-semibold wrap-anywhere">{lead.name}</h2>
        <time dateTime={lead.created_at} className="text-[0.9375rem] text-muted">
          {formatDate(lead.created_at.slice(0, 10))}
        </time>
      </div>
      <p>
        <a href={`mailto:${lead.email}?subject=${subject}`} className="link wrap-anywhere">
          {lead.email}
        </a>
      </p>
      {facts.length > 0 && (
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-6 gap-y-0.5 text-[0.9375rem]">
          {facts.map(({ label, value }) => (
            <div key={label} className="contents">
              <dt className="text-muted">{label}</dt>
              <dd className="wrap-anywhere">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="mt-4 mb-6 wrap-anywhere whitespace-pre-line">{lead.message}</p>
      <LeadForm id={lead.id} status={lead.status} notes={lead.notes} />
      <div className="mt-4">
        <DeleteButton action={deleteLead.bind(null, lead.id)} what="this enquiry" />
      </div>
    </article>
  );
}
