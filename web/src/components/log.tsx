import type { YearReport } from "@/lib/content";
import { formatDayAndMonth, formatMonth } from "@/lib/format";
import { eventVerbs } from "@/lib/labels";

import { SmartLink } from "./smart-link";

type Event = YearReport["events"][number];

/** What happened, newest first, under the month it happened in. */
export function Log({ events }: { events: Event[] }) {
  const months = Map.groupBy(events, (event) => event.day.slice(0, 7));
  return (
    <div className="grid gap-8">
      {[...months].map(([month, items]) => (
        <section key={month} aria-label={formatMonth(items[0]!.day)}>
          <h3 className="font-semibold">{formatMonth(items[0]!.day)}</h3>
          <ol className="mt-2 grid gap-2">
            {items.map((event, index) => (
              <li key={index} className="grid grid-cols-[1.5rem_1fr] gap-x-4">
                <time dateTime={event.day} className="text-right text-muted">
                  <span aria-hidden="true">{Number(event.day.slice(8))}</span>
                  <span className="sr-only">{formatDayAndMonth(event.day)}</span>
                </time>
                <span>
                  {eventVerbs[event.kind]}
                  {event.href ? <SmartLink href={event.href}>{event.title}</SmartLink> : event.title}
                </span>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
