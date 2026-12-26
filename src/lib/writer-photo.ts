import { WRITER_PHOTOS } from "@/lib/writer-photos";

// Filename slug used by scripts/sync-writer-photos.ts for public/writers/<slug>.<ext>:
// lowercase, apostrophes dropped, every other run of non-alphanumerics becomes one "-".
// (Not the same as the /write-like URL slug, which keeps dots: "c.s.-lewis".)
export function writerPhotoSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// The one place a writer name becomes a photo path. Returns undefined (caller keeps the
// fallback avatar) unless the mapped file's basename equals the writer's filename slug, so a
// crossed entry in WRITER_PHOTOS can never put one writer's photo on another writer.
export function resolveWriterPhoto(name: string): string | undefined {
  const url = WRITER_PHOTOS[name];
  if (!url) return undefined;
  const base = url.replace(/^\/writers\//, "").replace(/\.(jpe?g|png)$/i, "");
  return base === writerPhotoSlug(name) ? url : undefined;
}

// Portrait for a homepage / marketing voice sample. Goes through the same registry as every
// other surface, so a taken-down writer gets undefined (the no-photo object icon) instead of a
// hard-coded /writers/<slug>.jpg address that no longer exists.
export function voiceSamplePhotoUrl(sample: { writer: string }): string | undefined {
  return resolveWriterPhoto(sample.writer);
}
