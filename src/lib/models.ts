import Anthropic from "@anthropic-ai/sdk";

// Centralized model configuration — change here to update all API calls.
// claude-sonnet-4-5 was retired 2026-11-30 (API returns 404 not_found_error),
// which took /api/analyze and the homepage demo down. Model ids live ONLY here.
// Current ids: https://platform.claude.com/docs/en/models/overview
// Override per-environment via ANTHROPIC_MODEL (main model only).
export const CLAUDE_MODEL =
  process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";
// Cheapest current model, for simple structured-JSON analysis (no prose quality needed).
export const CLAUDE_MODEL_LIGHT =
  "claude-haiku-5-5";

// One-line audit hook: log token usage + cache effectiveness from any non-stream
// `messages.create` response. Stream APIs need to read `usage` from the final
// message_delta event manually.
export function logUsage(
  label: string,
  usage: { input_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number; output_tokens?: number } | undefined
) {
  if (!usage) return;
  const cacheRead = usage.cache_read_input_tokens || 0;
  const cacheWrite = usage.cache_creation_input_tokens || 0;
  const totalInput = (usage.input_tokens || 0) + cacheRead + cacheWrite;
  const hitRatio = totalInput > 0 ? Math.round((cacheRead / totalInput) * 100) : 0;
  console.log(
    `[usage:${label}] in=${usage.input_tokens} out=${usage.output_tokens} cache_read=${cacheRead} cache_write=${cacheWrite} hit=${hitRatio}%`
  );
}

// Lazy singleton. SDK default timeout is 10 minutes; our route maxDuration is
// 60s, so we cap below that to surface failures before Vercel kills the function.
// Streaming generators (lib/generator.ts, lib/editor.ts) keep their own clients
// without this timeout to avoid clipping long-form generations.
let _anthropic: Anthropic | null = null;
export function getAnthropicClient(): Anthropic {
  if (!_anthropic) {
    _anthropic = new Anthropic({
      timeout: 55_000,
      maxRetries: 2,
    });
  }
  return _anthropic;
}
