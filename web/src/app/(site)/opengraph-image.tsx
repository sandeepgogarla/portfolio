import { getSite, getYear } from "@/lib/content";
import { socialImage } from "@/lib/social-image";

export const alt = "The title of this page, under a ruler with one mark for each day of the year.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Pages without a picture of their own use this one. */
export default async function Image() {
  const { profile } = await getSite();
  const report = await getYear(profile.focus_year);
  return socialImage({
    title: profile.name,
    text: profile.location ? `${profile.role} in ${profile.location}` : profile.role,
    marks: report?.events.map((event) => event.day),
  });
}
