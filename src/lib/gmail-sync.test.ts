import { beforeEach, describe, expect, it, vi } from "vitest";

// Every database call is recorded and answered from a canned table. No live
// database is touched: the test checks which SQL the sync would run.
const { queries, calls, state } = vi.hoisted(() => ({
  queries: [] as string[],
  calls: [] as { q: string; values: unknown[] }[],
  state: { emailPurgeError: null as Error | null, messages: [{ id: "m1" }] as { id: string }[], spentUsd: "0" },
}));

vi.mock("./db", () => ({
  sql: () => {
    return (strings: TemplateStringsArray, ...values: unknown[]) => {
      const q = strings.join("?");
      queries.push(q);
      calls.push({ q, values });
      // Only the purge after a failed rebuild, not the age-limited cleanup at the start of a run.
      if (/^\s*DELETE FROM writing_samples.*source_type = 'email'\s*$/.test(q) && state.emailPurgeError) {
        return Promise.reject(state.emailPurgeError);
      }
      if (/SELECT google_access_token, google_refresh_token/.test(q)) {
        return Promise.resolve([{ google_access_token: "a", google_refresh_token: "r", google_token_expiry: null }]);
      }
      // Today's AI spend, read before anything is imported.
      if (/SELECT usd FROM ai_spend_daily/.test(q)) return Promise.resolve([{ usd: state.spentUsd }]);
      if (/SELECT last_gmail_sync/.test(q)) return Promise.resolve([{ last_gmail_sync: null }]);
      if (/SELECT source_path FROM writing_samples/.test(q)) return Promise.resolve([]);
      if (/SELECT id FROM style_profiles/.test(q)) return Promise.resolve([{ id: 7 }]);
      return Promise.resolve([]);
    };
  },
}));

vi.mock("./ingest", () => ({
  ingestText: vi.fn(async () => ({ id: 1 })),
}));

vi.mock("./style-analyzer", () => ({
  generateProfile: vi.fn(async () => {}),
}));

vi.mock("googleapis/build/src/apis/gmail", () => {
  const body = Buffer.from("word ".repeat(40)).toString("base64url");
  return {
    auth: {
      OAuth2: class {
        setCredentials() {}
        async refreshAccessToken() {
          return { credentials: { access_token: "new", expiry_date: 1 } };
        }
      },
    },
    gmail: () => ({
      users: {
        messages: {
          list: async () => ({ data: { messages: state.messages } }),
          get: async () => ({
            data: {
              payload: {
                mimeType: "text/plain",
                body: { data: body },
                headers: [
                  { name: "Subject", value: "Hi" },
                  { name: "Date", value: "Mon, 1 Jan 2026 10:00:00 GMT" },
                ],
              },
            },
          }),
        },
      },
    }),
  };
});

import { syncGmail } from "./gmail-sync";
import { generateProfile } from "./style-analyzer";

const deleteCalls = () => calls.filter((c) => /^\s*DELETE FROM writing_samples/.test(c.q));
// The cleanup of rows left by an earlier run has an age limit; the end-of-run purges do not.
const staleCleanups = () => deleteCalls().filter((c) => c.q.includes("created_at <"));
const deletes = () => deleteCalls().filter((c) => !c.q.includes("created_at <")).map((c) => c.q);

describe("syncGmail: imported sent-mail text is not kept after the run", () => {
  beforeEach(() => {
    queries.length = 0;
    calls.length = 0;
    state.emailPurgeError = null;
    state.spentUsd = "0";
    state.messages = [{ id: "m1" }];
    vi.mocked(generateProfile).mockReset();
    vi.mocked(generateProfile).mockResolvedValue(undefined);
  });

  it("a failed profile rebuild still deletes the imported email rows", async () => {
    // Privacy page: "Imported emails are stored until your voice profile is rebuilt
    // from them, then deleted." When the rebuild throws, the purge used to be
    // skipped, and the next run dedupes these messages, so the rows stayed.
    vi.mocked(generateProfile).mockRejectedValueOnce(new Error("Anthropic 529 overloaded"));

    await expect(syncGmail("u1")).rejects.toThrow("529");

    const d = deletes();
    expect(d.length).toBeGreaterThan(0);
    expect(d.some((q) => q.includes("source_type = 'email'"))).toBe(true);
  });

  it("a successful rebuild still purges the user's samples, as before", async () => {
    await syncGmail("u1");

    const d = deletes();
    expect(d.length).toBe(1);
    expect(d[0]).toMatch(/WHERE user_id = \?\s*$/);
  });

  it("the failed-rebuild purge is bound to this user's email rows only", async () => {
    vi.mocked(generateProfile).mockRejectedValueOnce(new Error("529"));

    await expect(syncGmail("u1")).rejects.toThrow("529");

    const purge = deleteCalls().filter((c) => !c.q.includes("created_at <"));
    expect(purge).toHaveLength(1);
    expect(purge[0].q).toMatch(/WHERE user_id = \? AND source_type = 'email'\s*$/);
    expect(purge[0].values).toEqual(["u1"]);
  });

  it("a purge that also fails does not replace the rebuild error, and logs no text or address", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(generateProfile).mockRejectedValueOnce(new Error("529 original"));
    state.emailPurgeError = new Error("lost row for someone@example.com: Dear Sam, private text");

    await expect(syncGmail("u1")).rejects.toThrow("529 original");

    expect(log).toHaveBeenCalledTimes(1);
    const logged = JSON.stringify(log.mock.calls);
    expect(logged).toContain("purge");
    expect(logged).not.toMatch(/example\.com|Dear Sam|private text|u1/);
    log.mockRestore();
  });

  it("rows stranded by an earlier run are deleted even when no new mail arrives", async () => {
    state.messages = [];

    await expect(syncGmail("u1")).resolves.toEqual({ synced: 0, skipped: 0 });

    const stale = staleCleanups();
    expect(stale).toHaveLength(1);
    expect(stale[0].q).toMatch(/WHERE user_id = \? AND source_type = 'email'/);
    // Older than any live run (the route stops at 120s), so a concurrent run's rows are left alone.
    expect(stale[0].q).toContain("created_at < NOW() - INTERVAL '3 minutes'");
    expect(stale[0].values).toEqual(["u1"]);
    expect(deleteCalls()).toHaveLength(1);
  });

  it("stranded rows are deleted before anything that can fail, including the token refresh", async () => {
    await syncGmail("u1");

    const cleanup = queries.findIndex((q) => q.includes("created_at <"));
    expect(cleanup).toBe(0);
  });

  it("at the daily AI limit nothing is imported and the sync date does not move", async () => {
    state.spentUsd = "5.000000";

    await expect(syncGmail("u1")).rejects.toThrow("today's AI limit");

    expect(queries.some((q) => q.includes("SET last_gmail_sync"))).toBe(false);
    expect(generateProfile).not.toHaveBeenCalled();
    expect(staleCleanups()).toHaveLength(1); // leftover mail text is still deleted
  });
});
