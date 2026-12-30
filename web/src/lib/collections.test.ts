import assert from "node:assert/strict";
import { test } from "node:test";

import { collections, profileFields, readForm } from "./collections.ts";

/** What the API gets when somebody fills in only these fields. */
function send(name: keyof typeof collections | "profile", filled: Record<string, string>) {
  const fields = name === "profile" ? profileFields : collections[name].fields;
  const form = new FormData();
  for (const [field, { kind }] of Object.entries(fields)) {
    // Browsers leave out a checkbox that is not ticked, and send every other field.
    if (kind !== "checkbox") form.set(field, "");
  }
  for (const [field, value] of Object.entries(filled)) form.set(field, value);
  return readForm(fields, form);
}

test("an address is made from the title when it is left empty", () => {
  const made = (title: string) => send("posts", { title }).slug;
  assert.equal(made("  Notes on Cards, part 2! "), "notes-on-cards-part-2");
  assert.equal(made("Café à la carte"), "cafe-a-la-carte");
  assert.equal(send("posts", { title: "Something", slug: "my-own" }).slug, "my-own");
  assert.equal(send("metrics", { label: "Monthly revenue" }).slug, "monthly-revenue");
});

test("empty fields say what they mean", () => {
  const post = send("posts", { title: "Something" });
  assert.equal(post.published_on, null); // a draft
  assert.equal(post.summary, ""); // the API explains what is missing
  assert.deepEqual(post.tags, []);
  assert.equal(send("log", { title: "Something" }).is_public, false);
  assert.equal(send("goals", {}).target, undefined); // left out, so that it is not sent as text
});

test("tags are separated by commas", () => {
  assert.deepEqual(send("posts", { tags: " design, ,code ," }).tags, ["design", "code"]);
});

test("a story has one line for each step", () => {
  // Browsers send a line break as two characters.
  assert.deepEqual(send("profile", { story: "First, this\r\n\r\n then that " }).story, ["First, this", "then that"]);
  assert.deepEqual(send("profile", {}).story, []);
});

test("every field has a label, and nobody has to fill in a checkbox", () => {
  const forms = [profileFields, ...Object.values(collections).map(({ fields }) => fields)];
  for (const [name, field] of forms.flatMap((fields) => Object.entries(fields))) {
    assert.ok(field.label, name);
    assert.ok(!(field.kind === "checkbox" && field.required), name);
  }
});
