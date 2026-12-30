import type { CSSProperties } from "react";

import type { YearReport } from "@/lib/content";
import { formatDayAndMonth, formatMonth } from "@/lib/format";
import { hueOf } from "@/lib/year";

import { SmartLink } from "./smart-link";

type Event = YearReport["events"][number];

const verbs = { shipped: "Shipped ", wrote: "Wrote ", log: "" };

/** What happened, newest first, under the month it happened in. */
export function Log({ events }: { events: Event[] }) {
  const months = Map.groupBy(events, (event) => event.day.slice(0, 7));
  return (
    <div className="grid gap-8">
      {[...months].map(([month, items]) => (
        <section key={month} aria-label={formatMonth(items[0]!.day)}>
          <h3 className="font-medium">{formatMonth(items[0]!.day)}</h3>
          <ol className="mt-2">
            {items.map((event) => (
              <li
                key={`${event.day}${event.kind}${event.title}`}
                className="grid grid-cols-[1.5rem_auto_1fr] gap-x-3 py-1"
              >
                <time dateTime={event.day} className="text-right text-muted tabular-nums">
                  <span aria-hidden="true">{Number(event.day.slice(8))}</span>
                  <span className="sr-only">{formatDayAndMonth(event.day)}</span>
                </time>
                <span
                  aria-hidden="true"
                  className="day-color my-[0.3em] h-[1em] w-[0.1875rem] bg-current"
                  style={{ "--day-hue": hueOf(event.day) } as CSSProperties}
                />
                <span>
                  {verbs[event.kind]}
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
