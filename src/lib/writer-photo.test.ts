import { describe, it, expect } from "vitest";
import { readdirSync } from "node:fs";
import path from "node:path";
import { CURATED_WRITERS } from "@/lib/writer-data";
import { resolveWriterPhoto, writerPhotoSlug } from "@/lib/writer-photo";

// /write-like (the browse-all-writers page) rendered 0 <img>: it never looked a writer's photo
// up. It now does, through resolveWriterPhoto. Filename-based only: this proves slug == file
// basename, it cannot prove the face in the file is that writer.
const dir = path.join(process.cwd(), "public", "writers");
const onDisk = readdirSync(dir).filter((f) => /\.(jpe?g|png)$/i.test(f));
const bySlug = (slug: string) => onDisk.filter((f) => f.replace(/\.[a-z]+$/i, "") === slug);

function check(resolve: (name: string) => string | undefined) {
  const wrong: string[] = [];
  const seen = new Map<string, string>();
  const dupes: string[] = [];
  for (const w of CURATED_WRITERS) {
    const files = bySlug(writerPhotoSlug(w.name));
    const got = resolve(w.name);
    if (files.length === 0) {
      if (got !== undefined) wrong.push(`${w.name}: resolved ${got} but no file`);
    } else if (!got || !files.map((f) => `/writers/${f}`).includes(got)) {
      wrong.push(`${w.name}: expected one of ${files.join(",")}, got ${got}`);
    }
    if (got) {
      if (seen.has(got)) dupes.push(`${w.name} & ${seen.get(got)} -> ${got}`);
      seen.set(got, w.name);
    }
  }
  return { wrong, dupes };
}

describe("writer photo resolution (filename slug == writer slug)", () => {
  it("every writer with public/writers/<slug>.* resolves to it; writers without one resolve to nothing", () => {
    expect(check(resolveWriterPhoto).wrong).toEqual([]);
  });

  it("no two writers resolve to the same file", () => {
    expect(check(resolveWriterPhoto).dupes).toEqual([]);
  });

  it("positive control: the pre-fix behaviour (nothing resolved) is caught", () => {
    expect(check(() => undefined).wrong.length).toBeGreaterThan(100);
  });

  it("positive control: a shared file is caught", () => {
    expect(check(() => "/writers/abraham-lincoln.jpg").dupes.length).toBeGreaterThan(0);
  });
});
