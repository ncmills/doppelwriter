import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";

vi.mock("next/font/local", () => ({ default: (o: { variable: string }) => ({ variable: `cls${o.variable}`, className: "" }) }));
vi.mock("@/app/globals.css", () => ({}));
vi.mock("@/components/SessionProvider", () => ({ default: ({ children }: { children: unknown }) => children }));
vi.mock("@/components/PostHogProvider", () => ({ default: ({ children }: { children: unknown }) => children }));
vi.mock("@/components/ui/motion/MotionProvider", () => ({ MotionProvider: ({ children }: { children: unknown }) => children }));
vi.mock("@vercel/analytics/react", () => ({ Analytics: () => null }));
vi.mock("@vercel/speed-insights/next", () => ({ SpeedInsights: () => null }));

// The font variables are read from the page root, so they must be set on <html>.
test("the loaded faces are set on the html element", async () => {
  const { default: RootLayout } = await import("@/app/layout");
  const html = renderToStaticMarkup(createElement(RootLayout, null, createElement("main", null, "x")));
  const tag = html.match(/<html\b[^>]*>/)![0];
  expect(tag).toContain("cls--font-sans-face");
  expect(tag).toContain("cls--font-display-face");
  expect(tag).toContain("cls--font-mono-face");
});
