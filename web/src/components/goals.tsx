import { formatAmount } from "@/lib/format";
import type { YearReport } from "@/lib/content";

type Goal = YearReport["goals"][number];

/** Up to this many things, each one gets its own square. */
const COUNTABLE = 50;

/**
 * What the year is for. Something you can count, like products or posts, is a tally: one square for
 * each, filled in as they happen. A larger number, like followers, is a meter.
 */
export function Goals({ goals, pace = false }: { goals: Goal[]; pace?: boolean }) {
  return (
    <ul className="grid gap-y-4">
      {goals.map((goal, index) => (
        <li
          key={index}
          className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1.5 sm:grid-cols-[11rem_1fr_auto]"
        >
          <span>{goal.title}</span>
          <span className="order-last col-span-2 sm:order-none sm:col-span-1">
            <Progress goal={goal} pace={pace} />
          </span>
          <span className="text-muted tabular-nums">
            {formatAmount(goal.progress, goal)} of {formatAmount(goal.target, goal)}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Progress({ goal: { progress, target }, pace }: { goal: Goal; pace: boolean }) {
  const isTally = Number.isInteger(target) && target <= COUNTABLE;
  return (
    <span
      aria-hidden="true"
      className="relative block"
      style={{ width: isTally ? `min(100%, ${target * 0.75}rem)` : "100%" }}
    >
      {isTally ? <Tally filled={Math.floor(progress)} total={target} /> : <Meter share={progress / target} />}
      {pace && (
        <span
          className="absolute top-full mt-1 h-1 w-0.5 -translate-x-1/2 bg-muted"
          style={{ left: "calc(var(--elapsed) * 100%)" }}
        />
      )}
    </span>
  );
}

function Tally({ filled, total }: { filled: number; total: number }) {
  return (
    <svg viewBox={`0 0 ${total} 0.78`} className="block w-full">
      {Array.from({ length: total }, (_, index) => (
        <rect key={index} className="day" x={index} data-amount={index < filled ? 2 : undefined} />
      ))}
    </svg>
  );
}

function Meter({ share }: { share: number }) {
  return (
    // Without the last two classes, high-contrast modes and printers leave the colours out.
    <span className="block h-2 overflow-hidden rounded-full bg-(--empty) forced-color-adjust-none [print-color-adjust:exact]">
      <span
        className="block h-full rounded-full bg-(--day-2)"
        style={{ width: `${Math.min(Math.max(share, 0), 1) * 100}%` }}
      />
    </span>
  );
}
