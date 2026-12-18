/**
 * Lowercase a use-case title for use inside a sentence ("Write a linkedin post" is wrong;
 * "Write a LinkedIn post" is right). Brand and proper-noun casing is kept; everything else
 * is lowercased, as before.
 */
const KEEP_CASE = ["LinkedIn", "ChatGPT", "DoppelWriter", "Slack", "iPhone"];

export function inlineTitle(title: string): string {
  let out = title.toLowerCase();
  for (const word of KEEP_CASE) {
    out = out.replace(new RegExp(`\\b${word.toLowerCase()}\\b`, "g"), word);
  }
  return out;
}
