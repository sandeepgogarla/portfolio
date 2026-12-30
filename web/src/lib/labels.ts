import type { Schemas } from "./api";

// The words people read for the values that the database stores.

export const budgets: Record<Schemas["LeadIn"]["budget"], string> = {
  "": "Not sure yet",
  "under-1k": "Under $1,000",
  "1k-5k": "$1,000 to $5,000",
  "5k-15k": "$5,000 to $15,000",
  "over-15k": "Over $15,000",
};

export const leadStatuses: Record<Schemas["Lead"]["status"], string> = {
  new: "New",
  replied: "Replied",
  won: "Won",
  lost: "Lost",
  spam: "Spam",
};

export const messageStatuses: Record<Schemas["Signature"]["status"], string> = {
  pending: "Waiting",
  approved: "On the site",
  hidden: "Hidden",
};

export const workKinds: Record<Schemas["Work"]["kind"], string> = {
  client: "Client work",
  product: "Product",
  project: "Side project",
};

/** What stands before the title of something that happened. */
export const eventVerbs: Record<Schemas["YearReport"]["events"][number]["kind"], string> = {
  shipped: "Shipped ",
  wrote: "Wrote ",
  log: "",
};

export const workStatuses: Record<Schemas["Work"]["status"], string> = {
  idea: "Idea",
  building: "Building",
  live: "Live",
  paused: "Paused",
  retired: "Retired",
};
