import { beforeEach, describe, expect, it, vi } from "vitest";

const authMock = vi.fn();
const verifyProfileOwner = vi.fn();
const recordCorrection = vi.fn();

vi.mock("@/lib/auth", () => ({ auth: () => authMock() }));
vi.mock("@/lib/usage", () => ({
  verifyProfileOwner: (...args: unknown[]) => verifyProfileOwner(...args),
}));
vi.mock("@/lib/editor", () => ({
  recordCorrection: (...args: unknown[]) => recordCorrection(...args),
}));

import { POST } from "./route";

function req(body: unknown) {
  return new Request("https://example.com/api/editor/feedback", {
    method: "POST",
    body: JSON.stringify(body),
  }) as never;
}

describe("POST /api/editor/feedback", () => {
  beforeEach(() => {
    authMock.mockReset();
    verifyProfileOwner.mockReset();
    recordCorrection.mockReset();
    authMock.mockResolvedValue({ user: { id: "user-1" } });
  });

  it("stores the correction when the user owns the profile", async () => {
    verifyProfileOwner.mockResolvedValue(true);
    const res = await POST(req({ profileId: 7, aiOutput: "hello", userVersion: "hi" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    expect(verifyProfileOwner).toHaveBeenCalledWith("user-1", 7);
    expect(recordCorrection).toHaveBeenCalledTimes(1);
    expect(recordCorrection.mock.calls[0].slice(0, 4)).toEqual(["user-1", 7, "hello", "hi"]);
  });

  it("stores nothing but returns success when the user is not the owner", async () => {
    verifyProfileOwner.mockResolvedValue(false);
    const res = await POST(req({ profileId: 8, aiOutput: "hello" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    expect(recordCorrection).not.toHaveBeenCalled();
  });

  it("stores nothing for a curated voice (owned by someone else)", async () => {
    verifyProfileOwner.mockResolvedValue(false);
    const res = await POST(req({ profileId: 1, aiOutput: "hello" }));
    expect(await res.json()).toEqual({ success: true });
    expect(recordCorrection).not.toHaveBeenCalled();
  });

  it.each([["abc"], [-3], [0], [1.5]])("returns 400 for profileId %j", async (profileId) => {
    verifyProfileOwner.mockResolvedValue(true);
    const res = await POST(req({ profileId, aiOutput: "hello" }));
    expect(res.status).toBe(400);
    expect(recordCorrection).not.toHaveBeenCalled();
  });

  it("returns 401 when signed out", async () => {
    authMock.mockResolvedValue(null);
    const res = await POST(req({ profileId: 7, aiOutput: "hello" }));
    expect(res.status).toBe(401);
    expect(verifyProfileOwner).not.toHaveBeenCalled();
    expect(recordCorrection).not.toHaveBeenCalled();
  });
});
