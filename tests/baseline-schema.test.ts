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

const norm = (x: string) => x.replace(/\s+/g, " ").trim().toLowerCase();

// Body of each CREATE TABLE (balanced parens), keyed by table name.
function createBodies(src: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of src.matchAll(/CREATE TABLE IF NOT EXISTS (\w+)\s*\(/g)) {
    let depth = 1, i = m.index! + m[0].length;
    const start = i;
    for (; i < src.length && depth > 0; i++) {
      if (src[i] === "(") depth++;
      else if (src[i] === ")") depth--;
    }
    out[m[1]] = src.slice(start, i - 1);
  }
  return out;
}
// Split on commas at paren depth 0.
function splitTop(body: string): string[] {
  const parts: string[] = [];
  let depth = 0, cur = "";
  for (const ch of body) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) { parts.push(cur); cur = ""; } else cur += ch;
  }
  parts.push(cur);
  return parts.map(norm).filter(Boolean);
}
// Per table: column -> normalised definition (type, NOT NULL, DEFAULT, UNIQUE, PK, REFERENCES),
// plus table-level constraints; ALTER ... ADD COLUMN folded in (last definition wins).
function schemaOf(src: string) {
  const out: Record<string, { cols: Record<string, string>; constraints: string[] }> = {};
  for (const [t, body] of Object.entries(createBodies(src))) {
    out[t] = { cols: {}, constraints: [] };
    for (const part of splitTop(body)) {
      if (/^(primary key|unique|foreign key|check|constraint)\b/.test(part)) out[t].constraints.push(part);
      else {
        const sp = part.indexOf(" ");
        out[t].cols[part.slice(0, sp)] = part.slice(sp + 1);
      }
    }
    out[t].constraints.sort();
  }
  for (const m of src.matchAll(/ALTER TABLE (\w+) ADD COLUMN IF NOT EXISTS (\w+) ([^`;]+)/g))
    out[m[1]].cols[m[2]] = norm(m[3]);
  return out;
}
// [child, parent] for every REFERENCES (CREATE bodies and ALTER-added columns), self-refs excluded.
function fkEdges(src: string): [string, string][] {
  const edges: [string, string][] = [];
  for (const [t, body] of Object.entries(createBodies(src)))
    for (const m of body.matchAll(/REFERENCES (\w+)/g)) if (m[1] !== t) edges.push([t, m[1]]);
  for (const m of src.matchAll(/ALTER TABLE (\w+) ADD COLUMN[^;`]*REFERENCES (\w+)/g))
    if (m[1] !== m[2]) edges.push([m[1], m[2]]);
  return edges;
}

describe("baseline migration matches db.ts", () => {
  const code = tablesOf(dbTs);
  it("db.ts defines 18 tables", () => expect(code).toHaveLength(18));
  it("every db.ts table is in the up SQL and vice versa (18 == 18)", () => {
    expect(tablesOf(up)).toEqual(code);
  });
  it("every db.ts index is in the up SQL and vice versa", () => {
    expect(indexesOf(up)).toEqual(indexesOf(dbTs));
  });
  it("every table has identical normalised columns/constraints in db.ts and up SQL", () => {
    const a = schemaOf(dbTs);
    const b = schemaOf(up);
    expect(Object.keys(b).sort()).toEqual(Object.keys(a).sort());
    for (const t of Object.keys(a)) expect({ t, ...b[t] }).toEqual({ t, ...a[t] });
  });
  it("schema parser sees real columns (guards against an empty comparison)", () => {
    const u = schemaOf(up);
    expect(u.users.cols.password_hash).toBe("text not null");
    expect(u.users.cols.referral_code).toBe("text unique");
    expect(Object.keys(u.users.cols).length).toBeGreaterThanOrEqual(17);
  });
  it("down file drops exactly the 18 tables", () => {
    expect(dropsOf(down)).toEqual(code);
  });
  it("down drops every child before every parent, derived from all REFERENCES in up SQL", () => {
    const order = [...down.matchAll(/DROP TABLE IF EXISTS (\w+)/g)].map((m) => m[1]);
    const edges = fkEdges(up);
    expect(edges.length).toBeGreaterThanOrEqual(15);
    for (const [child, parent] of edges)
      expect(order.indexOf(child), `${child} before ${parent}`).toBeLessThan(order.indexOf(parent));
  });
});
