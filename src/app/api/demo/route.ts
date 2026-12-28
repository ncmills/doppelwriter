import { NextRequest } from "next/server";
import { NO_THINKING_SONNET } from "@/lib/model-text";
import { allowAnon, RateLimitUnavailable } from "@/lib/anon-rate-limit";
import { DEFAULT_DEMO_WRITER, resolveDemoWriter } from "@/lib/demo-writer";
import { sql } from "@/lib/db";
import Anthropic from "@anthropic-ai/sdk";
import { CLAUDE_MODEL } from "@/lib/models";
import { logLlmUsage } from "@/lib/llm-usage-log";
import { warnIfTruncated } from "@/lib/model-text";
import { CEILING_MESSAGE, costUsd, isOverCeiling, recordSpend, spentTodayUsd } from "@/lib/ai-spend";

const client = new Anthropic();


const DEFAULT_BRIEF =
  "Write a paragraph about why the best ideas come when you're not trying";
const MAX_BRIEF_CHARS = 500;
// DW-02: the demo stops at max_tokens. Say so plainly instead of stopping
// mid-sentence with no notice.
const DEMO_PREVIEW_NOTE =
  "\n\nPreview: this is the first part. Create an account to write the full piece.";

export const maxDuration = 60;

function sanitizeBrief(raw: unknown): string {
  if (typeof raw !== "string") return DEFAULT_BRIEF;
  const trimmed = raw.replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  if (!trimmed) return DEFAULT_BRIEF;
  return trimmed.slice(0, MAX_BRIEF_CHARS);
}

export async function POST(request: NextRequest) {
  // DURABLE RATE LIMIT (2026-08-29). This was a module-scope `Map`, i.e. a
  // counter per lambda instance that reset on every cold start — a limit in
  // name only, in front of an unauthenticated Anthropic call. It now counts in
  // Postgres, keyed on an address the caller cannot forge, and FAILS CLOSED:
  // if we cannot tell whether this caller has already spent, the answer is no.
  try {
    const verdict = await allowAnon(request.headers, "demo");
    if (!verdict.allowed) {
      return new Response(
        JSON.stringify({ error: "Demo limit reached. Sign up for more!" }),
        { status: 429, headers: { "Content-Type": "application/json" } }
      );
    }
  } catch (e) {
    if (e instanceof RateLimitUnavailable) {
      console.error("[demo] rate-limit store unreachable — refusing", e);
      return new Response(
        JSON.stringify({ error: "Temporarily unavailable. Please try again shortly." }),
        { status: 503, headers: { "Content-Type": "application/json" } }
      );
    }
    throw e;
  }

  // Parse optional brief from body
  let brief = DEFAULT_BRIEF;
  let writer: string = DEFAULT_DEMO_WRITER;
  try {
    const contentType = request.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      const body = await request.json();
      brief = sanitizeBrief(body?.brief);
      writer = resolveDemoWriter(body?.writer);
    }
  } catch {
    // Ignore body parse errors — fall back to default
  }

  // Get the chosen writer's curated profile (allowlisted; default Hemingway)
  const db = sql();
  const [profile] = await db`
    SELECT system_prompt, profile_json, exemplar_passages, voice_overrides
    FROM style_profiles
    WHERE writer_name = ${writer} AND is_curated = TRUE
    LIMIT 1
  `;

  if (!profile) {
    // Not ready: say so, rather than speaking as a different writer.
    return new Response(
      JSON.stringify({ error: "That voice is not ready yet. Try another writer." }),
      { status: 409, headers: { "Content-Type": "application/json" } }
    );
  }

  let systemPrompt = writer === "Ernest Hemingway"
    ? "You are Ernest Hemingway. Write with his unmistakable style: short declarative sentences, minimal adjectives, concrete nouns, understated emotion."
    : `You are ${writer}. Write in this writer's style.`;
  if (profile.system_prompt) {
    systemPrompt = profile.system_prompt;
  }

  // DAILY CEILING (ANSWERS-1218-G): stop at 2.00 USD of AI spend per UTC day.
  // Plain line to the visitor, never an error page. Fails open only if the
  // spend read itself errors (logged), so a DB blip does not take the demo down.
  try {
    if (isOverCeiling(await spentTodayUsd())) {
      return new Response(JSON.stringify({ error: CEILING_MESSAGE }), {
        status: 429,
        headers: { "Content-Type": "application/json" },
      });
    }
  } catch (e) {
    console.error("[demo] spend read failed; serving", e);
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      try {
        const response = await client.messages.stream({
          model: CLAUDE_MODEL,
          ...NO_THINKING_SONNET,
          max_tokens: 300,
          system: [
            { type: "text", text: systemPrompt, cache_control: { type: "ephemeral" } },
          ],
          messages: [{ role: "user", content: brief }],
        });

        for await (const event of response) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            controller.enqueue(encoder.encode(event.delta.text));
          }
        }
        const msg = await response.finalMessage();
        logLlmUsage("/api/demo", CLAUDE_MODEL, msg?.usage);
        warnIfTruncated("/api/demo", msg);
        if (msg?.stop_reason === "max_tokens") {
          controller.enqueue(encoder.encode(DEMO_PREVIEW_NOTE));
        }
        await recordSpend(costUsd(CLAUDE_MODEL, msg?.usage));
        controller.close();
      } catch (err) {
        console.error("Demo stream error:", err);
        controller.enqueue(encoder.encode(`\n\n[ERROR: An error occurred. Please try again.]`));
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
