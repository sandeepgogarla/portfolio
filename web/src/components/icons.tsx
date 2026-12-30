// Drawn for this site, on a grid of 20 by 20. The soft filling is what makes them one family.
const drawings = {
  home: {
    lines: "M3 9.6 10 3.8l7 5.8M5 8v8.2h10V8M8.4 16.2v-4h3.2v4",
    filling: "M5 8l5-4.2L15 8v8.2H5Z",
  },
  work: {
    lines: "M4.2 7h11.6A1.2 1.2 0 0 1 17 8.2v7a1.2 1.2 0 0 1-1.2 1.2H4.2A1.2 1.2 0 0 1 3 15.2v-7A1.2 1.2 0 0 1 4.2 7ZM7.2 7V5.2A1.2 1.2 0 0 1 8.4 4h3.2a1.2 1.2 0 0 1 1.2 1.2V7M3 11h5.6M11.4 11H17M8.6 9.8h2.8v2.4H8.6Z",
    filling: "M3 7h14v9.4H3Z",
  },
  writing: {
    lines: "m3.8 16.2.9-3.7 8.4-8.4a1.5 1.5 0 0 1 2.1 0l.7.7a1.5 1.5 0 0 1 0 2.1l-8.4 8.4ZM11.6 5.6l2.8 2.8M11 16.2h5.4",
    filling: "m3.8 16.2.9-3.7 8.4-8.4 2.8 2.8-8.4 8.4Z",
  },
  year: {
    lines: "M4.2 5h11.6A1.2 1.2 0 0 1 17 6.2v9a1.2 1.2 0 0 1-1.2 1.2H4.2A1.2 1.2 0 0 1 3 15.2v-9A1.2 1.2 0 0 1 4.2 5ZM3 8.8h14M6.8 3.4v3M13.2 3.4v3M6.6 12.6h.01M10 12.6h.01M13.4 12.6h.01",
    filling: "M3 8.8h14v7.6H3Z",
  },
  guestbook: {
    lines: "M10 6C8.4 4.6 6 4.1 3 4.3v11c3-.2 5.4.3 7 1.7 1.6-1.4 4-1.9 7-1.7v-11c-3-.2-5.4.3-7 1.7ZM10 6v11",
    filling: "M10 6c1.6-1.4 4-1.9 7-1.7v11c-3-.2-5.4.3-7 1.7Z",
  },
  hire: {
    lines: "M4.2 4.2h11.6A1.2 1.2 0 0 1 17 5.4v7.2a1.2 1.2 0 0 1-1.2 1.2h-5L7 16.8v-3H4.2A1.2 1.2 0 0 1 3 12.6V5.4a1.2 1.2 0 0 1 1.2-1.2ZM6.8 9h.01M10 9h.01M13.2 9h.01",
    filling: "M3 4.2h14v9.6H3Z",
  },
  email: {
    lines: "M4.2 4.6h11.6A1.2 1.2 0 0 1 17 5.8v8.4a1.2 1.2 0 0 1-1.2 1.2H4.2A1.2 1.2 0 0 1 3 14.2V5.8a1.2 1.2 0 0 1 1.2-1.2ZM3.4 5.8 10 10.8l6.6-5",
    filling: "",
  },
  website: {
    lines: "M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM3 10h14M10 3c-2.4 2-3.4 4.4-3.4 7s1 5 3.4 7c2.4-2 3.4-4.4 3.4-7S12.4 5 10 3Z",
    filling: "",
  },
};

export type IconName = keyof typeof drawings;

export function Icon({ name, className = "size-5" }: { name: IconName; className?: string }) {
  const { lines, filling } = drawings[name];
  return (
    <svg
      viewBox="0 0 20 20"
      aria-hidden="true"
      className={`${className} shrink-0`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {filling && <path d={filling} fill="currentColor" fillOpacity="0.13" stroke="none" />}
      <path d={lines} />
    </svg>
  );
}
