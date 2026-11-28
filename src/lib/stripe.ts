import Stripe from "stripe";
import { FREE_MONTHLY_EDIT_CAP } from "./free-cap";

let _stripe: Stripe | null = null;

export function getStripe(): Stripe {
  if (!_stripe) {
    if (!process.env.STRIPE_SECRET_KEY) {
      throw new Error("STRIPE_SECRET_KEY is not configured");
    }
    _stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
      timeout: 30000,
      maxNetworkRetries: 3,
    });
  }
  return _stripe;
}

export const PLANS = {
  free: {
    name: "Free",
    monthlyLimit: FREE_MONTHLY_EDIT_CAP, // hard cap; 20 edits/month, NO-PAID-TIERS-2; Nick may change it
    personalProfiles: Infinity, // NO-PAID-TIERS-2: unlimited voices free for everyone
    allWriters: true,
    customWriterBuilds: true, // NO-PAID-TIERS-2: custom voice builds free for everyone
    price: 0,
  },
  // Legacy: kept only so existing subscribers keep their current behaviour. Not sold.
  pro: {
    name: "Pro",
    monthlyLimit: 200, // soft cap — throttled beyond this, not blocked
    personalProfiles: Infinity,
    allWriters: true,
    customWriterBuilds: true,
    price: 19,
    annualPrice: 180, // $15/mo effective — save $48/yr
  },
} as const;

export type PlanKey = keyof typeof PLANS;
export type BillingCycle = "monthly" | "annual";
