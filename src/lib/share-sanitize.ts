import sanitizeHtml from "sanitize-html";

// Same tag allow-list as the client editor (RichEditor.tsx), plus blockquote,
// which the /s/[id] prose styles render. Server-side so a direct POST to
// /api/share cannot bypass it (launch-readiness #20).
// sanitize-html, not isomorphic-dompurify: on Vercel, isomorphic-dompurify loads jsdom, which
// fails at import (ERR_REQUIRE_ESM in its css deps) and 500s every /s/[id] page (390 gate, 11-28).
const ALLOWED_TAGS = ["b", "i", "u", "strong", "em", "a", "p", "br", "h1", "h2", "h3", "ul", "ol", "li", "span", "div", "blockquote"];

export function sanitizeShareHtml(html: string): string {
  return sanitizeHtml(String(html ?? ""), {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: { a: ["href"] },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesAppliedToAttributes: ["href"],
    allowProtocolRelative: false,
    disallowedTagsMode: "discard",
  });
}
