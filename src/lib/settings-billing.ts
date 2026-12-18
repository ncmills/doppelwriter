// DoppelWriter is free (50 edits/month). Only accounts that already have a paid
// subscription (legacy plan "pro") see the billing-portal link to manage or cancel it.
export function hasExistingSubscription(plan: string | null | undefined): boolean {
  return plan === "pro";
}
