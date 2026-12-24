import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { recordCorrection } from "@/lib/editor";
import { verifyProfileOwner } from "@/lib/usage";

export const maxDuration = 30;

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let profileId: number, aiOutput: string, userVersion: string | undefined, correctionType: "accept" | "manual_edit" | "revision_feedback" | undefined, revisionFeedback: string | undefined;
  try {
    const body = await request.json();
    profileId = body.profileId;
    aiOutput = body.aiOutput;
    userVersion = body.userVersion;
    correctionType = body.correctionType;
    revisionFeedback = body.revisionFeedback;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  if (!profileId || !aiOutput) {
    return NextResponse.json({ error: "Missing fields" }, { status: 400 });
  }

  if (typeof profileId !== "number" || !Number.isInteger(profileId) || profileId <= 0) {
    return NextResponse.json({ error: "Invalid profileId" }, { status: 400 });
  }

  // Not the owner (including public curated voices): store nothing, but report success
  // so the editor keeps working.
  if (!(await verifyProfileOwner(session.user.id, profileId))) {
    return NextResponse.json({ success: true });
  }

  await recordCorrection(
    session.user.id,
    profileId,
    aiOutput,
    userVersion || aiOutput,
    correctionType || "manual_edit",
    revisionFeedback
  );

  return NextResponse.json({ success: true });
}
