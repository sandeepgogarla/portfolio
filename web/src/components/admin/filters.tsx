import Link from "next/link";

/** Shows a part of a list. The first choice is what you see without choosing. */
export function Filters({
  path,
  options,
  current,
}: {
  path: string;
  options: Record<string, string>;
  current: string;
}) {
  const [first] = Object.keys(options);
  return (
    <nav aria-label="Filter" className="mt-4">
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[0.9375rem]">
        {Object.entries(options).map(([value, label]) => (
          <li key={value}>
            <Link
              href={value === first ? path : `${path}?status=${value}`}
              aria-current={value === current ? "true" : undefined}
              className="text-muted decoration-accent decoration-2 underline-offset-[0.4em] hover:text-ink aria-[current=true]:text-ink aria-[current=true]:underline"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
