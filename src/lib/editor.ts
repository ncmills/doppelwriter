import { firstTextBlock, warnIfTruncated, NO_THINKING_SONNET } from "@/lib/model-text";
import Anthropic from "@anthropic-ai/sdk";
import { diffWords } from "diff";
import { sql } from "./db";
import { CLAUDE_MODEL } from "./models";
import { logLlmUsage, logLlmStreamUsage } from "./llm-usage-log";
import { getVoiceSystemPrompt } from "./voice-prompt";

const client = new Anthropic();

const TOO_LONG_NOTE =
  "\n\n[This draft is too long to edit in one go. The text above is unfinished. Try it in two parts.]";

export interface DiffChunk {
  value: string;
  added?: boolean;
  removed?: boolean;
}

export function computeDiff(original: string, edited: string): DiffChunk[] {
  return diffWords(original, edited).map((part) => ({
    value: part.value,
    added: part.added || undefined,
    removed: part.removed || undefined,
  }));
}

export async function* editDraft(
  draft: string,
  profileId: number,
  instructions?: string
): AsyncGenerator<string> {
  const systemPrompt = await getVoiceSystemPrompt(profileId, "transform");

  // Strip HTML tags if present (from .docx uploads) so the AI works with clean text
  const cleanDraft = draft.replace(/<[^>]+>/g, (tag) => {
    if (tag.match(/<br\s*\/?>/i)) return "\n";
    if (tag.match(/<\/?(p|div|h[1-6]|blockquote|li)\b/i)) return "\n";
    return "";
  }).replace(/\n{3,}/g, "\n\n").trim();

  const baseInstruction = `Transform this text into the author's voice. Keep the same ideas, but rewrite EVERY sentence. Change the word choices, sentence rhythms, paragraph structure, and tone to match the author's profile above.

Do NOT preserve the original phrasing. Do NOT keep sentences that don't sound like this author. Rewrite aggressively — the reader should not be able to tell this was ever written by someone else.${instructions ? `\n\nAdditional instructions: ${instructions}` : ""}

Return ONLY the rewritten text. No commentary, no explanations, no preamble.

---

${cleanDraft}`;

  const userMessage = baseInstruction;

  const stream = client.messages.stream({
    model: CLAUDE_MODEL,
    ...NO_THINKING_SONNET,
    max_tokens: 8192,
    system: [
      { type: "text", text: systemPrompt, cache_control: { type: "ephemeral" } },
    ],
    messages: [{ role: "user", content: userMessage }],
  });

  for await (const event of stream) {
    if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
      yield event.delta.text;
    }
  }
  await logLlmStreamUsage("lib:editor.editDraft", CLAUDE_MODEL, stream);
  const final = await stream.finalMessage();
  if (final?.stop_reason === "max_tokens") yield TOO_LONG_NOTE;
}

export async function* reviseDraft(
  original: string,
  currentEdit: string,
  feedback: string,
  profileId: number
): AsyncGenerator<string> {
  const systemPrompt = await getVoiceSystemPrompt(profileId, "transform");

  const stream = client.messages.stream({
    model: CLAUDE_MODEL,
    ...NO_THINKING_SONNET,
    max_tokens: 8192,
    system: [
      { type: "text", text: systemPrompt, cache_control: { type: "ephemeral" } },
    ],
    messages: [
      { role: "user", content: `Transform this text into the author's voice. Rewrite every sentence. Return ONLY the rewritten text:\n\n${original}` },
      { role: "assistant", content: currentEdit },
      { role: "user", content: `Revise based on this feedback: ${feedback}\n\nReturn ONLY the complete revised text. No commentary. Continue writing in the author's voice.` },
    ],
  });

  for await (const event of stream) {
    if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
      yield event.delta.text;
    }
  }
  await logLlmStreamUsage("lib:editor.reviseDraft", CLAUDE_MODEL, stream);
  const final = await stream.finalMessage();
  if (final?.stop_reason === "max_tokens") yield TOO_LONG_NOTE;
}

// ── Edit Feedback Loop ──────────────────────────────────────────────────────

export async function recordCorrection(
  userId: string,
  profileId: number,
  aiOutput: string,
  userVersion: string,
  correctionType: "manual_edit" | "accept" | "revision_feedback",
  revisionFeedback?: string
): Promise<void> {
  if (!aiOutput || !userVersion) return;

  const db = sql();

  if (correctionType === "accept" && aiOutput === userVersion) {
    await db`
      INSERT INTO voice_corrections (user_id, profile_id, original_text, corrected_text, correction_type, lesson)
      VALUES (${userId}, ${profileId}, ${aiOutput.slice(0, 500)}, ${userVersion.slice(0, 500)}, 'accept', 'Output accepted as-is — voice was accurate')
    `;
    return;
  }

  let lesson = "";
  try {
    const analysis = await client.messages.create({
      model: CLAUDE_MODEL,
      ...NO_THINKING_SONNET,
      max_tokens: 300,
      messages: [
        {
          role: "user",
          content: `A user edited AI-generated text. Analyze what they changed and WHY in 1-2 concise sentences. Focus on style preferences — what should the AI do differently next time?

Frame your lesson POSITIVELY (what TO do, not what to avoid). Example: "Use shorter, punchier sentences" instead of "Don't write long sentences."

AI WROTE: "${aiOutput.slice(0, 800)}"
USER CHANGED TO: "${userVersion.slice(0, 800)}"
${revisionFeedback ? `USER'S FEEDBACK: "${revisionFeedback}"` : ""}

Respond with ONLY the lesson. No preamble.`,
        },
      ],
    });
    logLlmUsage("lib:editor.recordCorrection", CLAUDE_MODEL, analysis.usage);
    warnIfTruncated("lib:editor", analysis);
    lesson = firstTextBlock(analysis.content) ?? "";
  } catch (err) {
    console.error(`Lesson extraction failed for profile ${profileId}:`, err);
    lesson = revisionFeedback || "Manual edit recorded";
  }

  await db`
    INSERT INTO voice_corrections (user_id, profile_id, original_text, corrected_text, correction_type, lesson)
    VALUES (${userId}, ${profileId}, ${aiOutput.slice(0, 2000)}, ${userVersion.slice(0, 2000)}, ${correctionType}, ${lesson})
  `;
}

export async function getCorrectionsCount(userId: string, profileId: number): Promise<number> {
  const db = sql();
  const [row] = await db`
    SELECT COUNT(*)::int as count FROM voice_corrections
    WHERE user_id = ${userId} AND profile_id = ${profileId}
  `;
  return row?.count || 0;
}
