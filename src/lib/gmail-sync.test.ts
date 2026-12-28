import { beforeEach, describe, expect, it, vi } from "vitest";

// Every database call is recorded and answered from a canned table. No live
// database is touched: the test checks which SQL the sync would run.
const { queries } = vi.hoisted(() => ({ queries: [] as string[] }));

vi.mock("./db", () => ({
  sql: () => {
    return (strings: TemplateStringsArray) => {
      const q = strings.join("?");
      queries.push(q);
      if (/SELECT google_access_token, google_refresh_token/.test(q)) {
        return Promise.resolve([{ google_access_token: "a", google_refresh_token: "r", google_token_expiry: null }]);
      }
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
          list: async () => ({ data: { messages: [{ id: "m1" }] } }),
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

const deletes = () => queries.filter((q) => /^\s*DELETE FROM writing_samples/.test(q));

describe("syncGmail: imported sent-mail text is not kept after the run", () => {
  beforeEach(() => {
    queries.length = 0;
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
});
