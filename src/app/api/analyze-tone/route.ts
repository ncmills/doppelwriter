import { firstTextBlock, NO_THINKING, noTextFailure, warnIfTruncated } from "@/lib/model-text";
import { NextRequest } from "next/server";
import { allowAnon, RateLimitUnavailable } from "@/lib/anon-rate-limit";
import { CLAUDE_MODEL_LIGHT, getAnthropicClient } from "@/lib/models";
import { logLlmUsage } from "@/lib/llm-usage-log";
import { trackServerEvent } from "@/lib/track";
import { meteredCreate, refusalResponse } from "@/lib/ai-spend";


export const maxDuration = 60;

export async function POST(request: NextRequest) {
  // DURABLE RATE LIMIT (2026-08-29). This was a module-scope `Map`, i.e. a
  // counter per lambda instance that reset on every cold start — a limit in
  // name only, in front of an unauthenticated Anthropic call. It now counts in
  // Postgres, keyed on an address the caller cannot forge, and FAILS CLOSED:
  // if we cannot tell whether this caller has already spent, the answer is no.
  try {
    const verdict = await allowAnon(request.headers, "analyze-tone");
    if (!verdict.allowed) {
      return new Response(
        JSON.stringify({ error: "Rate limit exceeded. Try again in an hour." }),
        { status: 429, headers: { "Content-Type": "application/json" } }
      );
    }
  } catch (e) {
    if (e instanceof RateLimitUnavailable) {
      console.error("[analyze-tone] rate-limit store unreachable — refusing", e);
      return new Response(
        JSON.stringify({ error: "Temporarily unavailable. Please try again shortly." }),
        { status: 503, headers: { "Content-Type": "application/json" } }
      );
    }
    throw e;
  }

  // Parse and validate body
  let text: string;
  try {
    const body = await request.json();
    text = body.text;
  } catch {
    return new Response(
      JSON.stringify({ error: "Invalid request body." }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  if (!text || typeof text !== "string") {
    return new Response(
      JSON.stringify({ error: "Email text is required." }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  if (text.length < 10) {
    return new Response(
      JSON.stringify({ error: "Email must be at least 10 characters." }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  if (text.length > 5000) {
    return new Response(
      JSON.stringify({ error: "Email must be at most 5,000 characters." }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  try {
    const response = await meteredCreate(getAnthropicClient(), {
      model: CLAUDE_MODEL_LIGHT,
      max_tokens: 1024,
      ...NO_THINKING,
      messages: [
        {
          role: "user",
          content: `You are an expert email communication coach. Analyze the tone of this email and return ONLY valid JSON (no markdown fences) with these fields:

- overall: string — a concise 2-4 word tone label (e.g. "Professional & Warm", "Passive-Aggressive", "Too Formal", "Friendly & Casual", "Urgent & Direct", "Apologetic & Hesitant", "Cold & Transactional")
- scores: { warmth: number, formality: number, confidence: number, clarity: number } — each 1-10
- observations: string[] — exactly 3 specific observations about word choices, sentence patterns, or phrasing that shape the tone. Be concrete and reference actual words/phrases from the email.
- suggestion: string — one concise, actionable improvement suggestion

Email to analyze:
${text}`,
        },
      ],
    }, { visitor: true });
    logLlmUsage("/api/analyze-tone", CLAUDE_MODEL_LIGHT, response.usage);

    // First text block, not content[0]: the model may lead with a non-text block.
    warnIfTruncated("/api/analyze-tone", response);
    const rawText = firstTextBlock(response.content);
    if (rawText === null) {
      const f = noTextFailure(response.stop_reason);
      return new Response(
        JSON.stringify({ error: f.error }),
        { status: f.status, headers: { "Content-Type": "application/json" } }
      );
    }

    // Parse JSON — strip markdown fences if present
    let jsonText = rawText.trim();
    if (jsonText.startsWith("```")) {
      jsonText = jsonText.replace(/^```(?:json)?\n?/, "").replace(/\n?```$/, "");
    }

    const analysis = JSON.parse(jsonText);

    trackServerEvent("tone_check", { textLength: text.length });

    return new Response(JSON.stringify(analysis), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    const refused = refusalResponse(err);
    if (refused) return refused;
    console.error("Analyze tone error:", err);
    return new Response(
      JSON.stringify({ error: "Failed to analyze email tone. Please try again." }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}
