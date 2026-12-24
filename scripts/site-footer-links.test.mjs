// Job 25 (2026-12-24): the owner replaced the 2026-08-18 one-way ruling.
// DoppelWriter's site footer no longer links to AISSDI or I Don't Have A Will.
// Source-text check on the footer's code (comments stripped: only rendered
// output counts). Run with: node --test scripts/site-footer-links.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const raw = fs.readFileSync(new URL("../src/components/SiteFooter.tsx", import.meta.url), "utf8");
const code = raw.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

test("site footer does not mount the NetworkFooter sister-site strip", () => {
  assert.doesNotMatch(code, /NetworkFooter/);
});

test("site footer renders neither sister site", () => {
  assert.doesNotMatch(code, /aissdi/i);
  assert.doesNotMatch(code, /idonthaveawill/i);
  assert.doesNotMatch(code, /More free tools/);
  assert.doesNotMatch(code, /network-sites/);
});

test("site footer keeps its own bottom-bar links", () => {
  assert.match(code, /href="\/privacy"/);
  assert.match(code, /href="\/terms"/);
  assert.match(code, /mailto:info@doppelwriter\.com/);
});
