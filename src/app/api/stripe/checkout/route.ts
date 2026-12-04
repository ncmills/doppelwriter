import { NextResponse } from "next/server";

// NO-PAID-TIERS-2 (2026-11-28): there are no paid plans. This route never calls Stripe.
// The billing portal and the webhook stay so existing subscribers can still cancel.
export async function POST() {
  return NextResponse.json({ error: "no_paid_plans" }, { status: 410 });
}
