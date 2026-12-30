/**
 * Next.js wants to know at least one address for each kind of page, even when there is no content yet.
 * No slug can look like this one, so it always ends up as "not found".
 */
export const atLeastOne = (params: { slug: string }[]) => (params.length > 0 ? params : [{ slug: "-" }]);
