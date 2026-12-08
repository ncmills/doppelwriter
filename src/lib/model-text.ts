// Anthropic may return non-text blocks (e.g. thinking) before the text block.
// Reading content[0] assumes the first block is text and breaks when it is not.
// firstTextBlock returns the text of the first block whose type is "text",
// or null when there is none (callers decide how to fail).
export type ModelContentBlock = { type: string; text?: unknown };

export function firstTextBlock(
  content: ReadonlyArray<ModelContentBlock | null | undefined> | null | undefined
): string | null {
  if (!Array.isArray(content)) return null;
  for (const block of content) {
    if (block && block.type === "text" && typeof block.text === "string") {
      return block.text;
    }
  }
  return null;
}
