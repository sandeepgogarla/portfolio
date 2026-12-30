import type { Schemas } from "./api";
import { formatAmount, formatDate } from "./format.ts";
import { workKinds, workStatuses } from "./labels.ts";

// Everything you can edit in the admin, and how to ask for it. The types come from the Python models by
// way of the API, so a field that is missing here, or that no longer exists there, does not compile.

type Control<Value> = [Value] extends [boolean]
  ? { kind: "checkbox" }
  : [Value] extends [string[]]
    ? { kind: "tags" | "lines" }
    : [number] extends [Value]
      ? { kind: "number" }
      : [string] extends [Value]
        ? { kind: "line" | "text" | "markdown" | "date" | "email" } & (null extends Value
            ? { empty?: "null" }
            : unknown)
        : [Value] extends [string]
          ? { kind: "choice"; options: Record<Value, string> }
          : never;

type Described<Value> = Control<Value> & { label: string; hint?: string; required?: true };

type Fields<Item> = { [Name in keyof Item]-?: Described<Item[Name]> };

/** One field, once it no longer matters which item it belongs to. */
export type Field = {
  kind: "checkbox" | "tags" | "lines" | "number" | "line" | "text" | "markdown" | "date" | "email" | "choice";
  label: string;
  hint?: string;
  required?: boolean;
  empty?: "null";
  options?: Record<string, string>;
};

export type Item = Record<string, unknown>;

type Editable<Item> = {
  title: string;
  /** "Add a goal", "Delete this goal" */
  one: string;
  /** What the list says while it is empty. */
  empty: string;
  fields: Fields<Item>;
  /** What the form for a new one starts with. */
  start: Partial<Item>;
  /** One line in the list. */
  row: (item: Item) => { title: string; note: string };
  /** Where visitors see it, if they can. */
  page?: (item: Item) => string | null;
};

export type Collection = Omit<Editable<Item>, "fields"> & { fields: Record<string, Field> };

const describe = <Item>(collection: Editable<Item>) => collection as unknown as Collection;

const slug = {
  kind: "line",
  label: "Address",
  hint: "The last part of the web address, like my-first-post. Leave it empty to make one from the title.",
} as const;

const order = {
  kind: "number",
  label: "Order",
  hint: "Lower numbers come first.",
} as const;

const isPublic = { kind: "checkbox", label: "Show this on the site" } as const;

const cover = {
  kind: "line",
  label: "Picture",
  hint: "A file in web/public such as /cover.jpg, or a full address starting with https://",
} as const;

const coverAlt = {
  kind: "line",
  label: "Picture in words",
  hint: "For people who cannot see it. Needed when there is a picture.",
} as const;

const prefix = { kind: "line", label: "Before the number", hint: "For example $" } as const;
const suffix = { kind: "line", label: "After the number", hint: "For example % or stars" } as const;

const hiddenOr = (isPublic: boolean | undefined, note: string) => (isPublic === false ? "Hidden" : note);

export const collections = {
  log: describe<Schemas["LogEntry"]>({
    title: "Log",
    one: "log entry",
    empty: "Nothing in the log yet. Add the first small thing that went well.",
    fields: {
      title: { kind: "line", label: "What happened", required: true },
      day: { kind: "date", label: "Day", required: true },
      url: { kind: "line", label: "Link", hint: "A full address, or a page here such as /work/my-product" },
      is_public: isPublic,
    },
    start: { is_public: true },
    row: ({ title, day, is_public }) => ({ title, note: hiddenOr(is_public, formatDate(day)) }),
    page: ({ day }) => `/${day.slice(0, 4)}`,
  }),

  work: describe<Schemas["Work"]>({
    title: "Work",
    one: "piece of work",
    empty: "No work yet. Add a client project, a product or something you made for fun.",
    fields: {
      title: { kind: "line", label: "Title", required: true },
      summary: { kind: "line", label: "In one sentence", required: true },
      kind: { kind: "choice", label: "What it is", options: workKinds },
      status: { kind: "choice", label: "Status", options: workStatuses },
      started_on: { kind: "date", label: "Started on" },
      shipped_on: { kind: "date", label: "Shipped on", hint: "The day it counts towards your year." },
      outcome: {
        kind: "line",
        label: "What changed because of it",
        hint: "Clients read this first. Use a real number if you have one.",
      },
      client: { kind: "line", label: "Client", hint: "Only with their permission." },
      role: { kind: "line", label: "Your part", hint: "For example design and code" },
      stack: { kind: "tags", label: "Made with", hint: "Separate them with commas." },
      url: { kind: "line", label: "Web address" },
      repo: { kind: "line", label: "Address of the code" },
      logo: {
        ...cover,
        label: "Logo",
        hint: "A small square picture, such as /logos/shop.png. Without one, the first letter is shown.",
      },
      cover,
      cover_alt: coverAlt,
      body: { kind: "markdown", label: "The story", hint: "Written in Markdown." },
      slug,
      featured: { kind: "checkbox", label: "Show this on the home page" },
      is_public: isPublic,
      position: { ...order, hint: "Lower numbers come first. The newest comes first when they are equal." },
    },
    start: { kind: "client", status: "building", is_public: true },
    row: ({ title, status, is_public }) => ({ title, note: hiddenOr(is_public, workStatuses[status]) }),
    page: ({ slug, is_public }) => (is_public ? `/work/${slug}` : null),
  }),

  posts: describe<Schemas["Post"]>({
    title: "Writing",
    one: "post",
    empty: "No posts yet. Write about something you worked out this week.",
    fields: {
      title: { kind: "line", label: "Title", required: true },
      summary: {
        kind: "line",
        label: "In one sentence",
        hint: "Search engines and link previews show this.",
        required: true,
      },
      body: { kind: "markdown", label: "Text", hint: "Written in Markdown." },
      published_on: {
        kind: "date",
        label: "Published on",
        hint: "Leave it empty to keep this as a draft. With a day in the future, it appears on that day.",
      },
      tags: { kind: "tags", label: "Tags", hint: "Separate them with commas." },
      cover,
      cover_alt: coverAlt,
      slug,
    },
    start: {},
    row: ({ title, published_on }) => ({ title, note: published_on ? formatDate(published_on) : "Draft" }),
    page: ({ slug, published_on }) =>
      published_on && published_on <= new Date().toISOString().slice(0, 10) ? `/writing/${slug}` : null,
  }),

  goals: describe<Schemas["Goal"]>({
    title: "Goals",
    one: "goal",
    empty: "No goals yet. Three to five are enough for a year.",
    fields: {
      title: { kind: "line", label: "Goal", hint: "For example Publish posts", required: true },
      year: { kind: "number", label: "Year", required: true },
      target: { kind: "number", label: "Target", required: true },
      tracks: {
        kind: "choice",
        label: "Counted by",
        options: {
          manual: "Me, by hand",
          shipped: "Everything I ship",
          products: "Products I ship",
          projects: "Side projects I ship",
          clients: "Client projects I ship",
          writing: "Posts I publish",
          metric: "One of my numbers",
        },
      },
      metric: { kind: "line", label: "Which number", hint: "Only for “One of my numbers”.", empty: "null" },
      progress: { kind: "number", label: "Progress so far", hint: "Only for “Me, by hand”." },
      prefix,
      suffix,
      is_public: isPublic,
      position: order,
    },
    start: { is_public: true },
    row: (goal) => ({
      title: goal.title,
      note: hiddenOr(
        goal.is_public,
        `${formatAmount(Number(goal.target), { prefix: goal.prefix, suffix: goal.suffix })} in ${goal.year}`,
      ),
    }),
    page: ({ year }) => `/${year}`,
  }),

  metrics: describe<Schemas["Metric"]>({
    title: "Numbers",
    one: "number",
    empty: "No numbers yet. Add one you want to see grow, such as followers or monthly revenue.",
    fields: {
      label: { kind: "line", label: "Name", hint: "For example Followers", required: true },
      prefix,
      suffix,
      slug: { ...slug, label: "Short name", hint: "Goals use this. Leave it empty to make one from the name." },
      is_public: isPublic,
      position: order,
    },
    start: { is_public: true },
    row: ({ label, is_public }) => ({ title: label, note: hiddenOr(is_public, "") }),
  }),

  services: describe<Schemas["Service"]>({
    title: "Services",
    one: "service",
    empty: "No services yet. Say what somebody can hire you for.",
    fields: {
      title: { kind: "line", label: "Title", required: true },
      description: { kind: "text", label: "What the client gets" },
      price: { kind: "line", label: "Price", hint: "For example From $900. Leave it empty to show none." },
      position: order,
    },
    start: {},
    row: ({ title, price }) => ({ title, note: price }),
    page: () => "/hire",
  }),

  testimonials: describe<Schemas["Testimonial"]>({
    title: "Testimonials",
    one: "testimonial",
    empty: "No testimonials yet. Ask a client you did good work for.",
    fields: {
      quote: { kind: "text", label: "What they said", hint: "In their words.", required: true },
      author: { kind: "line", label: "Who said it", required: true },
      role: { kind: "line", label: "What they do", hint: "For example Founder, Harbour Bakery" },
      url: { kind: "line", label: "Their web address" },
      position: order,
    },
    start: {},
    row: ({ quote, author }) => ({ title: author, note: quote.length > 40 ? `${quote.slice(0, 40)}…` : quote }),
    page: () => "/hire",
  }),

  links: describe<Schemas["Link"]>({
    title: "Links",
    one: "link",
    empty: "No links yet. They appear as icons under your introduction.",
    fields: {
      label: { kind: "line", label: "Name", hint: "For example GitHub", required: true },
      url: { kind: "line", label: "Address", required: true },
      position: order,
    },
    start: {},
    row: ({ label, url }) => ({ title: label, note: url.replace(/^(https?:\/\/(www\.)?|mailto:)/, "") }),
    page: () => "/",
  }),
};

export type CollectionName = keyof typeof collections;

export const isCollection = (name: string): name is CollectionName => Object.hasOwn(collections, name);

export const profileFields = {
  name: { kind: "line", label: "Name", required: true },
  handle: { kind: "line", label: "Handle", hint: "Your name online. Only search engines see it." },
  role: { kind: "line", label: "What you do", hint: "For example Freelance web developer", required: true },
  location: { kind: "line", label: "Where you are" },
  headline: {
    kind: "line",
    label: "Headline",
    hint: "The big sentence at the top. Words between * are in colour. Without one, your name is there.",
  },
  intro: {
    kind: "text",
    label: "Introduction",
    hint: "Links and bold text in Markdown work. An empty line starts a new paragraph.",
    required: true,
  },
  story: { kind: "lines", label: "Your story", hint: "One line for each step. Links in Markdown work." },
  availability: {
    kind: "choice",
    label: "New work",
    options: { open: "Taking on work", limited: "Room for one more project", closed: "Not taking on work" },
  },
  availability_note: { kind: "line", label: "New work, in your own words" },
  email: { kind: "email", label: "Email", hint: "Shown on the site.", required: true },
  photo: { ...cover, label: "Photo", hint: "A file in web/public such as /me.jpg, or a full address." },
  resume: { kind: "line", label: "Résumé", hint: "A file in web/public such as /resume.pdf, or a full address." },
  pronunciation: { kind: "line", label: "How to say your name" },
  pronunciation_audio: { kind: "line", label: "A recording of your name", hint: "For example /name.mp3" },
  focus_year: { kind: "number", label: "Year your site counts", required: true },
  accent: {
    kind: "choice",
    label: "Colour",
    options: {
      blue: "Blue",
      violet: "Violet",
      pink: "Pink",
      red: "Red",
      orange: "Orange",
      green: "Green",
      teal: "Teal",
    },
  },
  timezone: { kind: "line", label: "Time zone", hint: "For example Asia/Kolkata", required: true },
  is_sample: {
    kind: "checkbox",
    label: "This is still sample content",
    hint: "Shows a note on every page and keeps search engines away.",
  },
} satisfies Fields<Schemas["Profile"]>;

const asSlug = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/\p{Mark}/gu, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/, "");

/** Turn what a form sent into what the API expects. The API checks the values. */
export function readForm(fields: Record<string, Field>, form: FormData): Item {
  const text = (name: string) => String(form.get(name) ?? "").trim();
  const list = (name: string, separator: string) =>
    text(name).split(separator).map((part) => part.trim()).filter(Boolean);
  const entries = Object.entries(fields).map(([name, { kind, empty }]): [string, unknown] => {
    const value = text(name);
    if (kind === "checkbox") return [name, form.has(name)];
    if (kind === "tags") return [name, list(name, ",")];
    if (kind === "lines") return [name, list(name, "\n")];
    // JSON leaves out "undefined", so the API uses its own default or says that it needs a value.
    if (kind === "number") return [name, value === "" ? undefined : value];
    if (value === "" && (kind === "date" || empty === "null")) return [name, null];
    return [name, value];
  });
  const item = Object.fromEntries(entries);
  if (item.slug === "") item.slug = asSlug(text("title") || text("label"));
  return item;
}
