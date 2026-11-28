#!/usr/bin/env node
// NO-PAID-TIERS-2 guard: fail the build if any page, component or content renders a
// subscribe/checkout/paid-plan element. Allowed: billing portal, Stripe webhook, the 410 checkout route.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = process.argv[2] || process.cwd();
const DIRS = ["src/app", "src/components", "content"];
const EXCLUDE = [/^src\/app\/api\//, /\.test\.tsx?$/];
const RULES = [
  [/\bupgrade/i, "Upgrade prompt"],
  [/\bfree[\s-]+trial/i, "free trial"],
  // "subscribe" but not "unsubscribe" (email-list opt-out copy is legitimate).
  [/(^|[^\w-])(subscribe|subscription)/i, "subscribe/subscription"],
  [/\bpremium\b/i, "premium tier"],
  [/\bunlimited\b/i, "unlimited tier"],
  [/(^|[^\w-])Pro(\s+plan|\s+users?|\s+subscription|\s+tier)?\s*(<|"|\)|\.|,|:|—|$)|\bDoppelWriter Pro\b|\bGo Pro\b/m, "Pro plan reference"],
  [/\$(19|180|15)(\.00)?\b(?!\d)/, "plan price"],
  [/\/api\/stripe\/checkout/, "checkout call"],
  [/\bcheckout\b/i, "checkout element"],
];
// Exact phrases that legitimately contain a rule word. Each is removed from the line before
// the RULES run, so anything else on the same line is still checked.
const ALLOW = [
  /\bexisting subscriptions?\b/gi, // legacy subscribers: manage/cancel in the billing portal (pricing, settings, privacy, terms)
  /\bAlready subscribed\?/g, // pricing page legacy-subscriber note
  /\bManage or cancel subscription\b/g, // settings billing-portal button label
  /\/api\/subscribe\b/g, // free newsletter email-list signup endpoint (EmailCapture)
  /\bsubscription-cancellation email\b/g, // blog ai-break-up-text: describes a tone, not a plan
  /\bReaders subscribe to a \*person\*/g, // blog ai-clone-for-newsletter-writers: newsletter readers
  /\bnothing to subscribe to\b/g, // blog write-a-essay-for-me: states DoppelWriter is free
  /\bcan't upgrade the medium\b/g, // blog ai-break-up-text: figurative
];

function walk(dir, out) {
  let entries;
  try { entries = readdirSync(dir); } catch { return out; }
  for (const e of entries) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(tsx|ts|mdx|md)$/.test(e)) out.push(p);
  }
  return out;
}

const hits = [];
for (const d of DIRS) {
  for (const f of walk(join(root, d), [])) {
    const rel = relative(root, f);
    if (EXCLUDE.some((r) => r.test(rel))) continue;
    readFileSync(f, "utf8").split("\n").forEach((line, i) => {
      if (/no-paid-guard:\s*allow/.test(line)) return;
      // Competitor facts in blog prose (their plan names/prices) are not DoppelWriter paid tiers.
      if (rel.startsWith("content/") && /Grammarly|OpenAI|ChatGPT|Hemingway|MemoryLake|QuillBot/.test(line) && !/DoppelWriter/.test(line)) return;
      const text = ALLOW.reduce((t, re) => t.replace(re, ""), line);
      for (const [re, why] of RULES) {
        if (re.test(text)) { hits.push(`${rel}:${i + 1} ${why}: ${line.trim().slice(0, 120)}`); break; }
      }
    });
  }
}
if (hits.length) {
  console.error(`no-paid-guard: FAIL, ${hits.length} paid element(s) rendered (NO-PAID-TIERS-2):`);
  for (const h of hits) console.error("  " + h);
  process.exit(1);
}
console.log("no-paid-guard: OK, no subscribe/checkout/paid-plan elements rendered");
