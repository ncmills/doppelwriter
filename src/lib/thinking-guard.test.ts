// RF1208J: models here think by default (haiku-5-5 always, sonnet-5-5 adaptively).
// A short-budget call that lets them think returns [thinking] + stop_reason=max_tokens
// and no text. Every messages.create/stream in src must spread NO_THINKING or
// NO_THINKING_SONNET, and none may send `temperature` (sonnet-5-5 400s on it).
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}
const files = walk(join(__dirname, "..")).filter((p) => /\.tsx?$/.test(p) && !/\.test\.tsx?$/.test(p) && !p.endsWith("lib/ai-spend.ts"));
// ai-spend.ts only passes on what its callers built, so the callers are what is counted.
const calls = (s: string) => (s.match(/(messages\.(create|stream)|\bmetered(Create|Text))\(/g) ?? []).length;

describe("every model call turns thinking off", () => {
  it("finds the call sites (positive control)", () => {
    expect(files.reduce((n, f) => n + calls(readFileSync(f, "utf8")), 0)).toBeGreaterThanOrEqual(18);
  });
  it.each(files.filter((f) => calls(readFileSync(f, "utf8")) > 0))("%s", (f) => {
    const s = readFileSync(f, "utf8");
    const spreads = (s.match(/\.\.\.NO_THINKING(_SONNET)?,/g) ?? []).length;
    expect(spreads).toBe(calls(s));
    expect(s).not.toMatch(/^\s*temperature:/m);
  });
});
