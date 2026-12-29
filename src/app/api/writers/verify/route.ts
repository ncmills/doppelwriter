import { firstTextBlock, warnIfTruncated, NO_THINKING_SONNET } from "@/lib/model-text";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { checkRateLimit } from "@/lib/usage";
import { CLAUDE_MODEL, getAnthropicClient } from "@/lib/models";
import { logLlmUsage } from "@/lib/llm-usage-log";
import { meteredCreate, refusalResponse } from "@/lib/ai-spend";

export const maxDuration = 30;

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rateLimit = await checkRateLimit(session.user.id);
  if (!rateLimit.allowed) {
    return NextResponse.json({ error: "Too many requests. Please wait a moment." }, { status: 429 });
  }

  let writerName: string;
  try {
    const body = await request.json();
    writerName = body.writerName;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  if (!writerName) {
    return NextResponse.json({ error: "Name required" }, { status: 400 });
  }

  // Use Claude to verify the person and assess whether there's enough
  // public content to build a high-quality DoppelWriter
  let response;
  try {
    response = await meteredCreate(getAnthropicClient(), {
    model: CLAUDE_MODEL,
    ...NO_THINKING_SONNET,
    max_tokens: 1024,
    messages: [
      {
        role: "user",
        content: `A user wants to create a writing voice profile for "${writerName}". I need to verify:

1. Is this a real, identifiable public figure or well-known fictional character?
2. Is the name spelled correctly? If not, what's the correct spelling?
3. Is there sufficient publicly available written/spoken content to build a high-quality writing style profile? (Need substantial published essays, books, speeches, interviews, articles, scripts, etc.)
4. Brief bio (1-2 sentences)

Respond JSON only:
{
  "valid": true/false,
  "corrected_name": "The correctly spelled, canonical name",
  "bio": "Brief 1-2 sentence description",
  "content_quality": "high" | "medium" | "low" | "insufficient",
  "content_sources": "Brief description of what content exists (e.g., '14 published novels, numerous essays, interviews')",
  "reason": "If invalid or insufficient, explain why. If valid, leave empty.",
  "suggestions": ["If the name seems like a misspelling, suggest 1-3 alternatives"]
}

Rules:
- "high" = famous writer/speaker with extensive published work
- "medium" = public figure with some written/spoken content
- "low" = known person but limited written content
- "insufficient" = private individual, obscure figure, or fictional character with no written works to analyze
- Fictional characters from books/movies/TV ARE valid if they have distinctive speech patterns in substantial source material`,
      },
    ],
    });
  } catch (err) {
    const refused = refusalResponse(err);
    if (refused) return refused;
    throw err;
  }
  logLlmUsage("/api/writers/verify", CLAUDE_MODEL, response.usage);

  warnIfTruncated("/api/writers/verify", response);
  const text = firstTextBlock(response.content) ?? "";
  const jsonMatch = text.match(/\{[\s\S]*\}/);

  if (!jsonMatch) {
    return NextResponse.json({ error: "Verification failed" }, { status: 500 });
  }

  const result = JSON.parse(jsonMatch[0]);
  return NextResponse.json(result);
}
