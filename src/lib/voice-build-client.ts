// Client-side wrapper for POST /api/writers/build. Always resolves (never throws, never hangs on a
// non-2xx) so callers can stop their spinner and show the server's message.
export type VoiceBuildResult =
  | { ok: true; profileId: number }
  | { ok: false; verify: boolean; message: string };

export const VERIFY_MESSAGE = "Please verify your email to continue.";

export async function requestVoiceBuild(
  writerName: string,
  isCurated: boolean,
  fetchFn: typeof fetch = fetch,
): Promise<VoiceBuildResult> {
  try {
    const res = await fetchFn("/api/writers/build", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ writerName, isCurated }),
    });
    let data: { profileId?: number; error?: string; verify?: boolean } = {};
    try {
      data = await res.json();
    } catch {
      /* non-JSON body */
    }
    if (res.ok && typeof data.profileId === "number") return { ok: true, profileId: data.profileId };
    if (res.status === 403 && data.verify) {
      return { ok: false, verify: true, message: data.error || VERIFY_MESSAGE };
    }
    return {
      ok: false,
      verify: false,
      message: data.error || (res.ok ? "Something went wrong building that voice. Please try again." : `Couldn’t build that voice (error ${res.status}). Please try again.`),
    };
  } catch {
    return { ok: false, verify: false, message: "Connection error. Please try again." };
  }
}
