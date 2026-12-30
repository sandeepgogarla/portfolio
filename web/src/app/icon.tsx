import { letterIcon } from "@/lib/social-image";

export const size = { width: 96, height: 96 };
export const contentType = "image/png";

export default function Icon() {
  return letterIcon({ side: size.width, round: true });
}
