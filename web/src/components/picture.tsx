import Image from "next/image";

/** The widest a picture gets: the column of a post. */
const sizes = "(max-width: 43.5rem) 100vw, 41rem";

/**
 * A picture from public/ is resized to fit the screen. One from another site is shown as it is.
 *
 * With `cover` it fills a 16:9 frame. Without it, it keeps its own shape. 1312 by 738 is then only
 * the space the browser reserves until it knows better.
 */
export function Picture({
  src,
  alt,
  title,
  cover = false,
}: {
  src: string;
  alt: string;
  title?: string;
  cover?: boolean;
}) {
  return (
    <Image
      src={src}
      alt={alt}
      title={title}
      width={1312}
      height={738}
      sizes={sizes}
      unoptimized={!src.startsWith("/") || src.endsWith(".svg")}
      loading={cover ? "eager" : "lazy"}
      fetchPriority={cover ? "high" : "auto"}
      className={`w-full rounded-xl ${cover ? "aspect-video object-cover" : "h-auto"}`}
    />
  );
}
