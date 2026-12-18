import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { sql } from "@/lib/db";
import { isEmailVerified, sendVerificationEmail } from "@/lib/email";
import { allowResend } from "@/lib/resend-limit";

// Authed resend of the verification email. Uses the same token creation and
// email as signup (sendVerificationEmail). Responses never mention other accounts.
export async function POST() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (await isEmailVerified(userId)) {
    return NextResponse.json({ alreadyVerified: true });
  }

  let verdict;
  try {
    verdict = await allowResend(userId);
  } catch {
    // Fail closed: cannot tell whether this user already hit the cap.
    return NextResponse.json({ error: "Could not send right now. Please try again later." }, { status: 503 });
  }
  if (!verdict.allowed) {
    return NextResponse.json(
      { error: "Please wait a minute before requesting another email." },
      { status: 429 },
    );
  }

  try {
    const [user] = await sql()`SELECT email FROM users WHERE id = ${userId}`;
    if (!user?.email) return NextResponse.json({ error: "Could not send the email." }, { status: 500 });
    await sendVerificationEmail(user.email, userId);
  } catch {
    return NextResponse.json({ error: "Could not send the email. Please try again later." }, { status: 500 });
  }
  return NextResponse.json({ sent: true });
}
