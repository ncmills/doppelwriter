import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

// Keeps .env.example in sync with every `process.env.NAME` read in the repo's
// code (src/, scripts/, root configs). Test files are excluded.
const ROOT = path.resolve(__dirname, "..", "..");
const SRC = path.join(ROOT, "src");
const ENV_EXAMPLE = path.join(ROOT, ".env.example");
const GITIGNORE = path.join(ROOT, ".gitignore");

const ALLOWLIST = new Set(["NODE_ENV", "NEXT_RUNTIME"]);
const isAllowed = (name: string) => ALLOWLIST.has(name) || name.startsWith("VERCEL_");

// Directories never scanned: dependencies, VCS and build output.
const SKIP_DIRS = new Set(["node_modules", ".git", ".next", ".vercel"]);
// Deliberately excluded subtree. Skipped on purpose, not silently dropped.
const SKIP_PATHS = new Set([path.join(SRC, "_archive")]);

// A `process.env` that is not followed by `.NAME`: `process.env[n]`, `process.env`, `process.env?.x`.
const BARE_ENV = /process\.env(?!\.[A-Z_0-9]+\b)/;
// An env-example line that carries a value, with or without whitespace after `=`.
const VALUE_LINE = /^[A-Z_0-9]+=\s*\S/;

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name) || SKIP_PATHS.has(full)) continue;
      out.push(...sourceFiles(full));
    } else if (/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

function envNamesInRepo(): Set<string> {
  const names = new Set<string>();
  for (const file of sourceFiles(ROOT)) {
    const text = fs.readFileSync(file, "utf8");
    for (const m of text.matchAll(/process\.env\.([A-Z_0-9]+)/g)) names.add(m[1]);
  }
  return names;
}

function bareEnvUsesInSrc(): string[] {
  const hits: string[] = [];
  for (const file of sourceFiles(SRC)) {
    const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
    lines.forEach((line, i) => {
      if (BARE_ENV.test(line)) {
        hits.push(`${path.relative(ROOT, file)}:${i + 1}`);
      }
    });
  }
  return hits;
}

function exampleLines(): string[] {
  if (!fs.existsSync(ENV_EXAMPLE)) throw new Error(".env.example is missing at the repo root");
  return fs.readFileSync(ENV_EXAMPLE, "utf8").split(/\r?\n/);
}

describe(".env.example", () => {
  it("declares every process.env name read in the repo", () => {
    const keys = new Set(
      exampleLines()
        .map((l) => l.match(/^([A-Z_0-9]+)=/)?.[1])
        .filter((k): k is string => Boolean(k)),
    );
    const missing = [...envNamesInRepo()].filter((n) => !isAllowed(n) && !keys.has(n)).sort();
    expect(missing).toEqual([]);
  });

  it("never carries a value", () => {
    const withValues = exampleLines().filter((l) => VALUE_LINE.test(l));
    expect(withValues).toEqual([]);
  });

  it("detects a value written after `= ` (space)", () => {
    expect(VALUE_LINE.test("LEAK_TEST= sk-live-123")).toBe(true);
    expect(VALUE_LINE.test("LEAK_TEST=")).toBe(false);
    expect(VALUE_LINE.test("LEAK_TEST=   ")).toBe(false);
  });

  it("detects a dynamic process.env read in src", () => {
    expect(BARE_ENV.test("const v = process.env[name];")).toBe(true);
    expect(BARE_ENV.test("const v = process.env.DATABASE_URL;")).toBe(false);
    expect(bareEnvUsesInSrc()).toEqual([]);
  });

  it("keeps the example file out of .gitignore's env rule", () => {
    expect(fs.readFileSync(GITIGNORE, "utf8")).toMatch(/^!\.env\.example$/m);
  });
});
