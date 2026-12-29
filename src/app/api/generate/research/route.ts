import { monthlyCapBody } from "@/lib/free-cap";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { research } from "@/lib/generator";
import { checkUsage, checkRateLimit, claimUsage } from "@/lib/usage";
import { refusalResponse } from "@/lib/ai-spend";

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rateLimit = await checkRateLimit(session.user.id);
  if (!rateLimit.allowed) {
    return NextResponse.json({ error: "Too many requests. Please wait a moment." }, { status: 429 });
  }

  const usage = await checkUsage(session.user.id);
  if (!usage.allowed && usage.reason === "unverified") {
    return NextResponse.json({ error: "Please verify your email to start generating.", verify: true }, { status: 403 });
  }
  if (!usage.allowed) {
    // Same monthly-cap 429 as /api/generate, /api/editor, /api/editor/revise, /api/writers/build.
    return NextResponse.json(monthlyCapBody(usage.used, usage.limit), { status: 429 });
  }

  let query: string;
  try {
    const body = await request.json();
    query = body.query;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  if (!query) return NextResponse.json({ error: "Missing query" }, { status: 400 });

  const slot = await claimUsage(session.user.id, "research", usage);
  if (!slot.ok) return NextResponse.json(monthlyCapBody(slot.used, usage.limit), { status: 429 });

  let result: Awaited<ReturnType<typeof research>>;
  try {
    result = await research(query);
  } catch (err) {
    await slot.release().catch(() => {});
    const refused = refusalResponse(err);
    if (refused) return refused;
    throw err;
  }
  await slot.commit();
  return NextResponse.json({ research: result });
}
