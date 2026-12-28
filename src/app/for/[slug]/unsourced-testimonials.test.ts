import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NICHES } from "../../../lib/niches";
import NichePage from "./page";

const OLD = ["Early DoppelWriter user", "A DoppelWriter user", "Most ghostwriters report"];

describe("niche pages show no unnamed testimonial or unsourced figure", () => {
  for (const n of NICHES) {
    it(`${n.slug} page`, async () => {
      const el = await NichePage({ params: Promise.resolve({ slug: n.slug }) });
      const html = renderToStaticMarkup(createElement(() => el));
      for (const s of OLD) expect(html).not.toContain(s);
      expect(html).toContain(n.faqs[0].q.split("'")[0]);
    });
  }
  it("no niche FAQ carries the unsourced figure", () => {
    expect(JSON.stringify(NICHES)).not.toContain("Most ghostwriters report");
  });
});
