import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PageTitle } from "@/components/section";
import { collections, isCollection, type Item } from "@/lib/collections";
import { readAdmin } from "@/lib/session";

type Props = PageProps<"/admin/[collection]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { collection: name } = await params;
  return isCollection(name) ? { title: collections[name].title } : {};
}

export default async function CollectionPage({ params }: Props) {
  const { collection: name } = await params;
  if (!isCollection(name)) notFound();
  const { title, one, empty, row } = collections[name];
  const items = await readAdmin<(Item & { id: number })[]>(`/${name}`);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <PageTitle>{title}</PageTitle>
        <Link href={`/admin/${name}/new`} className="button">
          Add a {one}
        </Link>
      </div>
      {items.length === 0 && <p className="mt-10 text-muted">{empty}</p>}
      <ul className="mt-10 grid gap-y-4">
        {items.map((item) => {
          const { title, note } = row(item);
          return (
            <li key={item.id} className="row flex items-baseline justify-between gap-6">
              <Link href={`/admin/${name}/${item.id}`} className="font-medium wrap-anywhere">
                {title}
              </Link>
              <span className="shrink-0 text-[0.9375rem] text-muted">{note}</span>
            </li>
          );
        })}
      </ul>
    </>
  );
}
