import { letterIcon } from "@/lib/social-image";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** For the home screen of a phone, which rounds the corners itself. */
export default function AppleIcon() {
  return letterIcon({ side: size.width, round: false });
}
