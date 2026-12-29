import { monthlyCapBody } from "@/lib/free-cap";
import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { reviseDraft } from "@/lib/editor";
import { checkUsage, checkRateLimit, claimUsage, verifyProfileAccess } from "@/lib/usage";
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
      JSON.stringify({ error: "Please verify your email to continue.", verify: true }),
      { status: 403 }
    );
  }
  if (!usage.allowed) {
    return new Response(
      JSON.stringify(monthlyCapBody(usage.used, usage.limit)),
      { status: 429 }
    );
  }

  let original: string, currentEdit: string, feedback: string, profileId: number;
  try {
    const body = await request.json();
    original = body.original;
    currentEdit = body.currentEdit;
    feedback = body.feedback;
    profileId = body.profileId;
  } catch {
    return new Response(JSON.stringify({ error: "Invalid request body" }), { status: 400 });
  }
  if ((original && original.length > 50000) || (currentEdit && currentEdit.length > 50000) || (feedback && feedback.length > 50000)) {
    return new Response(JSON.stringify({ error: "Input too long" }), { status: 400 });
  }

  if (profileId && !(await verifyProfileAccess(session.user.id, profileId))) {
    return new Response(JSON.stringify({ error: "Profile not found" }), { status: 403 });
  }

  try {
    await assertAiRoom();
  } catch (err) {
    const refused = refusalResponse(err);
    if (refused) return refused;
    throw err;
  }

  const slot = await claimUsage(session.user.id, "revise", usage);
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
        for await (const chunk of reviseDraft(original, currentEdit, feedback, profileId)) {
          hasOutput = true;
          controller.enqueue(encoder.encode(chunk));
        }
        // Only successful work counts: commit the claimed slot, else give it back
        if (hasOutput) {
          await slot.commit();
        } else {
          await slot.release();
        }
        controller.close();
      } catch (err) {
        await slot.release().catch(() => {});
        console.error("Revision stream error:", err);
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
