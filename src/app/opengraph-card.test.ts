import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import Image, { alt } from "./opengraph-image";

const dir = join(process.cwd(), "src/app");
const png = readFileSync(join(dir, "opengraph-card.png"));
const src = readFileSync(join(dir, "opengraph-image.tsx"), "utf8");

describe("link preview picture", () => {
  it("is a 1200 by 630 PNG under 300 KB", () => {
    expect(png.subarray(1, 4).toString()).toBe("PNG");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    expect(png.length).toBeLessThan(300 * 1024);
  });
  it("is what the route serves", async () => {
    const res = await Image();
    expect(Buffer.from(await res.arrayBuffer()).equals(png)).toBe(true);
  });
  it("has its cache-buster line in step with the picture", () => {
    expect(src).toContain("card sha256: " + createHash("sha256").update(png).digest("hex").slice(0, 16));
  });
  it("says what it shows", () => {
    expect(alt).toBe("DoppelWriter: the double D mark and one line of handwriting struck twice. Write in anyone's voice.");
  });
});
