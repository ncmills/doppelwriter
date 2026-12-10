import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { mdxComponents } from "./mdxComponents";

const render = (el: unknown) => renderToStaticMarkup(el as import("react").ReactElement);
const classOf = (html: string, tag: string) =>
  new RegExp(`<${tag}[^>]*class="([^"]*)"`).exec(html)?.[1] ?? "";

describe("blog overflow at 390px (MDX renderer)", () => {
  it("pre scrolls inside the column and wraps long prompt text", () => {
    const Pre = mdxComponents.pre as (p: object) => import("react").ReactElement;
    expect(Pre).toBeTypeOf("function");
    const html = render(Pre({ children: createElement("code", null, "long prompt") }));
    const cls = classOf(html, "pre");
    expect(cls).toContain("max-w-full");
    expect(cls).toContain("overflow-x-auto");
    expect(cls).toContain("whitespace-pre-wrap");
    expect(cls).toContain("break-words");
  });

  it("code inside a pre does not force white-space: pre", () => {
    const Pre = mdxComponents.pre as (p: object) => import("react").ReactElement;
    const html = render(Pre({ children: createElement("code", null, "x") }));
    expect(classOf(html, "pre")).toContain("[&amp;_code]:whitespace-pre-wrap");
  });

  it("table wrapper scrolls horizontally within the column", () => {
    const Table = mdxComponents.table as (p: object) => import("react").ReactElement;
    const cls = classOf(render(Table({ children: null })), "div");
    expect(cls).toContain("overflow-x-auto");
    expect(cls).toContain("max-w-full");
  });
});

describe("blog overflow at 390px (hand-authored .prose posts)", () => {
  const css = readFileSync(join(__dirname, "../../app/globals.css"), "utf8");
  it("wraps pre and scrolls tables", () => {
    expect(css).toMatch(/\.prose pre\s*{[^}]*white-space:\s*pre-wrap/);
    expect(css).toMatch(/\.prose table\s*{[^}]*overflow-x:\s*auto/);
  });
});
