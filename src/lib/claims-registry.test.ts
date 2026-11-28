// Launch audit 13 + 18: the site promised "delete your data at any time from your
// settings" but settings has no delete control. This test fails if any src copy
// promises delete/erase from settings/account/dashboard while settings/page.tsx
// has no delete control.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

export const SELF_SERVE_DELETE =
  /\b(delete|erase|remove)\b[^.<]{0,80}\b(from|in|via|under)\s+(your\s+)?(account\s+)?(settings|dashboard|account page)\b/i;

export function hasDeleteControl(settingsSrc: string): boolean {
  return /delete (my |your )?account|method:\s*["']DELETE["']/i.test(settingsSrc);
}

function walk(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(tsx?|mdx?)$/.test(n) && !/\.test\./.test(n)) out.push(p);
  }
  return out;
}

export function selfServeDeletePromises(files: { file: string; text: string }[]) {
  const hits: string[] = [];
  for (const { file, text } of files)
    for (const sent of text.split(/(?<=[.!?])\s+/))
      if (SELF_SERVE_DELETE.test(sent)) hits.push(`${file}: ${sent.trim().slice(0, 160)}`);
  return hits;
}

describe("claims registry: account deletion copy", () => {
  it("no copy promises delete-from-settings while settings has no delete control", () => {
    const settings = readFileSync("src/app/settings/page.tsx", "utf8");
    if (hasDeleteControl(settings)) return;
    const files = [...walk("src"), ...walk("content")].map((file) => ({ file, text: readFileSync(file, "utf8") }));
    expect(selfServeDeletePromises(files)).toEqual([]);
  });

  it("positive control: the old sentences are caught", () => {
    const old = [
      { file: "page.tsx", text: "We don't use your content to train models. You can delete your data at any time from your settings." },
      { file: "how-it-works.tsx", text: "You can delete all your data at any time from your account settings." },
    ];
    expect(selfServeDeletePromises(old)).toHaveLength(2);
    expect(hasDeleteControl(readFileSync("src/app/settings/page.tsx", "utf8"))).toBe(false);
  });
});
