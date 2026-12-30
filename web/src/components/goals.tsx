import { formatAmount } from "@/lib/format";
import type { YearReport } from "@/lib/content";

type Goal = YearReport["goals"][number];

/** Up to this many things, each one gets its own tick. */
const COUNTABLE = 50;

/**
 * What the year is for. Something you can count, like products or posts, is a tally: one tick for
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
      style={{ width: isTally ? `min(100%, ${target * 0.5}rem)` : "100%" }}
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
  const ticks = (from: number, to: number) =>
    Array.from({ length: Math.max(to - from, 0) }, (_, index) => `M${from + index + 0.5} 0V1`).join("");
  const done = Math.min(filled, total);
  return (
    // Starts a little to the right, so the first tick lines up with the text above it.
    <svg viewBox={`0.375 0 ${total} 1`} preserveAspectRatio="none" className="block h-4 w-full" strokeWidth="2">
      <path d={ticks(done, total)} vectorEffect="non-scaling-stroke" className="stroke-faint" />
      <path d={ticks(0, done)} vectorEffect="non-scaling-stroke" className="stroke-accent" />
    </svg>
  );
}

function Meter({ share }: { share: number }) {
  return (
    <span className="flex h-4 items-center">
      <span className="block h-1 w-full bg-faint">
        <span
          className="block h-full bg-accent"
          style={{ width: `${Math.min(Math.max(share, 0), 1) * 100}%` }}
        />
      </span>
    </span>
  );
}
