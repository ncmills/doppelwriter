import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { buildWriterProfile, buildCustomWriter } from "@/lib/writer-builder";
import { CURATED_WRITERS } from "@/lib/writer-data";
import { checkRateLimit, checkUsage, claimUsage } from "@/lib/usage";
import { monthlyCapBody } from "@/lib/free-cap";
import { sql } from "@/lib/db";
import { refusalResponse } from "@/lib/ai-spend";

export const maxDuration = 120;

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rateLimit = await checkRateLimit(session.user.id);
  if (!rateLimit.allowed) {
    return NextResponse.json({ error: "Too many requests. Please wait a moment." }, { status: 429 });
  }

  let writerName: string, bio: string | undefined, isCurated: boolean | undefined;
  try {
    const body = await request.json();
    writerName = body.writerName;
    bio = body.bio;
    isCurated = body.isCurated;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  if (typeof writerName !== "string" || !writerName) {
    return NextResponse.json({ error: "Writer name required" }, { status: 400 });
  }

  // Curated builds only use the catalog's own name and bio; the body's bio is ignored.
  // An unknown curated name is refused before any usage slot is claimed or row is written.
  const curated = isCurated ? CURATED_WRITERS.find((w) => w.name === writerName.trim()) : undefined;
  if (isCurated && !curated) {
    return NextResponse.json({ error: "Unknown writer" }, { status: 400 });
  }

  // NO-PAID-TIERS-2: voice builds (custom and curated) are free for everyone, but each one
  // spends model calls, so both branches check the monthly cap first.
  const usage = await checkUsage(session.user.id);
  if (!usage.allowed && usage.reason === "unverified") {
    return NextResponse.json({ error: "Please verify your email to continue.", verify: true }, { status: 403 });
  }
  if (!usage.allowed) {
    return NextResponse.json(monthlyCapBody(usage.used, usage.limit), { status: 429 });
  }
  // Claim the slot atomically before either branch spends model calls; released on failure.
  const slot = await claimUsage(session.user.id, `writer_build:${writerName.trim()}`, usage);
  if (!slot.ok) return NextResponse.json(monthlyCapBody(slot.used, usage.limit), { status: 429 });

  // Log the request for analytics
  const db = sql();
  await db`
    INSERT INTO writer_requests (user_id, writer_name, status)
    VALUES (${session.user.id}, ${writerName.trim()}, 'building')
    ON CONFLICT DO NOTHING
  `.catch(() => {});

  try {
    const profileId = curated
      ? await buildWriterProfile(curated.name, curated.bio)
      : await buildCustomWriter(session.user.id, writerName, bio);

    await slot.commit();

    // Mark as built
    await db`
      UPDATE writer_requests SET status = 'built' WHERE user_id = ${session.user.id} AND LOWER(writer_name) = LOWER(${writerName.trim()})
    `.catch(() => {});

    return NextResponse.json({ profileId });
  } catch (err) {
    await slot.release().catch(() => {});
    const refused = refusalResponse(err);
    if (refused) return refused;
    console.error("Writer build failed:", err);
    return NextResponse.json({ error: "Writer build failed" }, { status: 500 });
  }
}
