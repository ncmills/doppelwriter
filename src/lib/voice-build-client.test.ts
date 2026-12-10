// Blocker #1 (RF1209T): an unverified visitor gets 403 {verify:true} from /api/writers/build and the UI
// must stop spinning and say why. Pure client helper + source checks (no jsdom harness in this repo).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { requestVoiceBuild } from "./voice-build-client";

const json = (status: number, body: unknown) =>
  (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

describe("requestVoiceBuild", () => {
  it("returns profileId on 200", async () => {
    const r = await requestVoiceBuild("Paul Graham", true, json(200, { profileId: 7 }));
    expect(r).toEqual({ ok: true, profileId: 7 });
  });
  it("403 verify:true -> verify state with the server message", async () => {
    const r = await requestVoiceBuild("Paul Graham", true, json(403, { error: "Please verify your email to continue.", verify: true }));
    expect(r).toMatchObject({ ok: false, verify: true, message: "Please verify your email to continue." });
  });
  it("429 and 500 return the server message, not verify", async () => {
    const a = await requestVoiceBuild("x", true, json(429, { error: "Slow down." }));
    expect(a).toMatchObject({ ok: false, verify: false, message: "Slow down." });
    const b = await requestVoiceBuild("x", true, json(500, {}));
    expect(b).toMatchObject({ ok: false, verify: false });
    expect((b as { message: string }).message.length).toBeGreaterThan(5);
  });
  it("non-JSON error body and network failure still resolve to a message", async () => {
    const bad = (async () => new Response("<html>boom</html>", { status: 502 })) as unknown as typeof fetch;
    expect(await requestVoiceBuild("x", true, bad)).toMatchObject({ ok: false, verify: false });
    const down = (async () => { throw new Error("offline"); }) as unknown as typeof fetch;
    expect(await requestVoiceBuild("x", true, down)).toMatchObject({ ok: false, verify: false });
  });
});

describe("UI wiring", () => {
  const write = readFileSync(new URL("../app/write/page.tsx", import.meta.url), "utf8");
  const sel = readFileSync(new URL("../components/VoiceSelector.tsx", import.meta.url), "utf8");
  const settings = readFileSync(new URL("../app/settings/page.tsx", import.meta.url), "utf8");
  it("/write quick start resets the spinner on failure and shows the error", () => {
    const fn = write.slice(write.indexOf("const handleQuickStart"), write.indexOf("if (!isReady)"));
    expect(fn).toMatch(/requestVoiceBuild/);
    expect(fn).toMatch(/setBuildingVoice\(null\)/);
    expect(fn).toMatch(/setBuildFailure\(/);
    expect(write).toMatch(/<VerifyBanner/);
  });
  it("VoiceSelector handleBuild no longer drops non-ok responses", () => {
    const fn = sel.slice(sel.indexOf("const handleBuild"), sel.indexOf("const handleSelect"));
    expect(fn).toMatch(/requestVoiceBuild/);
    expect(fn).toMatch(/setBuildError\(/);
  });
  it("settings shows the verify banner", () => {
    expect(settings).toMatch(/<VerifyBanner/);
  });
});
