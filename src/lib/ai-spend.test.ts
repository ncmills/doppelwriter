import { describe, it, expect } from "vitest";
import { costUsd, isOverCeiling, DAILY_CEILING_USD } from "./ai-spend";

describe("costUsd (measured Sonnet 5.5 rates)", () => {
  it("prices the logged demo call: 28 in, 258 out, 1502 cache write", () => {
    const usd = costUsd("claude-sonnet-5-5", {
      input_tokens: 28,
      output_tokens: 258,
      cache_creation_input_tokens: 1502,
      cache_read_input_tokens: 0,
    });
    // 28*2 + 258*10 + 1502*2.5 = 56 + 2580 + 3755 = 6391 per million -> 0.006391
    expect(usd).toBeCloseTo(0.006391, 6);
  });
  it("prices cache reads at 0.10 per million", () => {
    expect(costUsd("claude-sonnet-5-5", { cache_read_input_tokens: 1_000_000 })).toBeCloseTo(0.1, 6);
  });
  it("treats missing usage as zero", () => {
    expect(costUsd("claude-sonnet-5-5", null)).toBe(0);
  });
  it("prices an unknown model at the highest listed rate", () => {
    expect(costUsd("some-future-model", { output_tokens: 1_000_000 })).toBeCloseTo(10, 6);
  });
});

describe("isOverCeiling", () => {
  it("is false just under 2.00 USD", () => {
    expect(isOverCeiling(1.999999, DAILY_CEILING_USD)).toBe(false);
  });
  it("is true at exactly 2.00 USD", () => {
    expect(isOverCeiling(2.0, DAILY_CEILING_USD)).toBe(true);
  });
  it("is true above 2.00 USD", () => {
    expect(isOverCeiling(2.5)).toBe(true);
  });
});
