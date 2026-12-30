import { Icon } from "./icons";

/** The sign of another site, or a globe if it has none here. The paths are in lib/brands.ts. */
export function BrandIcon({ path, className = "size-5" }: { path?: string; className?: string }) {
  return path ? (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" className={className}>
      <path d={path} />
    </svg>
  ) : (
    <Icon name="website" className={className} />
  );
}
