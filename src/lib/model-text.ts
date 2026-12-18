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

// ---------------------------------------------------------------------------
// 2026-12-08 (RF1208J): claude-haiku-5-5 THINKS BY DEFAULT. On /api/analyze the
// whole 1024-token budget went to a thinking block (stop_reason=max_tokens, zero
// text blocks) -> every request 500ed. Reproduced with a real call: default =>
// content [thinking], stop max_tokens; thinking disabled => content [text], end_turn.
// Spread NO_THINKING into every claude-haiku-5-5 call (short JSON jobs).
// claude-sonnet-5-5 does NOT think by default and REJECTS `temperature` (400
// "temperature is deprecated for this model") and thinking:{type:"disabled"}
// (it wants "between_tools"), so Sonnet calls send neither.
export const NO_THINKING = { thinking: { type: "disabled" as const } };

// Sonnet 5.5 thinks adaptively (observed: [thinking,text] with a system prompt) and
// rejects {type:"disabled"}; "between_tools" is its off switch. Not yet in SDK 0.79
// types, hence the cast. Proven with real create + stream calls (RF1208J).
export const NO_THINKING_SONNET = { thinking: { type: "between_tools" } } as unknown as typeof NO_THINKING;

type StopLike = { stop_reason?: string | null } | null | undefined;

// Log (never throw) when the model ran out of budget. Returns true if it did.
export function warnIfTruncated(label: string, response: StopLike): boolean {
  if (response?.stop_reason === "max_tokens") {
    console.warn(`[model] stop_reason=max_tokens route=${label} — output truncated or empty`);
    return true;
  }
  return false;
}

// Body + status for a response that carried no usable text block.
// Truncation is retryable (503); anything else keeps the original 500.
export function noTextFailure(stopReason: string | null | undefined): { status: number; error: string } {
  if (stopReason === "max_tokens") {
    return { status: 503, error: "The AI ran out of room before answering. Please try again." };
  }
  return { status: 500, error: "Unexpected response from AI." };
}
