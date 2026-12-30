import Image from "next/image";

/** The picture that belongs to a piece of work, or the first letter of its name. */
export function Logo({ src, name }: { src: string; name: string }) {
  const shape = "size-10 shrink-0 rounded-[0.625rem] border border-faint";
  return src ? (
    <Image
      src={src}
      alt=""
      width={40}
      height={40}
      unoptimized={!src.startsWith("/") || src.endsWith(".svg")}
      className={`${shape} object-cover`}
    />
  ) : (
    <span aria-hidden="true" className={`${shape} grid place-items-center bg-tint text-lg font-bold text-accent`}>
      {[...name][0]?.toUpperCase()}
    </span>
  );
}
