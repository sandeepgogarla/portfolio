import assert from "node:assert/strict";
import { test } from "node:test";

import {
  firstParagraph,
  formatAmount,
  formatDate,
  highlighted,
  inWords,
  plainText,
  plural,
  readingTime,
} from "./format.ts";
import { summarize } from "./summary.ts";

test("numbers look the way people write them", () => {
  const amount = (value: number, prefix = "", suffix = "") => formatAmount(value, { prefix, suffix });
  assert.equal(amount(1200), "1,200");
  assert.equal(amount(1200, "$"), "$1,200");
  assert.equal(amount(12.5, "$"), "$12.50");
  assert.equal(amount(-12.5, "₹"), "-₹12.50");
  assert.equal(amount(12.5, "", "%"), "12.5%");
  assert.equal(amount(3, "", "k"), "3k");
  assert.equal(amount(120, "", "stars"), "120 stars");
  assert.equal(plural(1, "post"), "1 post");
  assert.equal(plural(0, "new enquiry", "new enquiries"), "0 new enquiries");
  assert.equal(inWords(["design", "code", "hosting"]), "design, code and hosting");
});

test("a date stays the same date in every time zone", () => {
  const before = process.env.TZ;
  for (const zone of ["Pacific/Kiritimati", "Asia/Kolkata", "UTC", "Pacific/Pago_Pago"]) {
    process.env.TZ = zone;
    assert.equal(formatDate("2027-01-01"), "1 January 2027");
  }
  if (before === undefined) delete process.env.TZ;
  else process.env.TZ = before;
});

test("a description has no Markdown in it", () => {
  const intro = "I build **small** things, [some of them](/work) with `code`.\nStill the first.\n\nThe second.";
  assert.equal(firstParagraph(intro), "I build small things, some of them with code. Still the first.");
  assert.equal(firstParagraph("![A photo](/me.jpg) And text"), "A photo And text");
});

test("a headline has every second part in colour", () => {
  const headline = "I build *websites* and _web apps_.";
  assert.deepEqual(highlighted(headline), ["I build ", "websites", " and ", "web apps", "."]);
  assert.equal(plainText(headline), "I build websites and web apps.");
  assert.deepEqual(highlighted("2 * 3 is 6"), ["2 * 3 is 6"]);
  assert.deepEqual(highlighted("*Websites* that sell"), ["", "Websites", " that sell"]);
});

test("reading takes at least a minute", () => {
  assert.equal(readingTime("Short."), "1 min read");
  assert.equal(readingTime("word ".repeat(1100)), "5 min read");
});

test("a year in one sentence", () => {
  const counts = { products: 0, clients: 0, projects: 0, writing: 0 };
  assert.equal(summarize({ counts }), "What I plan to make, and what I made.");
  assert.equal(summarize({ counts: { ...counts, products: 1, writing: 5 } }), "1 product and 5 posts.");
});
