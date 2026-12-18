#!/usr/bin/env node
// NO-PAID-TIERS-2 guard: fail the build if any page, component or content renders a
// subscribe/checkout/paid-plan element. Allowed: billing portal, Stripe webhook, the 410 checkout route.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = process.argv[2] || process.cwd();
const DIRS = ["src/app", "src/components", "src/lib", "content", "public"];
const EXCLUDE = [
  /\.test\.tsx?$/,
  // Allowed by the ruling: the billing portal, the Stripe webhook, the 410 checkout route,
  // and the legacy plan table they read. None of these render to a visitor.
  /^src\/app\/api\/stripe\/(portal|webhook|checkout)\/route\.ts$/,
  /^src\/lib\/stripe\.ts$/,
  /^src\/app\/api\/subscribe\/route\.ts$/, // free newsletter email-list signup
  /^src\/app\/api\/analytics\/route\.ts$/, // internal admin metrics (counts legacy pro users)
];
// Login-only account pages: legacy subscribers may still manage a subscription here.
const LOGIN_ONLY = [/^src\/app\/settings\//, /^src\/lib\/settings-billing\.ts$/];
// Extra rules for anything a visitor can read (page/layout files and content), checked in
// addition to RULES. Code (api routes, lib) may mention Stripe/billing; rendered copy may not.
const PUBLIC_FILE = /^(src\/app\/(?!api\/).*\/(page|layout)\.tsx|src\/app\/(page|layout)\.tsx|src\/components\/.*\.tsx|content\/.*\.mdx?)$/;
const PUBLIC_RULES = [
  [/\bbilling\b/i, "billing"],
  [/\bStripe\b/i, "Stripe"],
  [/\blorem\b/i, "lorem ipsum"],
  [/\bTODO\b/, "TODO"],
];
const RULES = [
  [/\bupgrade/i, "Upgrade prompt"],
  [/\bfree[\s-]+trial/i, "free trial"],
  // "subscribe" but not "unsubscribe" (email-list opt-out copy is legitimate).
  // "subscribers"/"subscribed" (a newsletter writer's audience) do not match.
  [/(^|[^\w-])(subscribe|subscription)\b/i, "subscribe/subscription"],
  [/\bpremium\b/i, "premium tier"],
  [/\bunlimited\b/i, "unlimited tier"],
  [/(^|[^\w-])Pro(\s+plan|\s+users?|\s+subscription|\s+tier)?\s*(<|"|\)|\.|,|:|—|$)|\bDoppelWriter Pro\b|\bGo Pro\b/m, "Pro plan reference"],
  [/\$(19|180|15)(\.00)?\b(?!\d)/, "plan price"],
  [/\/api\/stripe\/checkout/, "checkout call"],
  [/\bcheckout\b/i, "checkout element"],
  // SN 63 must-fix 4: tier/plan language that implies a paid plan exists.
  [/\bpaid[\s-]+(tiers?|plans?)\b/i, "paid tier"],
  [/\bfree[\s-]+(tiers?|plans?)\b/i, "free tier/plan (implies a paid one)"],
  [/\bplans?\b[^.\n]{0,40}\/pricing|\bpricing\b[^.\n]{0,40}\bplans?\b/i, "pricing plans"],
];
// Exact phrases that legitimately contain a rule word. Each is removed from the line before
// the RULES run, so anything else on the same line is still checked.
const ALLOW = [
  /\bManage or cancel subscription\b/g, // settings billing-portal button label (login-only page)
  /\/api\/subscribe\b/g, // free newsletter email-list signup endpoint (EmailCapture)
  /\bsubscription-cancellation email\b/g, // blog ai-break-up-text: describes a tone, not a plan
  /\bReaders subscribe to a \*person\*/g, // blog ai-clone-for-newsletter-writers: newsletter readers
  /\bnothing to subscribe to\b/g, // blog write-a-essay-for-me: states DoppelWriter is free
  /\bcan't upgrade the medium\b/g, // blog ai-break-up-text: figurative
  // src/lib/use-cases.ts sample prompts and tips about the user's own subject matter:
  /\bpremium wireless earbud\b/g,
  /\bsubscription fatigue\b/g,
  /\bMacBook Pro\b/g,
  /\bcall to action \(subscribe, leave a review\)/g,
  /\brecent upgrades\b/g,
  // Competitor plans in blog prose, on lines that do not name the competitor:
  /\bcustom styles work on the free tier; another says paid plans only\b/g, // match-my-writing-style: Claude's plans
  /\bawkward for whole essays on the free plan\b/g, // which-tone-tools: QuillBot's free plan
];

function walk(dir, out) {
  let entries;
  try { entries = readdirSync(dir); } catch { return out; }
  for (const e of entries) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(tsx|ts|mdx|md|txt)$/.test(e)) out.push(p);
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
      if ((rel.startsWith("content/") || rel.startsWith("src/lib/")) && /Grammarly|OpenAI|ChatGPT|Hemingway|MemoryLake|QuillBot/.test(line) && !/DoppelWriter/.test(line)) return;
      // Code comments in .ts/.tsx never render (TODO in a comment is a code note, not page copy).
      if (/\.tsx?$/.test(rel) && /^\s*(\/\/|\*|\/\*)/.test(line)) return;
      if (/\.tsx$/.test(rel) && /\{\/\*.*\*\/\}\s*$/.test(line)) return;
      const text = ALLOW.reduce((t, re) => t.replace(re, ""), line);
      const loginOnly = LOGIN_ONLY.some((r) => r.test(rel));
      const rules = loginOnly ? [] : PUBLIC_FILE.test(rel) ? [...RULES, ...PUBLIC_RULES] : RULES;
      for (const [re, why] of rules) {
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
