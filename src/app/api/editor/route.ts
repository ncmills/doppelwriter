import { monthlyCapBody } from "@/lib/free-cap";
import { NextRequest } from "next/server";
import { auth } from "@/lib/auth";
import { editDraft } from "@/lib/editor";
import { checkUsage, checkRateLimit, claimUsage, verifyProfileAccess } from "@/lib/usage";
import { trackServerEvent } from "@/lib/track";
import { validateEditInput } from "@/lib/generate-input";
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
      { status: 403, headers: { "Content-Type": "application/json" } }
    );
  }
  if (!usage.allowed) {
    return new Response(
      JSON.stringify(monthlyCapBody(usage.used, usage.limit)),
      { status: 429, headers: { "Content-Type": "application/json" } }
    );
  }

  let draft: string, profileId: number, instructions: string | undefined;
  try {
    const body = await request.json();
    draft = body.draft;
    profileId = body.profileId;
    instructions = body.instructions;
  } catch {
    return new Response(JSON.stringify({ error: "Invalid request body" }), { status: 400 });
  }
  if (!draft || !profileId) {
    return new Response(JSON.stringify({ error: "Missing draft or profileId" }), { status: 400 });
  }
  if (typeof draft !== "string") {
    return new Response(JSON.stringify({ error: "Draft must be text" }), { status: 400 });
  }
  if (draft.length > 50000) {
    return new Response(JSON.stringify({ error: "Input too long" }), { status: 400 });
  }

  const check = validateEditInput({ instructions });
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

  const slot = await claimUsage(session.user.id, "edit", usage);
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
        for await (const chunk of editDraft(draft, profileId, instructions)) {
          hasOutput = true;
          controller.enqueue(encoder.encode(chunk));
        }
        // Only successful work counts: commit the claimed slot, else give it back
        if (hasOutput) {
          await slot.commit();
          trackServerEvent("edit", { profileId, wordCount: draft?.length }, session.user!.id);
        } else {
          await slot.release();
        }
        controller.close();
      } catch (err) {
        await slot.release().catch(() => {});
        console.error("Editor stream error:", err);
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
