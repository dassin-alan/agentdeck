import assert from "node:assert/strict";
import {
  t3tsBuildPayload,
  t3tsBuildRoute,
  t3tsPriceUsage,
  t3tsResolveRate,
  t3tsUnionDuration,
} from "./thread_stats_server.mjs";

const makeRateTable = (obj) => {
  const m = new Map();
  for (const [k, v] of Object.entries(obj)) m.set(k.toLowerCase(), v);
  return m;
};
const helpers = {
  antigravityRateModel: (e) => e.replace(/-(?:high|medium|low|orchestrator|agent)$/, ""),
  bareModelName: (e) => (e.includes("/") ? e.slice(e.lastIndexOf("/") + 1) : e),
  lookupRate: (tbl, k) => tbl.get(String(k || "").trim().toLowerCase()) ?? null,
  ratesAt: (r) => r,
};

// 1. Interval union test (overlapping concurrent runs vs sequential)
assert.equal(t3tsUnionDuration([[0, 100], [50, 160], [200, 250]]), 210);
assert.equal(t3tsUnionDuration([]), 0);

// 2. Pricing resolution: catalog, fallback, unpriced + cache savings
const sampleRates = makeRateTable({
  "gpt-6.3-astra": { inputCostPerToken: 10e-6, cacheReadCostPerToken: 1e-6, cacheCreationCostPerToken: 0, outputCostPerToken: 40e-6 },
  "gemini-2.5-flash": { inputCostPerToken: 0.3e-6, cacheReadCostPerToken: 0.03e-6, cacheCreationCostPerToken: 0, outputCostPerToken: 2.5e-6 },
});
assert.equal(t3tsResolveRate(sampleRates, "gpt-6.3-astra", helpers).costSource, "catalog");
const fb = t3tsResolveRate(sampleRates, "gemini-flash-worker-agy", helpers);
assert.equal(fb.costSource, "fallback");
assert.equal(fb.fallbackModel, "gemini-2.5-flash");
assert.equal(t3tsResolveRate(sampleRates, "totally-unknown-x", helpers).costSource, "unpriced");

const p = t3tsPriceUsage(
  t3tsResolveRate(sampleRates, "gpt-6.3-astra", helpers),
  { freshInput: 100_000, cachedInput: 900_000, cacheWrite: 0, output: 10_000 },
  helpers.ratesAt,
);
assert.ok(Math.abs(p.inputUsd - 1.0) < 1e-9);
assert.ok(Math.abs(p.cacheReadUsd - 0.9) < 1e-9);
assert.ok(Math.abs(p.outputUsd - 0.4) < 1e-9);
assert.ok(Math.abs(p.totalUsd ?? p.costUsd - 2.3) < 1e-9);
assert.ok(Math.abs(p.cacheSavingsUsd - 8.1) < 1e-9);

// 3. Empty thread test
const empty = t3tsBuildPayload("t0", { threads: [{ thread_id: "t0" }], subagents: [], turns: [], runs: [], itemRows: [], cpCounts: [], hoCounts: [], providerThreads: [] }, sampleRates, helpers, 1000);
assert.equal(empty.found, true);
assert.equal(empty.subagentCount, 0);
assert.equal(empty.main.tokens.total, 0);
assert.equal(empty.withSubagents.cost.totalUsd, 0);

// 4. Dual-scope + overlapping subagent + unpriced/unavailable coverage
const dual = t3tsBuildPayload(
  "root",
  {
    threads: [{ thread_id: "root", title: "Root" }, { thread_id: "sub1", title: "Worker 1" }],
    subagents: [{ child_thread_id: "sub1", title: "Worker 1", driver: "antigravity", model: "gemini-flash-worker-agy", status: "completed", started_at: "2026-01-01T00:00:30Z", completed_at: "2026-01-01T00:01:30Z" }],
    turns: [
      { thread_id: "root", ordinal: 1, status: "completed", driver: "codex", model: "gpt-6.3-astra", started_at: "2026-01-01T00:00:00Z", completed_at: "2026-01-01T00:01:00Z", turn_token_usage_json: JSON.stringify({ usageStatus: "complete", inputTokens: 100000, cachedInputTokens: 80000, outputTokens: 1000, reasoningTokens: 200 }), token_usage_json: JSON.stringify({ usedTokens: 50000, maxTokens: 200000, updatedAt: "2026-01-01T00:01:00Z" }) },
      { thread_id: "root", ordinal: 2, status: "interrupted", driver: "codex", model: "gpt-6.3-astra", started_at: "2026-01-01T00:01:10Z", completed_at: "2026-01-01T00:01:20Z", turn_token_usage_json: JSON.stringify({ usageStatus: "unavailable" }), token_usage_json: null },
      { thread_id: "sub1", ordinal: 1, status: "completed", driver: "antigravity", model: "gemini-flash-worker-agy", started_at: "2026-01-01T00:00:30Z", completed_at: "2026-01-01T00:01:30Z", turn_token_usage_json: JSON.stringify({ usageStatus: "complete", inputTokens: 50000, cachedInputTokens: 40000, outputTokens: 2000, reasoningTokens: 500 }), token_usage_json: null },
    ],
    runs: [
      { thread_id: "root", status: "completed", started_at: "2026-01-01T00:00:00Z", completed_at: "2026-01-01T00:01:00Z" },
      { thread_id: "sub1", status: "completed", started_at: "2026-01-01T00:00:30Z", completed_at: "2026-01-01T00:01:30Z" },
    ],
    itemRows: [
      { thread_id: "root", type: "command_execution", status: "completed", cnt: 5 },
      { thread_id: "sub1", type: "file_change", status: "completed", cnt: 3 },
    ],
    cpCounts: [{ thread_id: "root", cnt: 2 }],
    hoCounts: [{ thread_id: "root", cnt: 1 }],
    providerThreads: [],
  },
  sampleRates,
  helpers,
  Date.parse("2026-01-01T00:02:00Z"),
);
assert.equal(dual.subagentCount, 1);
assert.equal(dual.main.tokens.total, 101000);
assert.equal(dual.main.turns.unavailable, 1);
assert.equal(dual.withSubagents.tokens.total, 153000);
assert.equal(dual.withSubagents.timing.activeDurationMs, 90000);
assert.equal(dual.withSubagents.timing.computeDurationMs, 120000);
assert.equal(dual.withSubagents.activity.commands, 5);
assert.equal(dual.withSubagents.activity.fileChanges, 3);
assert.equal(dual.withSubagents.activity.checkpoints, 2);
assert.equal(dual.withSubagents.activity.handoffs, 1);
assert.equal(dual.withSubagents.cost.hasFallback, true);
assert.equal(dual.main.contextWindow.usedTokens, 50000);

// 4b. Zero-token unknown turns are filtered out of models while retained in turns.total
const withUnknown = t3tsBuildPayload(
  "u0",
  {
    threads: [{ thread_id: "u0", title: "U" }],
    subagents: [],
    turns: [
      { thread_id: "u0", ordinal: 1, status: "completed", driver: "codex", model: "gpt-6.3-astra", started_at: "2026-01-01T00:00:00Z", completed_at: "2026-01-01T00:00:10Z", turn_token_usage_json: JSON.stringify({ usageStatus: "complete", inputTokens: 1000, cachedInputTokens: 500, outputTokens: 200 }) },
      { thread_id: "u0", ordinal: 2, status: "cancelled", driver: "codex", model: null, started_at: "2026-01-01T00:00:20Z", completed_at: "2026-01-01T00:00:25Z", turn_token_usage_json: null },
      { thread_id: "u0", ordinal: 3, status: "running", driver: "other", model: null, started_at: "2026-01-01T00:00:30Z", completed_at: null, turn_token_usage_json: null },
    ],
    runs: [{ thread_id: "u0", ordinal: 2, model: "gpt-6.3-astra", status: "cancelled" }],
    itemRows: [], cpCounts: [], hoCounts: [], providerThreads: [],
  },
  sampleRates,
  helpers,
  Date.parse("2026-01-01T00:00:40Z"),
);
assert.equal(withUnknown.main.turns.total, 3);
assert.equal(withUnknown.main.models.some((m) => m.model === "unknown"), false);
assert.equal(withUnknown.main.models.length, 1);
assert.equal(withUnknown.main.models[0].turns, 2);

// 4c. Strict Layer anti-regression: th() returns a Layer with NO .pipe; Wc/W MUST be piped onto M(...) inside th(...)
const wcOp = { _op: "Wc" };
const wOp = { _op: "W" };
const mockLayer = t3tsBuildRoute({
  antigravityRateModel: helpers.antigravityRateModel,
  lookupRate: helpers.lookupRate,
  bareModelName: helpers.bareModelName,
  ratesAt: helpers.ratesAt,
  parseRateTable: () => new Map(),
  O2: {}, X: {}, Z: {},
  M: () => ({
    _tag: "MockEffect",
    pipe(...ops) { return { _tag: "HandledEffect", ops }; },
  }),
  j: () => false, fo: () => null, tu: Symbol("tu"),
  th: (method, routePath, handler) => {
    assert.equal(method, "GET");
    assert.equal(routePath, "/api/workspace-thread-stats");
    assert.equal(handler?._tag, "HandledEffect", "Error operators must be piped onto M(...) inside th(...)");
    assert.deepEqual(handler.ops, [wcOp, wOp]);
    return { _tag: "MockLayer", build() { return "ok"; } };
  },
  Aj: () => ({}), h1: "read", a8: {}, kx: () => ({}), p8: () => ({}), s2: {},
  Wc: () => wcOp, _8: () => ({}), W: () => wOp,
});
assert.equal(mockLayer._tag, "MockLayer");
assert.equal(typeof mockLayer.build, "function");
console.log("Unit + Layer anti-regression tests PASS");
