import { monthlyCapBody } from "@/lib/free-cap";
import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { generateDraft } from "@/lib/generator";
import { checkUsage, checkRateLimit, claimUsage, verifyProfileAccess } from "@/lib/usage";
import { trackServerEvent, trackFirstGenerationOnce } from "@/lib/track";
import { validateGenerateOptions } from "@/lib/generate-input";
import { AiRefusal, assertAiRoom, refusalResponse } from "@/lib/ai-spend";

export const maxDuration = 300;

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
  }

  const rateLimit = await checkRateLimit(session.user.id);
  if (!rateLimit.allowed) {
    return new Response(
      JSON.stringify({ error: "Too many requests. Please wait a moment." }),
      { status: 429 }
    );
  }

  const usage = await checkUsage(session.user.id);
  if (!usage.allowed && usage.reason === "unverified") {
    return new Response(
      JSON.stringify({ error: "Please verify your email to start generating.", verify: true }),
      { status: 403 }
    );
  }
  if (!usage.allowed) {
    return new Response(
      JSON.stringify(monthlyCapBody(usage.used, usage.limit)),
      { status: 429 }
    );
  }

  let brief: string, profileId: number, wordCount: number | undefined, instructions: string | undefined, researchContext: string | undefined;
  try {
    const body = await request.json();
    brief = body.brief;
    profileId = body.profileId;
    wordCount = body.wordCount;
    instructions = body.instructions;
    researchContext = body.researchContext;
  } catch {
    return new Response(JSON.stringify({ error: "Invalid request body" }), { status: 400 });
  }
  if (!brief || !profileId) {
    return new Response(JSON.stringify({ error: "Missing brief or profileId" }), { status: 400 });
  }
  if (typeof brief !== "string") {
    return new Response(JSON.stringify({ error: "Brief must be text" }), { status: 400 });
  }
  if (brief.length > 50000) {
    return new Response(JSON.stringify({ error: "Input too long" }), { status: 400 });
  }

  const check = validateGenerateOptions({ wordCount, instructions, researchContext });
  if (!check.ok) {
    return new Response(JSON.stringify({ error: check.error }), { status: 400 });
  }

  if (!(await verifyProfileAccess(session.user.id, profileId))) {
    return new Response(JSON.stringify({ error: "Profile not found" }), { status: 403 });
  }

  try {
    await assertAiRoom();
  } catch (err) {
    const refused = refusalResponse(err);
    if (refused) return refused;
    throw err;
  }

  const slot = await claimUsage(session.user.id, "generate", usage);
  if (!slot.ok) {
    return new Response(JSON.stringify(monthlyCapBody(slot.used, usage.limit)), { status: 429 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      try {
        if (usage.throttled) {
          await new Promise((r) => setTimeout(r, 2000));
        }
        let hasOutput = false;
        for await (const chunk of generateDraft(brief, profileId, {
          wordCount, instructions, researchContext,
        })) {
          hasOutput = true;
          controller.enqueue(encoder.encode(chunk));
        }
        // Only successful work counts: commit the claimed slot, else give it back
        if (hasOutput) {
          await slot.commit();
          trackServerEvent("generate", { profileId, wordCount: brief?.length }, session.user!.id);
          trackFirstGenerationOnce(session.user!.id);
        } else {
          await slot.release();
        }
        controller.close();
      } catch (err) {
        await slot.release().catch(() => {});
        console.error("Generation stream error:", err);
        const why = err instanceof AiRefusal ? err.message : "An error occurred. Please try again.";
        controller.enqueue(encoder.encode(`\n\n[ERROR: ${why}]`));
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
