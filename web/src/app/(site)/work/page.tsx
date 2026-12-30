import type { Metadata } from "next";

import { WorkList } from "@/components/lists";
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
  return (
    <>
      <PageTitle>Work</PageTitle>
      {work.length === 0 && <p className="mt-6 text-muted">Nothing to show yet. The first thing is being made.</p>}
      {groups.map(([kind, title]) => {
        const items = work.filter((item) => item.kind === kind);
        return (
          items.length > 0 && (
            <Section key={kind} title={title}>
              <WorkList work={items} />
            </Section>
          )
        );
      })}
    </>
  );
}
