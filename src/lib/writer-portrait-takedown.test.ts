import { describe, it, expect } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { CURATED_WRITERS } from "@/lib/writer-data";
import { WRITER_PHOTOS } from "@/lib/writer-photos";
import { resolveWriterPhoto, voiceSamplePhotoUrl, writerPhotoSlug } from "@/lib/writer-photo";
import { VOICE_SAMPLES } from "@/lib/voice-samples";
import { DENIED_WRITER_PHOTOS, isDeniedWriterPhoto } from "../../scripts/writer-photo-deny";

// Owner ruling, 2026-12-25 (Nick, PORTRAITS lane): these eight portraits have no licence and
// come down. Their pages and names stay; they show the existing no-photo object icon.
const TAKEN_DOWN = [
  "Ben Thompson",
  "David Ogilvy",
  "Paul Graham",
  "Mary Oliver",
  "Shane Parrish",
  "Alan Watts",
  "Lemony Snicket",
  "Richard Feynman",
];

const ROOT = process.cwd();
const PUBLIC_WRITERS = path.join(ROOT, "public", "writers");

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...sourceFiles(p));
    else if (/\.(tsx?|jsx?|mjs|json|mdx?)$/.test(e.name)) out.push(p);
  }
  return out;
}

describe("writer portrait take-down (2026-12-25, no licence)", () => {
  it("the deny list names exactly the eight writers, each with a reason and a date", () => {
    expect(Object.keys(DENIED_WRITER_PHOTOS).sort()).toEqual([...TAKEN_DOWN].sort());
    for (const n of TAKEN_DOWN) {
      expect(DENIED_WRITER_PHOTOS[n].reason).toMatch(/no licence/i);
      expect(DENIED_WRITER_PHOTOS[n].date).toBe("2026-12-25");
    }
  });

  it("every denied name is a curated writer, so the deny list cannot drift from the catalog", () => {
    const curated = new Set(CURATED_WRITERS.map((w) => w.name));
    for (const n of TAKEN_DOWN) expect(curated.has(n)).toBe(true);
  });

  it("isDeniedWriterPhoto blocks the eight and nobody else", () => {
    for (const n of TAKEN_DOWN) expect(isDeniedWriterPhoto(n)).toBe(true);
    expect(isDeniedWriterPhoto("Joan Didion")).toBe(false);
    expect(isDeniedWriterPhoto("constructor")).toBe(false);
  });

  it("no image file for a denied writer is left in public/writers", () => {
    const left = readdirSync(PUBLIC_WRITERS).filter((f) =>
      TAKEN_DOWN.some((n) => f.replace(/\.[a-z]+$/i, "") === writerPhotoSlug(n)),
    );
    expect(left).toEqual([]);
  });

  it("manifest.json has no entry for a denied writer", () => {
    const manifest = JSON.parse(readFileSync(path.join(PUBLIC_WRITERS, "manifest.json"), "utf-8")) as Record<string, unknown>;
    for (const n of TAKEN_DOWN) expect(manifest[writerPhotoSlug(n)]).toBeUndefined();
  });

  it("WRITER_PHOTOS and resolveWriterPhoto give no portrait for a denied writer", () => {
    for (const n of TAKEN_DOWN) {
      expect(WRITER_PHOTOS[n]).toBeUndefined();
      expect(resolveWriterPhoto(n)).toBeUndefined();
    }
  });

  it("the homepage and marketing voice samples never point at a missing file", () => {
    for (const s of VOICE_SAMPLES) {
      const url = voiceSamplePhotoUrl(s);
      if (url === undefined) continue;
      expect(existsSync(path.join(ROOT, "public", url)), `${s.writer} -> ${url}`).toBe(true);
    }
  });

  it("voice samples for writers who keep their portrait are unchanged", () => {
    for (const s of VOICE_SAMPLES) {
      if (isDeniedWriterPhoto(s.writer)) continue;
      expect(voiceSamplePhotoUrl(s)).toBe(`/writers/${s.photoSlug}.jpg`);
    }
  });

  it("sync-writer-photos consults the deny list before it fetches anything", () => {
    const src = readFileSync(path.join(ROOT, "scripts", "sync-writer-photos.ts"), "utf-8");
    expect(src).toMatch(/import \{[^}]*isDeniedWriterPhoto[^}]*\} from "\.\/writer-photo-deny"/);
    const guard = src.indexOf("if (isDeniedWriterPhoto(name))");
    const fetchCall = src.indexOf("await ensureLocal(name, existing)");
    expect(guard).toBeGreaterThan(-1);
    expect(guard).toBeLessThan(fetchCall);
  });

  it("no source, data or content file still names a denied portrait address", () => {
    const dirs = ["src", "content"].map((d) => path.join(ROOT, d)).filter((d) => existsSync(d));
    const hits: string[] = [];
    for (const dir of dirs) {
      for (const f of sourceFiles(dir)) {
        const text = readFileSync(f, "utf-8");
        for (const n of TAKEN_DOWN) {
          const addr = `/writers/${writerPhotoSlug(n)}.`;
          if (text.includes(addr)) hits.push(`${path.relative(ROOT, f)} -> ${addr}`);
        }
      }
    }
    expect(hits).toEqual([]);
  });
});
