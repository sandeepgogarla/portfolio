"use client";

import { useEffect, useRef, useState } from "react";

import type { Heading } from "./prose";

/** The headings of a text, next to it on a wide screen. The line beside them fills up while you read. */
export function Outline({ headings }: { headings: Heading[] }) {
  const list = useRef<HTMLOListElement>(null);
  const [passed, setPassed] = useState(0);

  useEffect(() => {
    // Looks inside this post only. Posts you came from can still be in the document, hidden.
    const post = list.current!.closest("article")!;
    const places = headings.map(({ id }) => post.querySelector(`#${CSS.escape(id)}`)!);
    const look = () =>
      setPassed(places.filter((place) => place.getBoundingClientRect().top < innerHeight / 3).length);
    look();
    addEventListener("scroll", look, { passive: true });
    addEventListener("resize", look);
    return () => {
      removeEventListener("scroll", look);
      removeEventListener("resize", look);
    };
  }, [headings]);

  return (
    <nav aria-label="In this text">
      <ol ref={list} className="text-[0.8125rem] leading-5">
        {headings.map(({ id, text }, index) => (
          <li
            key={id}
            className={`border-l-2 py-1.5 pl-3 transition-colors ${index < passed ? "border-accent" : "border-faint"}`}
          >
            <a
              href={`#${id}`}
              aria-current={index === passed - 1 ? "true" : undefined}
              className="text-muted transition-colors hover:text-ink aria-[current=true]:font-medium aria-[current=true]:text-ink"
            >
              {text}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
