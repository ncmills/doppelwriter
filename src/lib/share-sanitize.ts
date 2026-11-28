import DOMPurify from "isomorphic-dompurify";

// Same tag allow-list as the client editor (RichEditor.tsx), plus blockquote,
// which the /s/[id] prose styles render. Server-side so a direct POST to
// /api/share cannot bypass it (launch-readiness #20).
const ALLOWED_TAGS = ["b", "i", "u", "strong", "em", "a", "p", "br", "h1", "h2", "h3", "ul", "ol", "li", "span", "div", "blockquote"];
const ALLOWED_ATTR = ["href"];

export function sanitizeShareHtml(html: string): string {
  return DOMPurify.sanitize(String(html ?? ""), { ALLOWED_TAGS, ALLOWED_ATTR });
}
