// Run with: node --test tests/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { match, normalize } from "../web/match.js";

const data = JSON.parse(readFileSync(new URL("../web/data.json", import.meta.url), "utf8"));
const answers = (id) => data.prompts[id].answers;
const named = (id, guess) => {
  const r = match(guess, answers(id));
  return r.status === "match" ? answers(id)[r.index].name : r.status;
};

test("normalize strips case, punctuation and a leading 'the'", () => {
  assert.equal(normalize("The Princess's Secret Slide"), "princesss secret slide");
  assert.equal(normalize("  Bob-omb   Battlefield! "), "bob omb battlefield");
  assert.equal(normalize("Pokémon"), "pokemon");
});

test("abbreviations and full names both match", () => {
  assert.equal(named("goombas", "BoB"), "Bob-omb Battlefield");
  assert.equal(named("goombas", "bob-omb battlefield"), "Bob-omb Battlefield");
  assert.equal(named("goombas", "Tiny Huge Island"), "Tiny-Huge Island");
});

test("small typos are forgiven on long names only", () => {
  assert.equal(named("goombas", "tiny hug island"), "Tiny-Huge Island");
  assert.equal(named("goombas", "shiftng sand land"), "Shifting Sand Land");
  assert.equal(named("goombas", "bom"), "none");
});

test("short abbreviations don't match each other", () => {
  // BBH has no Goombas; one letter off BoB must not count.
  assert.equal(named("goombas", "bbh"), "none");
});

test("answers that aren't on the list are rejected", () => {
  assert.equal(named("goombas", "Lethal Lava Land"), "none");
  assert.equal(named("one-level-enemies", "Goomba"), "none");
  assert.equal(named("one-level-enemies", "Boo"), "none");
});

test("merged answers and aliases", () => {
  assert.equal(named("ground-pound", "hanging"), "Hanging from a ceiling");
  assert.equal(named("exclamation-box", "1up"), "1-Up Mushroom");
  assert.equal(named("numbered-stars", "four pillars"), "Stand Tall on the Four Pillars");
});

test("every answer matches its own name", () => {
  for (const [id, prompt] of Object.entries(data.prompts)) {
    for (const a of prompt.answers) assert.equal(named(id, a.name), a.name, `${id}: ${a.name}`);
  }
});

test("every answer has a known tier", () => {
  const tiers = new Set(data.tiers.map((t) => t.id));
  for (const prompt of Object.values(data.prompts)) {
    for (const a of prompt.answers) assert.ok(tiers.has(a.tier), a.name);
  }
});
