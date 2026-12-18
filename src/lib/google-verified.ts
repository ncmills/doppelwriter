// Google OAuth profile -> did Google assert the mailbox is verified? Fails closed: only an
// explicit boolean true counts (the OIDC claim can be absent or a non-boolean).
export function isGoogleEmailVerified(profile: unknown): boolean {
  return !!profile && typeof profile === "object" && (profile as { email_verified?: unknown }).email_verified === true;
}
