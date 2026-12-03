import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

// Keeps .env.example in sync with every `process.env.NAME` read under src/.
const ROOT = path.resolve(__dirname, "..", "..");
const SRC = path.join(ROOT, "src");
const ENV_EXAMPLE = path.join(ROOT, ".env.example");

const ALLOWLIST = new Set(["NODE_ENV", "NEXT_RUNTIME"]);
const isAllowed = (name: string) => ALLOWLIST.has(name) || name.startsWith("VERCEL_");

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (full === path.join(SRC, "_archive")) continue;
      out.push(...sourceFiles(full));
    } else if (/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

function envNamesInSrc(): Set<string> {
  const names = new Set<string>();
  for (const file of sourceFiles(SRC)) {
    const text = fs.readFileSync(file, "utf8");
    for (const m of text.matchAll(/process\.env\.([A-Z_0-9]+)/g)) names.add(m[1]);
  }
  return names;
}

function exampleLines(): string[] {
  if (!fs.existsSync(ENV_EXAMPLE)) throw new Error(".env.example is missing at the repo root");
  return fs.readFileSync(ENV_EXAMPLE, "utf8").split(/\r?\n/);
}

describe(".env.example", () => {
  it("declares every process.env name read in src", () => {
    const keys = new Set(
      exampleLines()
        .map((l) => l.match(/^([A-Z_0-9]+)=/)?.[1])
        .filter((k): k is string => Boolean(k)),
    );
    const missing = [...envNamesInSrc()].filter((n) => !isAllowed(n) && !keys.has(n)).sort();
    expect(missing).toEqual([]);
  });

  it("never carries a value", () => {
    const withValues = exampleLines().filter((l) => /^[A-Z_0-9]+=\S/.test(l));
    expect(withValues).toEqual([]);
  });
});
