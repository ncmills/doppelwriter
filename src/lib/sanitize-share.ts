// Server-side sanitizer for shared drafts (launch audit item 20: stored XSS).
// Used at write (/api/share) AND render (/s/[id]) so rows stored before this
// fix are also made safe. Allows only the formatting tags RichEditor produces.
import DOMPurify from "isomorphic-dompurify";

export const SHARE_ALLOWED_TAGS = [
  "b", "i", "u", "strong", "em", "a", "p", "br",
  "h1", "h2", "h3", "ul", "ol", "li", "span", "div", "blockquote",
];
export const SHARE_ALLOWED_ATTR = ["href", "title", "target", "rel"];

export function sanitizeShareHtml(html: string): string {
  return DOMPurify.sanitize(String(html ?? ""), {
    ALLOWED_TAGS: SHARE_ALLOWED_TAGS,
    ALLOWED_ATTR: SHARE_ALLOWED_ATTR,
    ALLOWED_URI_REGEXP: /^(?:https?:|mailto:|\/|#)/i,
  });
}
