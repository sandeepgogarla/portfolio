"use client";

import { useId, useSyncExternalStore } from "react";

import { type Day, localDay, standing, standingScript } from "@/lib/year";

import { InlineScript } from "./inline-script";

function subscribe(onChange: () => void) {
  // A tab that stayed open overnight finds out when somebody comes back to it.
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

/** The visitor's date. Null on the server, where pages are made long before anyone reads them. */
export function useToday(): Day | null {
  return useSyncExternalStore(
    subscribe,
    () => localDay(new Date()),
    () => null,
  );
}

/** "Day 43 of 365", in the visitor's time and without a flash of anything else. */
export function Standing({ year }: { year: number }) {
  const id = useId();
  const today = useToday();
  return (
    <>
      <span id={id} suppressHydrationWarning>
        {today ? standing(year, today) : String(year)}
      </span>
      <InlineScript>{standingScript(year, id)}</InlineScript>
    </>
  );
}
