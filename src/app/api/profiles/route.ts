import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getProfiles, analyzeAndCategorize, generateProfile } from "@/lib/style-analyzer";
import { getTotalWordCount } from "@/lib/ingest";
import { sql } from "@/lib/db";
import { trackServerEvent } from "@/lib/track";
import { checkProfileLimit, checkRateLimit, checkUsage, claimUsage, verifyProfileOwner } from "@/lib/usage";
import { monthlyCapBody } from "@/lib/free-cap";
import { assertAiRoom, refusalResponse } from "@/lib/ai-spend";

export const maxDuration = 300;

const WORD_MINIMUM = 1500;

export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json([], { status: 401 });

  const profiles = await getProfiles(session.user.id);
  return NextResponse.json(profiles);
}

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rateLimit = await checkRateLimit(session.user.id);
  if (!rateLimit.allowed) {
    return NextResponse.json({ error: "Too many requests. Please wait a moment." }, { status: 429 });
  }

  let action: string, improveProfileId: number | undefined;
  try {
    const body = await request.json();
    action = body.action;
    improveProfileId = body.improveProfileId;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  if (action === "analyze") {
    // Improving writes to an existing profile: only its owner may do that.
    if (improveProfileId && !(await verifyProfileOwner(session.user.id, Number(improveProfileId)))) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // NO-PAID-TIERS-2: voices are unlimited for everyone (limit is Infinity); gate kept as a no-op guard. Improving an existing profile is allowed.
    if (!improveProfileId) {
      const limit = await checkProfileLimit(session.user.id);
      if (!limit.allowed) {
        trackServerEvent(
          "second_profile_attempted",
          { plan: limit.plan, current: limit.current, limit: limit.limit },
          session.user.id,
        );
        return NextResponse.json(
          {
            error: "profile_limit_reached",
            current: limit.current,
            limit: limit.limit,
            plan: limit.plan,
          },
          { status: 402 },
        );
      }
    }

    const wordCount = await getTotalWordCount(session.user.id);
    if (wordCount < WORD_MINIMUM) {
      return NextResponse.json(
        { error: "insufficient_content", wordCount, minimum: WORD_MINIMUM },
        { status: 422 }
      );
    }
    // A voice build (new or improved) spends several model calls, so it uses one slot
    // of the free monthly cap, claimed atomically before the work and released on failure.
    const usage = await checkUsage(session.user.id);
    if (!usage.allowed && usage.reason === "unverified") {
      return NextResponse.json({ error: "Please verify your email to continue.", verify: true }, { status: 403 });
    }
    if (!usage.allowed) {
      return NextResponse.json(monthlyCapBody(usage.used, usage.limit), { status: 429 });
    }
    try {
      await assertAiRoom();
    } catch (err) {
      const refused = refusalResponse(err);
      if (refused) return refused;
      throw err;
    }
    const slot = await claimUsage(session.user.id, "voice_build", usage);
    if (!slot.ok) return NextResponse.json(monthlyCapBody(slot.used, usage.limit), { status: 429 });

    try {
      if (improveProfileId) {
        // Improving an existing profile: link new samples to it, then regenerate
        const db = sql();
        await db`
          INSERT INTO sample_profiles (sample_id, profile_id)
          SELECT id, ${Number(improveProfileId)} FROM writing_samples
          WHERE user_id = ${session.user.id}
          ON CONFLICT DO NOTHING
        `;
        await generateProfile(Number(improveProfileId));
        // Purge raw samples after rebuilding
        await db`DELETE FROM writing_samples WHERE user_id = ${session.user.id}`;
        await slot.commit();
        return NextResponse.json({ profileIds: [Number(improveProfileId)] });
      }

      const result = await analyzeAndCategorize(session.user.id);
      if (result.profileIds?.[0]) {
        trackServerEvent("profile_created", { profileId: result.profileIds[0], name: "personal" }, session.user.id);
      }
      // Only work that produced a profile counts.
      if (result.profileIds?.length) await slot.commit();
      else await slot.release().catch(() => {});
      return NextResponse.json(result);
    } catch (err) {
      await slot.release().catch(() => {});
      const refused = refusalResponse(err);
      if (refused) return refused;
      console.error("Profile analysis failed:", err);
      const message = err instanceof Error ? err.message : "Unknown error";
      return NextResponse.json(
        { error: `Profile analysis failed: ${message}. Please try again.` },
        { status: 500 }
      );
    }
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}
