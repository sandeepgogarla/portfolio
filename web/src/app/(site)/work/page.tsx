import type { Metadata } from "next";

import { WorkCards, WorkList } from "@/components/lists";
import { PageTitle, Section } from "@/components/section";
import { getSite, type Work } from "@/lib/content";
import { describe } from "@/lib/metadata";

const groups: [Work["kind"], string][] = [
  ["product", "Products"],
  ["client", "Client work"],
  ["project", "Side projects"],
];

export async function generateMetadata(): Promise<Metadata> {
  const { profile } = await getSite();
  return describe({
    title: "Work",
    description: `Products, client work and side projects by ${profile.name}.`,
    path: "/work",
  });
}

export default async function WorkPage() {
  const { work } = await getSite();
  const featured = work.filter((item) => item.featured);
  return (
    <div className="[--column:42rem]">
      <PageTitle
        note={
          work.length > 0
            ? "What I have made, and what I am making now."
            : "Nothing to show yet. The first thing is being made."
        }
      >
        Work
      </PageTitle>
      {featured.length > 0 && (
        <div className="mt-8">
          <WorkCards work={featured} />
        </div>
      )}
      {groups.map(([kind, title]) => {
        const items = work.filter((item) => item.kind === kind && !item.featured);
        return (
          items.length > 0 && (
            <Section key={kind} title={title}>
              <WorkList work={items} detailed />
            </Section>
          )
        );
      })}
    </div>
  );
}
