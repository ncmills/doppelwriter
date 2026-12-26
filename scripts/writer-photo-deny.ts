// Writers whose portraits must never be fetched again. Owner ruling 2026-12-25 (Nick): these
// eight portraits have no licence and come down. Their pages and names stay; they show the
// site's existing no-photo object icon. scripts/sync-writer-photos.ts skips every name here
// before it looks anything up, so the next build cannot put a file back.
//
// To restore a portrait, first obtain a licence, then delete its entry here.

export const DENIED_WRITER_PHOTOS: Record<string, { reason: string; date: string }> = {
  "Ben Thompson": { reason: "no licence on file", date: "2026-12-25" },
  "David Ogilvy": { reason: "no licence on file", date: "2026-12-25" },
  "Paul Graham": { reason: "no licence on file", date: "2026-12-25" },
  "Mary Oliver": { reason: "no licence on file", date: "2026-12-25" },
  "Shane Parrish": { reason: "no licence on file", date: "2026-12-25" },
  "Alan Watts": { reason: "no licence on file", date: "2026-12-25" },
  "Lemony Snicket": { reason: "no licence on file", date: "2026-12-25" },
  "Richard Feynman": { reason: "no licence on file", date: "2026-12-25" },
};

export function isDeniedWriterPhoto(name: string): boolean {
  return Object.prototype.hasOwnProperty.call(DENIED_WRITER_PHOTOS, name);
}
