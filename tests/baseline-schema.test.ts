import { readFileSync, existsSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string) => (existsSync(p) ? readFileSync(p, "utf8") : "");
const dbTs = read("src/lib/db.ts");
const up = read("migrations/0001_baseline.sql");
const down = read("migrations/0001_baseline.down.sql");

const names = (src: string, re: RegExp) =>
  [...src.matchAll(re)].map((m) => m[1]).sort();
const tablesOf = (s: string) =>
  names(s, /CREATE TABLE IF NOT EXISTS (\w+)/g);
const indexesOf = (s: string) =>
  names(s, /CREATE INDEX IF NOT EXISTS (\w+)/g);
const dropsOf = (s: string) => names(s, /DROP TABLE IF EXISTS (\w+)/g);

describe("baseline migration matches db.ts", () => {
  const code = tablesOf(dbTs);
  it("db.ts defines 18 tables", () => expect(code).toHaveLength(18));
  it("every db.ts table is in the up SQL and vice versa (18 == 18)", () => {
    expect(tablesOf(up)).toEqual(code);
  });
  it("every db.ts index is in the up SQL and vice versa", () => {
    expect(indexesOf(up)).toEqual(indexesOf(dbTs));
  });
  it("up SQL carries the ALTER-added columns", () => {
    for (const col of [
      "voice_overrides",
      "referral_code",
      "referred_by",
      "primary_task",
      "email_unsubscribed",
    ])
      expect(up).toContain(col);
  });
  it("down file drops exactly the 18 tables", () => {
    expect(dropsOf(down)).toEqual(code);
  });
  it("down drops children before parents (reverse FK order)", () => {
    const order = [...down.matchAll(/DROP TABLE IF EXISTS (\w+)/g)].map((m) => m[1]);
    const pos = (t: string) => order.indexOf(t);
    const fk: [string, string][] = [
      ["sample_profiles", "writing_samples"],
      ["sample_profiles", "style_profiles"],
      ["voice_corrections", "style_profiles"],
      ["favorites", "style_profiles"],
      ["drafts", "style_profiles"],
      ["style_profiles", "users"],
      ["writing_samples", "users"],
      ["email_verifications", "users"],
      ["referrals", "users"],
    ];
    for (const [child, parent] of fk) expect(pos(child)).toBeLessThan(pos(parent));
  });
});
