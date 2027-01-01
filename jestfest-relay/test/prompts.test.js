// Checks every prompt and card for mistakes, so a typo can't reach a game.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PROMPTS, RESPONSES } from "../src/games/potholes-deck.js";
import { SHARED, blanks } from "../src/games/shared-prompts.js";
import { REMOVED } from "../src/games/potholes-removed.js";

const DECKS = ["lds", "family-friendly", "unhinged"];

function check(name, list, most) {
  test(name, () => {
    const seen = new Set();
    for (const row of list) {
      const where = `${name}: ${JSON.stringify(row)}`;
      assert.ok(Array.isArray(row) && (row.length === 2 || (row.length === 3 && row[2] === 1)), `needs ["text", "deck"] or ["text", "deck", 1]. ${where}`);
      assert.ok(typeof row[0] === "string" && row[0].trim() && row[0].length <= 200, `text is missing or too long. ${where}`);
      assert.ok(DECKS.includes(row[1]), `deck must be one of ${DECKS.join(", ")}. ${where}`);
      assert.ok(blanks(row[0]) <= most, `too many blanks. ${where}`);
      assert.ok(!/(^|[^_])_{1,2}([^_]|$)/.test(row[0]), `a blank needs at least 3 underscores. ${where}`);
      assert.ok(!seen.has(row[0].toLowerCase()), `listed twice. ${where}`);
      seen.add(row[0].toLowerCase());
    }
  });
}

check("Potholes prompts", PROMPTS, 2);
check("Potholes cards", RESPONSES, 0);
check("shared prompts", SHARED, 2);

test("a shared prompt isn't also in Potholes' own list", () => {
  const own = new Set(PROMPTS.map((p) => p[0].toLowerCase()));
  for (const [text] of SHARED) assert.ok(!own.has(text.toLowerCase()), text);
});

test("blocked cards are plain text", () => { for (const t of REMOVED) assert.equal(typeof t, "string"); });
