import { NextRequest, NextResponse } from "next/server";
import { getProfile, updateProfile, generateProfile } from "@/lib/style-analyzer";
import { auth } from "@/lib/auth";
import { sql } from "@/lib/db";
import { refusalResponse } from "@/lib/ai-spend";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const profile = await getProfile(Number(id));
  if (!profile) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // Ownership check uses fields already on the row from getProfile.
  if (!profile.is_curated && profile.user_id !== session.user.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json(profile);
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;

  // Ownership check: only the owner can modify
  const db = sql();
  const [p] = await db`SELECT user_id FROM style_profiles WHERE id = ${Number(id)}`;
  if (p?.user_id !== session.user.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  await updateProfile(Number(id), body);

  if (body.regenerate) {
    try {
      await generateProfile(Number(id));
    } catch (err) {
      const refused = refusalResponse(err);
      if (refused) return refused;
      throw err;
    }
  }

  const profile = await getProfile(Number(id));
  return NextResponse.json(profile);
}
