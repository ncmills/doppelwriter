/**
 * Writers the homepage demo can speak as. Allowlisted so a client cannot
 * send an arbitrary name into the prompt or the profile lookup.
 */
export const DEMO_WRITERS = [
  "Ernest Hemingway",
  "Joan Didion",
  "Toni Morrison",
  "Dr. Seuss",
] as const;

export type DemoWriter = (typeof DEMO_WRITERS)[number];

export const DEFAULT_DEMO_WRITER: DemoWriter = "Ernest Hemingway";

/** Returns the requested writer if it is on the allowlist, else the default. */
export function resolveDemoWriter(raw: unknown): DemoWriter {
  if (typeof raw === "string" && (DEMO_WRITERS as readonly string[]).includes(raw)) {
    return raw as DemoWriter;
  }
  return DEFAULT_DEMO_WRITER;
}
