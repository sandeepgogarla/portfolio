/** The public address of the site, without a slash at the end. */
export const siteUrl = (
  process.env.SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`) ||
  "http://localhost:3000"
).replace(/\/$/, "");

export const absolute = (path: string) => (path.startsWith("/") ? `${siteUrl}${path}` : path);
