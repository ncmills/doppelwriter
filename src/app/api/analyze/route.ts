import { NextRequest } from "next/server";
import { allowAnon, RateLimitUnavailable } from "@/lib/anon-rate-limit";
import crypto from "crypto";
import { sql } from "@/lib/db";
import { CLAUDE_MODEL_LIGHT, getAnthropicClient } from "@/lib/models";
import { logLlmUsage } from "@/lib/llm-usage-log";
import { trackServerEvent } from "@/lib/track";
import { isTestRequest } from "@/lib/test-request";
import { allowGlobalAnalyze } from "@/lib/analyze-daily-cap";
import { firstTextBlock, NO_THINKING, noTextFailure, warnIfTruncated } from "@/lib/model-text";
import { meteredCreate, refusalResponse } from "@/lib/ai-spend";


export const maxDuration = 60;

// Fixed stub for test-flagged requests (same shape as a real analysis).
const TEST_STUB_ANALYSIS = {
  stub: true,
  sentenceLength: { average: 10, shortest: 4, longest: 18, variation: "medium" },
  vocabulary: { level: "moderate", uniqueWordRatio: 0.5, signatureWords: ["stub", "canned", "test"] },
  tone: { primary: "stub", secondary: "canned", formality: 5 },
  structure: { avgParagraphLength: "stub", usesFragments: false, listHeavy: false, preferredTransitions: ["stub"] },
  personality: { description: "STUB ANALYSIS: test-flagged request, Anthropic was not called.", strengths: ["stub"], quirks: ["stub"] },
  similarTo: ["STUB (test-flagged request)"],
};

export async function POST(request: NextRequest) {
  // Test-flagged (secret-gated x-sn-test-run): no rate-limit write, no Anthropic
  // spend, no DB row, no analytics. Validation below still runs.
  const isTest = isTestRequest(request);
  // DURABLE RATE LIMIT (2026-08-29). This was a module-scope `Map`, i.e. a
  // counter per lambda instance that reset on every cold start — a limit in
  // name only, in front of an unauthenticated Anthropic call. It now counts in
  // Postgres, keyed on an address the caller cannot forge, and FAILS CLOSED:
  // if we cannot tell whether this caller has already spent, the answer is no.
  try {
    const verdict = isTest ? { allowed: true } : await allowAnon(request.headers, "analyze");
    if (!verdict.allowed) {
      return new Response(
        JSON.stringify({ error: "Rate limit exceeded. Try again in an hour." }),
        { status: 429, headers: { "Content-Type": "application/json" } }
      );
    }
  } catch (e) {
    if (e instanceof RateLimitUnavailable) {
      console.error("[analyze] rate-limit store unreachable — refusing", e);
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
      JSON.stringify({ error: "Text is required." }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  if (text.length < 100) {
    return new Response(
      JSON.stringify({ error: "Text must be at least 100 characters." }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  if (text.length > 10000) {
    return new Response(
      JSON.stringify({ error: "Text must be at most 10,000 characters." }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  if (isTest) {
    return new Response(JSON.stringify(TEST_STUB_ANALYSIS), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  // GLOBAL DAILY CAP (DRV DB-AND-SECRET-PATH): bounds the whole route across
  // all visitors. After the test stub and per-visitor limiter, before Anthropic.
  try {
    if (!(await allowGlobalAnalyze())) {
      return new Response(
        JSON.stringify({ error: "Daily limit reached. Try again tomorrow." }),
        { status: 503, headers: { "Content-Type": "application/json" } }
      );
    }
  } catch (e) {
    if (e instanceof RateLimitUnavailable) {
      console.error("[analyze] global cap store unreachable — refusing", e);
      return new Response(
        JSON.stringify({ error: "Temporarily unavailable. Please try again shortly." }),
        { status: 503, headers: { "Content-Type": "application/json" } }
      );
    }
    throw e;
  }

  try {
    const response = await meteredCreate(getAnthropicClient(), {
      model: CLAUDE_MODEL_LIGHT,
      max_tokens: 2048,
      ...NO_THINKING,
      messages: [
        {
          role: "user",
          content: `Analyze this writing sample and return a JSON object with these fields:
- sentenceLength: { average: number, shortest: number, longest: number, variation: "low" | "medium" | "high" }
- vocabulary: { level: "simple" | "moderate" | "advanced" | "sophisticated", uniqueWordRatio: number (0-1), signatureWords: string[] (3-5 distinctive/frequently used words) }
- tone: { primary: string (one word like "conversational", "formal", "sardonic"), secondary: string, formality: number (1-10) }
- structure: { avgParagraphLength: string, usesFragments: boolean, listHeavy: boolean, preferredTransitions: string[] }
- personality: { description: string (2-3 sentence summary of the writer's personality as revealed by their prose), strengths: string[], quirks: string[] }
- similarTo: string[] (1-3 famous writers this style resembles, with brief reason)

Only return valid JSON, no markdown wrapping.

Writing sample:
${text}`,
        },
      ],
    }, { visitor: true });
    logLlmUsage("/api/analyze", CLAUDE_MODEL_LIGHT, response.usage);

    // First text block, not content[0]: the model may lead with a non-text block.
    warnIfTruncated("/api/analyze", response);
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

    // DW-01 fix 2: the result is saved PRIVATELY. The pasted text is not kept,
    // and no link or result address goes back to the caller. Nothing can be
    // made public yet, so there is no publish route.
    const slug = crypto.randomUUID().slice(0, 8);

    try {
      const db = sql();
      await db`
        INSERT INTO analyzer_results (slug, input_preview, result)
        VALUES (${slug}, ${""}, ${JSON.stringify(analysis)})
      `;
    } catch (dbErr) {
      console.error("Failed to save analyzer result:", dbErr);
      // Non-fatal — still return the analysis
    }

    trackServerEvent("voice_analyze", { textLength: text?.length });

    return new Response(JSON.stringify(analysis), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    const refused = refusalResponse(err);
    if (refused) return refused;
    console.error("Analyze error:", err);
    return new Response(
      JSON.stringify({ error: "Failed to analyze writing. Please try again." }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}
