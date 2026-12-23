import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

// SEC-1: Next.js must be at or above the December 2026 security release (16.5.2).
const TARGET = [16, 5, 2];
const ge = (a: number[], b: number[]) => { for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i]; return true; };
const parts = (v: string) => v.replace(/^[^\d]*/, "").split(".").slice(0, 3).map((x) => parseInt(x, 10));

describe("next security level", () => {
  it("package.json pins next at or above 16.5.2", () => {
    const pkg = JSON.parse(readFileSync(path.resolve(__dirname, "../../package.json"), "utf8"));
    expect(ge(parts(pkg.dependencies.next), TARGET), `next ${pkg.dependencies.next}`).toBe(true);
  });
  it("the installed next is at or above 16.5.2", () => {
    const v = JSON.parse(readFileSync(path.resolve(__dirname, "../../node_modules/next/package.json"), "utf8")).version;
    expect(ge(parts(v), TARGET), `installed ${v}`).toBe(true);
  });
});
