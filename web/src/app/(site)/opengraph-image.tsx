import { getSite, getYear } from "@/lib/content";
import { socialImage } from "@/lib/social-image";

export const alt = "The title of this page, above the year as a grid with one square for each day.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Pages without a picture of their own use this one. */
export default async function Image() {
  const { profile } = await getSite();
  const { headline, name, role, location, focus_year } = profile;
  const report = await getYear(focus_year);
  return socialImage({
    title: headline || name,
    text: location ? `${role} in ${location}` : role,
    days: report?.events.map((event) => event.day),
  });
}
