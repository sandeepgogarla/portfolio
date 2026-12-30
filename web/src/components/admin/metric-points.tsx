import { deletePoint } from "@/app/admin/actions";
import type { Schemas } from "@/lib/api";
import type { Item } from "@/lib/collections";
import { formatAmount, formatDate } from "@/lib/format";
import { readAdmin } from "@/lib/session";

import { Section } from "../section";
import { ActionButton } from "./buttons";
import { NumbersForm } from "./today-forms";

/** The values of one number, newest first, with a form for another one. */
export async function MetricPoints({ id, metric }: { id: number; metric: Item }) {
  const points = await readAdmin<Schemas["PointOut"][]>(`/metrics/${id}/points`);
  const [newest] = points;
  const { label, prefix, suffix, slug } = metric as Schemas["Metric"];
  return (
    <>
      <Section title="Add a value">
        <NumbersForm
          metrics={[
            { id, slug, label, prefix, suffix, day: newest?.day ?? null, value: newest?.value ?? null },
          ]}
        />
      </Section>
      {points.length > 0 && (
        <Section title="Values so far">
          <ul className="max-h-80 overflow-y-auto">
            {points.map(({ day, value }) => (
              <li
                key={day}
                className="grid grid-cols-[1fr_auto_auto] gap-x-6 border-b border-faint py-1.5 last:border-0"
              >
                <time dateTime={day}>{formatDate(day)}</time>
                <span className="tabular-nums">{formatAmount(value, { prefix, suffix })}</span>
                <ActionButton action={deletePoint.bind(null, id, day)}>Delete</ActionButton>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <h2 className="mt-14 font-semibold">How it is shown</h2>
    </>
  );
}
