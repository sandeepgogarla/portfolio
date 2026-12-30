import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { deleteItem, saveItem } from "@/app/admin/actions";
import { DeleteButton } from "@/components/admin/buttons";
import { EditForm } from "@/components/admin/edit-form";
import { Fresh } from "@/components/admin/fresh";
import { MetricPoints } from "@/components/admin/metric-points";
import { Prose } from "@/components/prose";
import { PageTitle, Section } from "@/components/section";
import { collections, isCollection, type Item } from "@/lib/collections";
import { readAdmin } from "@/lib/session";

type Props = PageProps<"/admin/[collection]/[id]">;

export const instant = false; // `loading.tsx` one folder up covers the way here.

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { collection: name } = await params;
  return isCollection(name) ? { title: `Change a ${collections[name].one}` } : {};
}

export default async function ItemPage({ params }: Props) {
  const { collection: name, id: rawId } = await params;
  if (!isCollection(name) || !/^\d{1,15}$/.test(rawId)) notFound();
  const id = Number(rawId);
  const { one, fields, row, page } = collections[name];
  const item = await readAdmin<Item>(`/${name}/${id}`);

  const form = (
    <EditForm
      fields={fields}
      item={item}
      action={saveItem.bind(null, name, id)}
      button="Save"
      page={page?.(item)}
    />
  );

  return (
    <Fresh>
      <PageTitle>{row(item).title}</PageTitle>
      {name === "metrics" ? (
        <>
          <MetricPoints id={id} metric={item} />
          <Section title="How it is shown">{form}</Section>
        </>
      ) : (
        <div className="mt-10">{form}</div>
      )}
      {typeof item.body === "string" && item.body && (
        <Section title="How the saved text looks">
          <Prose>{item.body}</Prose>
        </Section>
      )}
      <div className="mt-14 border-t border-faint pt-6">
        <DeleteButton action={deleteItem.bind(null, name, id)} what={`this ${one}`} />
      </div>
    </Fresh>
  );
}
