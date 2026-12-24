import posthog from "posthog-js";

function isPostHogLoaded(): boolean {
  try {
    return posthog.__loaded === true;
  } catch {
    return false;
  }
}

export function trackEvent(eventName: string, properties?: Record<string, unknown>): void {
  if (!isPostHogLoaded()) return;
  posthog.capture(eventName, properties);
}

// Only these person properties may leave the browser. Any other key (email, name, typed text)
// is dropped here, so no caller can send it.
const IDENTIFY_ALLOWED_PROPERTIES = ["plan"] as const;

// Earlier builds sent these. Cleared once per page load so returning users stop carrying them.
const LEGACY_PERSON_PROPERTIES = ["email", "name"];
let legacyPersonPropertiesCleared = false;

export function identifyUser(userId: string, properties?: Record<string, unknown>): void {
  if (!isPostHogLoaded()) return;
  const allowed: Record<string, unknown> = {};
  for (const key of IDENTIFY_ALLOWED_PROPERTIES) {
    if (properties && key in properties) allowed[key] = properties[key];
  }
  posthog.identify(userId, allowed);
  if (!legacyPersonPropertiesCleared) {
    legacyPersonPropertiesCleared = true;
    posthog.unsetPersonProperties(LEGACY_PERSON_PROPERTIES);
  }
}

// Funnel events
export function trackSignup(method: string = "email"): void {
  trackEvent("signup", { method });
}

export function trackLogin(method: string = "email"): void {
  trackEvent("login", { method });
}

// Product events
export function trackFirstGeneration(): void {
  trackEvent("first_generation");
}

// Voice names are typed by the user, so they are never sent.
export function trackEdit(): void {
  trackEvent("edit_started");
}

export function trackGenerate(): void {
  trackEvent("generate_started");
}

export function trackVoiceProfileCreated(): void {
  trackEvent("voice_profile_created");
}

export function trackProfileBuildStarted(): void {
  trackEvent("profile_build_started");
}

export function trackSampleUploaded(sourceType: string, wordCount: number): void {
  trackEvent("sample_uploaded", { sourceType, wordCount });
}

// Engagement events
export function trackShare(): void {
  trackEvent("share");
}

export function trackReferralClick(): void {
  trackEvent("referral_click");
}

export function trackCopyOutput(): void {
  trackEvent("copy_output");
}

export function trackDownloadOutput(): void {
  trackEvent("download_output");
}

export function trackAcceptEdit(): void {
  trackEvent("accept_edit");
}

export function trackRevisionRequested(): void {
  trackEvent("revision_requested");
}

// Conversion events
export function trackLimitModalShown(): void {
  trackEvent("limit_modal_shown");
}

export function trackCtaClicked(cta: string, page: string): void {
  trackEvent("cta_clicked", { cta, page });
}

// Tool events
export function trackToneCheckerUsed(): void {
  trackEvent("tone_checker_used");
}

export function trackVoiceAnalyzerUsed(): void {
  trackEvent("voice_analyzer_used");
}

// Writer selection
export function trackWriterSelected(writerName: string, category: string): void {
  trackEvent("writer_selected", { writerName, category });
}

// Capture-gap events (MAX-DATA-NO-COOKIES): fixed props only, never typed text.
export type FormErrorKind = "validation" | "api" | "network";

export function trackFormError(form: string, kind: FormErrorKind): void {
  trackEvent("form_error", { form, kind });
}

export function trackCtaTarget(target: string): void {
  trackEvent("cta_clicked", { target });
}

export function trackOnboardingStep(step: string, task?: string): void {
  trackEvent("onboarding_step", task ? { step, task } : { step });
}

export function trackResultShown(mode: "edit" | "generate"): void {
  trackEvent("result_shown", { mode });
}
