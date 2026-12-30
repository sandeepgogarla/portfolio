import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { saveItem } from "@/app/admin/actions";
import { EditForm } from "@/components/admin/edit-form";
import { Fresh } from "@/components/admin/fresh";
import { PageTitle } from "@/components/section";
import { collections, isCollection, type Item } from "@/lib/collections";
import { getSite } from "@/lib/content";
import { readAdmin } from "@/lib/session";

type Props = PageProps<"/admin/[collection]/new">;

export const instant = false; // `loading.tsx` one folder up covers the way here.

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { collection: name } = await params;
  return isCollection(name) ? { title: `Add a ${collections[name].one}` } : {};
}

export default async function NewItemPage({ params }: Props) {
  const { collection: name } = await params;
  if (!isCollection(name)) notFound();
  const { one, fields, start } = collections[name];
  const items = await readAdmin<Item[]>(`/${name}`);

  const item: Item = { ...start };
  if ("year" in fields) item.year = (await getSite()).profile.focus_year;
  // Work is sorted by date. Everything else is added at the end of its list.
  if ("position" in fields && name !== "work") {
    item.position = Math.max(-1, ...items.map(({ position }) => Number(position))) + 1;
  }

  return (
    <Fresh>
      <PageTitle>Add a {one}</PageTitle>
      <div className="mt-10">
        <EditForm fields={fields} item={item} action={saveItem.bind(null, name, null)} button={`Add ${one}`} />
      </div>
    </Fresh>
  );
}
