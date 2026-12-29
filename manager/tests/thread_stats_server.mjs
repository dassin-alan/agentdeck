/* T3-THREAD-STATS-CORE-START */
const T3TS_FALLBACK_PROXIES = [
  [/^gemini-flash-worker/i, ["gemini-3.5-flash", "gemini-3-flash-preview", "gemini-2.5-flash"]],
  [/^gemini-4-neon/i, ["gemini-4-neon", "gemini-2.5-pro"]],
  [/^gemini-pro-orchestrator/i, ["gemini-4-neon", "gemini-4-carbon", "gemini-2.5-pro"]],
  [/^gemini-(?:4-)?helium/i, ["gemini-helium", "gemini-4-helium", "gemini-2.5-pro"]],
  [/^gemini-4-carbon/i, ["gemini-4-carbon", "gemini-2.5-pro"]],
  [/^gemini-4-argon/i, ["gemini-4-argon", "gemini-2.5-pro"]],
  [/^gemini-4-hydrogen/i, ["gemini-4-hydrogen", "gemini-2.5-pro"]],
  [/^gemini-3[.\d-]*flash/i, ["gemini-3.5-flash", "gemini-2.5-flash"]],
  [/^gemini-3[.\d-]*pro/i, ["gemini-3-pro-preview", "gemini-2.5-pro"]],
  [/^gemini-/i, ["gemini-2.5-pro", "gemini-2.5-flash"]],
  [/^gpt-6/i, ["gpt-6.3-astra", "gpt-5.4", "gpt-5"]],
  [/^gpt-5.*codex/i, ["gpt-5.3-codex", "gpt-5.4", "gpt-5"]],
  [/^gpt-5/i, ["gpt-5.4", "gpt-5"]],
  [/^deepseek-v4/i, ["deepseek-v4.1-flash", "deepseek-chat"]],
  [/^deepseek-/i, ["deepseek-chat"]],
  [/^claude-opus/i, ["claude-opus-4-6", "claude-opus-4-5"]],
  [/^claude-sonnet/i, ["claude-sonnet-4-5"]],
  [/^claude-haiku/i, ["claude-haiku-4-5"]],
];

function t3tsParseJson(v) {
  if (v == null) return null;
  if (typeof v === "object") return v;
  if (typeof v !== "string" || !v.length) return null;
  try { return JSON.parse(v); } catch { return null; }
}

function t3tsNum(v) {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0;
}

function t3tsMs(v) {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v !== "string" || !v) return null;
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : null;
}

function t3tsResolveRate(rateTable, rawModel, helpers) {
  const m = typeof rawModel === "string" ? rawModel.trim() : "";
  if (!m || !rateTable || rateTable.size === 0) return { rate: null, costSource: "unpriced", fallbackModel: null };
  const norm = helpers.antigravityRateModel ? helpers.antigravityRateModel(m) : m;
  const bare = helpers.bareModelName ? helpers.bareModelName(m) : (m.includes("/") ? m.slice(m.lastIndexOf("/") + 1) : m);
  for (const cand of [norm, m, bare]) {
    if (!cand) continue;
    const hit = helpers.lookupRate(rateTable, cand);
    if (hit) return { rate: hit, costSource: "catalog", fallbackModel: null };
  }
  const bareNorm = helpers.bareModelName ? helpers.bareModelName(norm) : norm;
  for (const [re, targets] of T3TS_FALLBACK_PROXIES) {
    if (!re.test(bareNorm) && !re.test(bare)) continue;
    for (const tgt of targets) {
      const hit = helpers.lookupRate(rateTable, tgt);
      if (hit) return { rate: hit, costSource: "fallback", fallbackModel: tgt };
    }
  }
  return { rate: null, costSource: "unpriced", fallbackModel: null };
}

function t3tsPriceUsage(resolved, usage, ratesAtFn) {
  const { rate, costSource, fallbackModel } = resolved;
  if (!rate) {
    return {
      costUsd: 0, inputUsd: 0, cacheReadUsd: 0, cacheWriteUsd: 0, outputUsd: 0,
      cacheSavingsUsd: 0, costSource: "unpriced", fallbackModel: null,
    };
  }
  // Use standard tier without exaggerating long-context surcharge on multi-call cumulative turns.
  const u = ratesAtFn(rate, "standard", {
    uncachedInputTokens: 0, cachedInputTokens: 0, cacheCreationTokens: 0, outputTokens: 0,
  }, 1);
  const inRate = t3tsNum(u.inputCostPerToken);
  const crRate = t3tsNum(u.cacheReadCostPerToken);
  const cwRate = t3tsNum(u.cacheCreationCostPerToken);
  const outRate = t3tsNum(u.outputCostPerToken);
  const inputUsd = usage.freshInput * inRate;
  const cacheReadUsd = usage.cachedInput * crRate;
  const cacheWriteUsd = usage.cacheWrite * cwRate;
  const outputUsd = usage.output * outRate;
  const cacheSavingsUsd = usage.cachedInput * Math.max(0, inRate - crRate);
  return {
    costUsd: inputUsd + cacheReadUsd + cacheWriteUsd + outputUsd,
    inputUsd, cacheReadUsd, cacheWriteUsd, outputUsd, cacheSavingsUsd,
    costSource, fallbackModel,
  };
}

function t3tsUnionDuration(intervals) {
  const valid = intervals
    .filter(([s, e]) => Number.isFinite(s) && Number.isFinite(e) && e >= s)
    .sort((a, b) => a[0] - b[0]);
  if (!valid.length) return 0;
  let total = 0;
  let [curS, curE] = valid[0];
  for (let i = 1; i < valid.length; i++) {
    const [s, e] = valid[i];
    if (s <= curE) {
      if (e > curE) curE = e;
    } else {
      total += curE - curS;
      curS = s;
      curE = e;
    }
  }
  return total + (curE - curS);
}

function t3tsAggregateActivity(itemRows, cpCounts, hoCounts, threadSet) {
  const act = {
    commands: 0, tools: 0, fileChanges: 0, checkpoints: 0,
    reasoningSteps: 0, handoffs: 0, userMessages: 0, assistantMessages: 0,
    errors: 0, interrupts: 0,
  };
  let cpItems = 0, hoItems = 0;
  for (const r of itemRows) {
    if (!threadSet.has(r.thread_id)) continue;
    const c = t3tsNum(Number(r.cnt));
    const ty = r.type;
    if (ty === "command_execution") act.commands += c;
    else if (ty === "dynamic_tool" || ty === "tool_call" || ty === "mcp_tool_call") act.tools += c;
    else if (ty === "file_change") act.fileChanges += c;
    else if (ty === "reasoning") act.reasoningSteps += c;
    else if (ty === "user_message") act.userMessages += c;
    else if (ty === "assistant_message") act.assistantMessages += c;
    else if (ty === "error") act.errors += c;
    else if (ty === "run_interrupt_request") act.interrupts += c;
    else if (ty === "checkpoint") cpItems += c;
    else if (ty === "handoff") hoItems += c;
  }
  let cpTbl = 0, hoTbl = 0;
  for (const r of cpCounts) if (threadSet.has(r.thread_id)) cpTbl += t3tsNum(Number(r.cnt));
  for (const r of hoCounts) if (threadSet.has(r.thread_id)) hoTbl += t3tsNum(Number(r.cnt));
  act.checkpoints = cpTbl > 0 ? cpTbl : cpItems;
  act.handoffs = hoTbl > 0 ? hoTbl : hoItems;
  return act;
}

function t3tsComputeScope(data, threadSet, rootThreadId, subagentTitleMap, rateTable, helpers, nowMs) {
  const turnsRaw = data.turns
    .filter((r) => threadSet.has(r.thread_id))
    .map((r) => {
      const sMs = t3tsMs(r.started_at);
      const eMs = t3tsMs(r.completed_at);
      return { r, sMs, eMs };
    })
    .sort((a, b) => {
      const ta = a.sMs ?? a.eMs ?? Number.MAX_SAFE_INTEGER;
      const tb = b.sMs ?? b.eMs ?? Number.MAX_SAFE_INTEGER;
      if (ta !== tb) return ta - tb;
      return (Number(a.r.ordinal) || 0) - (Number(b.r.ordinal) || 0);
    });

  const tokens = {
    total: 0, input: 0, freshInput: 0, cachedInput: 0, cacheWrite: 0,
    output: 0, reasoning: 0, visibleOutput: 0, cacheHitRate: 0,
  };
  const cost = {
    totalUsd: 0, inputUsd: 0, cacheReadUsd: 0, cacheWriteUsd: 0, outputUsd: 0,
    cacheSavingsUsd: 0, hasFallback: false, hasUnpriced: false, unpricedTurns: 0,
  };
  const turns = {
    total: 0, reported: 0, complete: 0, partial: 0, unavailable: 0,
    running: 0, failed: 0, interrupted: 0, cancelled: 0,
  };
  const modelMap = new Map();
  const rateCache = new Map();
  const getRate = (m) => {
    const key = typeof m === "string" ? m.trim() : "";
    if (!rateCache.has(key)) rateCache.set(key, t3tsResolveRate(rateTable, key, helpers));
    return rateCache.get(key);
  };

  let latestCtx = null;
  let latestCtxAt = -1;
  const considerCtx = (tu, fallbackAt) => {
    if (!tu || typeof tu !== "object") return;
    const used = typeof tu.usedTokens === "number" && Number.isFinite(tu.usedTokens) ? tu.usedTokens : null;
    if (used === null) return;
    const at = t3tsMs(tu.updatedAt) ?? fallbackAt ?? 0;
    if (at >= latestCtxAt) {
      latestCtxAt = at;
      latestCtx = {
        usedTokens: used,
        maxTokens: typeof tu.maxTokens === "number" && Number.isFinite(tu.maxTokens) && tu.maxTokens > 0 ? tu.maxTokens : null,
        promptCacheExpiresAt: typeof tu.promptCacheExpiresAt === "string" ? tu.promptCacheExpiresAt : null,
      };
    }
  };

  const timelineAll = [];
  const turnIntervals = [];
  const runModelByThreadOrd = new Map();
  const latestModelByThreadDriver = new Map();
  for (const rn of data.runs) {
    const rm = typeof rn.model === "string" && rn.model.trim() ? rn.model.trim() : "";
    if (!rm || rm === "unknown") continue;
    if (rn.thread_id && rn.ordinal != null) {
      runModelByThreadOrd.set(rn.thread_id + ":" + String(rn.ordinal), rm);
    }
    const rdrv = (typeof rn.provider === "string" && rn.provider.trim()) || "";
    if (rn.thread_id && rdrv) latestModelByThreadDriver.set(rn.thread_id + "\0" + rdrv, rm);
  }
  for (let i = 0; i < turnsRaw.length; i++) {
    const { r, sMs, eMs } = turnsRaw[i];
    const ttu = t3tsParseJson(r.turn_token_usage_json);
    const tu = t3tsParseJson(r.token_usage_json);
    considerCtx(tu, eMs ?? sMs ?? 0);

    const status = String(r.status || "unknown");
    turns.total += 1;
    if (status === "running" || status === "pending") turns.running += 1;
    else if (status === "failed") turns.failed += 1;
    else if (status === "interrupted") turns.interrupted += 1;
    else if (status === "cancelled") turns.cancelled += 1;

    const uStatus = ttu && typeof ttu.usageStatus === "string" ? ttu.usageStatus : "unavailable";
    const hasTtuNumbers = ttu && (typeof ttu.inputTokens === "number" || typeof ttu.outputTokens === "number");
    const isReported = hasTtuNumbers && (uStatus === "complete" || uStatus === "partial");
    if (isReported) {
      turns.reported += 1;
      if (uStatus === "complete") turns.complete += 1;
      else turns.partial += 1;
    } else if (status !== "running" && status !== "pending" && status !== "cancelled") {
      turns.unavailable += 1;
    }

    const input = isReported ? t3tsNum(ttu.inputTokens) : 0;
    const cachedInput = isReported ? Math.min(input, t3tsNum(ttu.cachedInputTokens)) : 0;
    const cacheWrite = isReported ? Math.min(Math.max(0, input - cachedInput), t3tsNum(ttu.cacheCreationTokens)) : 0;
    const freshInput = isReported ? Math.max(0, input - cachedInput - cacheWrite) : 0;
    const output = isReported ? t3tsNum(ttu.outputTokens) : 0;
    const reasoning = isReported ? Math.min(output, t3tsNum(ttu.reasoningTokens)) : 0;
    const visibleOutput = isReported ? Math.max(0, output - reasoning) : 0;
    const total = input + output;

    const model = (typeof r.model === "string" && r.model.trim())
      || (ttu && Array.isArray(ttu.models) && typeof ttu.models[0] === "string" && ttu.models[0].trim())
      || runModelByThreadOrd.get(r.thread_id + ":" + String(r.ordinal))
      || latestModelByThreadDriver.get(r.thread_id + "\0" + String(r.driver || ""))
      || "unknown";
    const driver = (typeof r.driver === "string" && r.driver.trim()) || "unknown";
    const resolved = getRate(model);
    const priced = isReported
      ? t3tsPriceUsage(resolved, { freshInput, cachedInput, cacheWrite, output }, helpers.ratesAt)
      : { costUsd: 0, inputUsd: 0, cacheReadUsd: 0, cacheWriteUsd: 0, outputUsd: 0, cacheSavingsUsd: 0, costSource: resolved.costSource, fallbackModel: resolved.fallbackModel };

    if (isReported) {
      tokens.total += total;
      tokens.input += input;
      tokens.freshInput += freshInput;
      tokens.cachedInput += cachedInput;
      tokens.cacheWrite += cacheWrite;
      tokens.output += output;
      tokens.reasoning += reasoning;
      tokens.visibleOutput += visibleOutput;

      cost.totalUsd += priced.costUsd;
      cost.inputUsd += priced.inputUsd;
      cost.cacheReadUsd += priced.cacheReadUsd;
      cost.cacheWriteUsd += priced.cacheWriteUsd;
      cost.outputUsd += priced.outputUsd;
      cost.cacheSavingsUsd += priced.cacheSavingsUsd;
      if (priced.costSource === "fallback") cost.hasFallback = true;
      else if (priced.costSource === "unpriced") {
        cost.hasUnpriced = true;
        cost.unpricedTurns += 1;
      }
    }

    const mKey = driver + "\0" + model;
    let entry = modelMap.get(mKey);
    if (!entry) {
      entry = {
        model, driver, turns: 0, reportedTurns: 0, totalTokens: 0,
        inputTokens: 0, freshInputTokens: 0, cachedInputTokens: 0,
        outputTokens: 0, reasoningTokens: 0, cacheHitRate: 0,
        costUsd: 0, cacheSavingsUsd: 0,
        costSource: resolved.costSource, fallbackModel: resolved.fallbackModel,
      };
      modelMap.set(mKey, entry);
    }
    entry.turns += 1;
    if (isReported) {
      entry.reportedTurns += 1;
      entry.totalTokens += total;
      entry.inputTokens += input;
      entry.freshInputTokens += freshInput;
      entry.cachedInputTokens += cachedInput;
      entry.outputTokens += output;
      entry.reasoningTokens += reasoning;
      entry.costUsd += priced.costUsd;
      entry.cacheSavingsUsd += priced.cacheSavingsUsd;
    }

    const endEff = eMs ?? (status === "running" && sMs !== null ? Math.max(sMs, nowMs) : null);
    const durationMs = sMs !== null && endEff !== null && endEff >= sMs ? endEff - sMs : 0;
    if (sMs !== null && endEff !== null && endEff >= sMs) turnIntervals.push([sMs, endEff]);

    const isSub = r.thread_id !== rootThreadId;
    const label = isSub ? (subagentTitleMap.get(r.thread_id) || "子代理") : ("R" + (Number(r.ordinal) || (i + 1)));
    timelineAll.push({
      index: i + 1,
      threadId: r.thread_id,
      isSubagent: isSub,
      label: String(label).slice(0, 48),
      model, driver, status,
      usageStatus: isReported ? uStatus : "unavailable",
      totalTokens: total,
      inputTokens: input,
      freshInputTokens: freshInput,
      cachedInputTokens: cachedInput,
      outputTokens: output,
      reasoningTokens: reasoning,
      costUsd: priced.costUsd,
      costSource: priced.costSource,
      durationMs,
    });
  }

  for (const pt of data.providerThreads) {
    if (!threadSet.has(pt.thread_id)) continue;
    considerCtx(t3tsParseJson(pt.context_usage_json), 0);
  }

  tokens.cacheHitRate = tokens.input > 0 ? tokens.cachedInput / tokens.input : 0;
  const rawModels = Array.from(modelMap.values());
  const hasReportedModel = rawModels.some((m) => m.totalTokens > 0 || m.reportedTurns > 0);
  const models = rawModels
    .filter((m) => hasReportedModel ? (m.totalTokens > 0 || m.reportedTurns > 0) : m.model !== "unknown")
    .map((m) => ({ ...m, cacheHitRate: m.inputTokens > 0 ? m.cachedInputTokens / m.inputTokens : 0 }))
    .sort((a, b) => b.totalTokens - a.totalTokens || b.turns - a.turns);

  const runIntervals = [];
  let computeDurationMs = 0;
  let minStart = Infinity, maxEnd = -Infinity;
  for (const rn of data.runs) {
    if (!threadSet.has(rn.thread_id)) continue;
    const sMs = t3tsMs(rn.started_at) ?? t3tsMs(rn.requested_at);
    const eMs = t3tsMs(rn.completed_at) ?? (rn.status === "running" && sMs !== null ? Math.max(sMs, nowMs) : null);
    if (sMs !== null && sMs < minStart) minStart = sMs;
    if (eMs !== null && eMs > maxEnd) maxEnd = eMs;
    if (sMs !== null && eMs !== null && eMs >= sMs) {
      runIntervals.push([sMs, eMs]);
      computeDurationMs += eMs - sMs;
    }
  }
  const activeIntervals = runIntervals.length ? runIntervals : turnIntervals;
  if (!runIntervals.length) {
    computeDurationMs = turnIntervals.reduce((acc, [s, e]) => acc + (e - s), 0);
    for (const [s, e] of turnIntervals) {
      if (s < minStart) minStart = s;
      if (e > maxEnd) maxEnd = e;
    }
  }
  const activeDurationMs = t3tsUnionDuration(activeIntervals);
  const spanDurationMs = Number.isFinite(minStart) && Number.isFinite(maxEnd) && maxEnd >= minStart ? maxEnd - minStart : activeDurationMs;

  const MAX_TL = 48;
  const truncatedTurns = Math.max(0, timelineAll.length - MAX_TL);
  const timeline = truncatedTurns > 0 ? timelineAll.slice(timelineAll.length - MAX_TL) : timelineAll;
  const activity = t3tsAggregateActivity(data.itemRows, data.cpCounts, data.hoCounts, threadSet);

  return {
    tokens, cost, turns,
    timing: {
      activeDurationMs,
      computeDurationMs,
      spanDurationMs,
      firstAt: Number.isFinite(minStart) ? new Date(minStart).toISOString() : null,
      lastAt: Number.isFinite(maxEnd) ? new Date(maxEnd).toISOString() : null,
    },
    models,
    timeline,
    truncatedTurns,
    activity,
    contextWindow: latestCtx,
  };
}

function t3tsBuildPayload(rootThreadId, data, rateTable, helpers, nowMs = Date.now()) {
  const threadIds = new Set([rootThreadId]);
  const subTitleMap = new Map();
  const threadMetaMap = new Map();
  for (const t of data.threads) threadMetaMap.set(t.thread_id, t);
  for (const s of data.subagents) {
    if (!s.child_thread_id || s.child_thread_id === rootThreadId) continue;
    threadIds.add(s.child_thread_id);
    const meta = threadMetaMap.get(s.child_thread_id);
    const title = (typeof s.title === "string" && s.title.trim())
      || (meta && typeof meta.title === "string" && meta.title.trim())
      || "子代理";
    subTitleMap.set(s.child_thread_id, title.slice(0, 120));
  }

  const mainScope = t3tsComputeScope(data, new Set([rootThreadId]), rootThreadId, subTitleMap, rateTable, helpers, nowMs);
  const allScope = t3tsComputeScope(data, threadIds, rootThreadId, subTitleMap, rateTable, helpers, nowMs);

  const subagents = [];
  const seenSub = new Set();
  for (const s of data.subagents) {
    const cid = s.child_thread_id;
    if (!cid || cid === rootThreadId || seenSub.has(cid)) continue;
    seenSub.add(cid);
    const subSet = new Set([cid]);
    const st = t3tsComputeScope(data, subSet, rootThreadId, subTitleMap, rateTable, helpers, nowMs);
    const topModel = st.models[0];
    const sMs = t3tsMs(s.started_at);
    const eMs = t3tsMs(s.completed_at);
    const dur = sMs !== null && eMs !== null && eMs >= sMs ? eMs - sMs : st.timing.activeDurationMs;
    const costSource = st.cost.unpricedTurns > 0 && st.cost.totalUsd === 0
      ? "unpriced"
      : st.cost.hasFallback ? "fallback" : (topModel?.costSource || "unpriced");
    subagents.push({
      threadId: cid,
      title: subTitleMap.get(cid) || "子代理",
      driver: (typeof s.driver === "string" && s.driver) || topModel?.driver || "unknown",
      model: (typeof s.model === "string" && s.model) || topModel?.model || "unknown",
      status: String(s.status || "unknown"),
      totalTokens: st.tokens.total,
      inputTokens: st.tokens.input,
      cachedInputTokens: st.tokens.cachedInput,
      outputTokens: st.tokens.output,
      reasoningTokens: st.tokens.reasoning,
      costUsd: st.cost.totalUsd,
      costSource,
      durationMs: dur,
      turns: st.turns.total,
      reportedTurns: st.turns.reported,
    });
  }
  subagents.sort((a, b) => b.totalTokens - a.totalTokens || b.durationMs - a.durationMs);

  return {
    found: true,
    threadId: rootThreadId,
    generatedAt: new Date(nowMs).toISOString(),
    subagentCount: subagents.length,
    ratesLoaded: !!rateTable && rateTable.size > 0,
    main: mainScope,
    withSubagents: allScope,
    subagents,
  };
}
/* T3-THREAD-STATS-CORE-END */

/* T3-THREAD-STATS-ROUTE-START */
function t3tsBuildRoute(deps) {
  const { antigravityRateModel, lookupRate, bareModelName, ratesAt, parseRateTable, O2, X, Z, M, j, fo, tu, th, Aj, h1, a8, kx, p8, s2, Wc, _8, W } = deps;
  const t3tsRateCache = { path: "", mtimeMs: -1, checkedAt: 0, table: new Map() };
  const t3tsHelpers = { antigravityRateModel, lookupRate, bareModelName, ratesAt };

  const t3tsGetRateTable = M(function* () {
    const { stateDir } = yield* O2;
    const fsSvc = yield* X;
    const pathSvc = yield* Z;
    const filePath = pathSvc.join(stateDir, "usage-model-rates.json");
    const now = Date.now();
    if (t3tsRateCache.path === filePath && t3tsRateCache.table.size > 0 && now - t3tsRateCache.checkedAt < 3e5) {
      return t3tsRateCache.table;
    }
    t3tsRateCache.checkedAt = now;
    const statOpt = yield* fsSvc.stat(filePath).pipe(tu);
    if (j(statOpt)) return t3tsRateCache.table;
    const mtimeMs = fo(statOpt.value.mtime)?.getTime() ?? 0;
    if (t3tsRateCache.path === filePath && t3tsRateCache.mtimeMs === mtimeMs && t3tsRateCache.table.size > 0) {
      return t3tsRateCache.table;
    }
    const rawOpt = yield* fsSvc.readFileString(filePath).pipe(tu);
    if (j(rawOpt)) return t3tsRateCache.table;
    try {
      const obj = JSON.parse(rawOpt.value);
      const doc = obj && typeof obj === "object" && obj.document ? obj.document : obj;
      const parsed = parseRateTable(doc);
      if (parsed && parsed.size > 0) {
        t3tsRateCache.path = filePath;
        t3tsRateCache.mtimeMs = mtimeMs;
        t3tsRateCache.table = parsed;
      }
    } catch {}
    return t3tsRateCache.table;
  });

  return th(`GET`, `/api/workspace-thread-stats`, M(function* () {
    yield* Aj(h1);
    const req = yield* a8;
    const urlOpt = kx(req);
    if (j(urlOpt)) {
      return p8(JSON.stringify({ error: `bad_request` }), { status: 400, contentType: `application/json`, headers: { "cache-control": `no-store` } });
    }
    const threadId = (urlOpt.value.searchParams.get(`threadId`) ?? ``).trim();
    if (!threadId || threadId.length > 256) {
      return p8(JSON.stringify({ error: `invalid_thread_id` }), { status: 400, contentType: `application/json`, headers: { "cache-control": `no-store` } });
    }
    const sql = yield* s2;
    const rootRows = yield* sql`
      SELECT thread_id, title, default_provider, provider_instance_id
      FROM orchestration_v2_projection_threads
      WHERE thread_id = ${threadId}
      LIMIT 1
    `;
    if (!rootRows || rootRows.length === 0) {
      return p8(JSON.stringify({ found: false, threadId }), { status: 200, contentType: `application/json`, headers: { "cache-control": `no-store` } });
    }

    const discovered = new Set([threadId]);
    const subagents = [];
    let frontier = [threadId];
    for (let depth = 0; depth < 4 && frontier.length > 0 && discovered.size < 64; depth++) {
      const subRows = yield* sql`
        SELECT subagent_id, thread_id, child_thread_id, driver, provider_instance_id, status, started_at, completed_at,
          CASE WHEN json_valid(payload_json) THEN json_extract(payload_json, '$.title') ELSE NULL END AS title,
          CASE WHEN json_valid(payload_json) THEN json_extract(payload_json, '$.model') ELSE NULL END AS model,
          CASE WHEN json_valid(payload_json) THEN json_extract(payload_json, '$.origin') ELSE NULL END AS origin
        FROM orchestration_v2_projection_subagents
        WHERE thread_id IN (SELECT value FROM json_each(${JSON.stringify(frontier)}))
      `;
      const next = [];
      for (const s of subRows || []) {
        subagents.push(s);
        const cid = typeof s.child_thread_id === "string" ? s.child_thread_id : "";
        if (cid && !discovered.has(cid) && discovered.size < 64) {
          discovered.add(cid);
          next.push(cid);
        }
      }
      frontier = next;
    }

    const idsJson = JSON.stringify(Array.from(discovered));
    const threads = yield* sql`
      SELECT thread_id, title, default_provider, provider_instance_id
      FROM orchestration_v2_projection_threads
      WHERE thread_id IN (SELECT value FROM json_each(${idsJson}))
    `;
    const turns = yield* sql`
      SELECT provider_turn_id, thread_id, provider_thread_id, run_attempt_id, ordinal, status, started_at, completed_at,
        CASE WHEN json_valid(payload_json) THEN json_extract(payload_json, '$.model') ELSE NULL END AS model,
        CASE WHEN json_valid(payload_json) THEN json_extract(payload_json, '$.nativeTurnRef.driver') ELSE NULL END AS driver,
        CASE WHEN json_valid(payload_json) THEN json_extract(payload_json, '$.tokenUsage') ELSE NULL END AS token_usage_json,
        CASE WHEN json_valid(payload_json) THEN json_extract(payload_json, '$.turnTokenUsage') ELSE NULL END AS turn_token_usage_json
      FROM orchestration_v2_projection_provider_turns
      WHERE thread_id IN (SELECT value FROM json_each(${idsJson}))
    `;
    const runs = yield* sql`
      SELECT run_id, thread_id, ordinal, provider, provider_instance_id, status, requested_at, completed_at,
        CASE WHEN json_valid(payload_json) THEN json_extract(payload_json, '$.startedAt') ELSE NULL END AS started_at,
        CASE WHEN json_valid(payload_json) THEN json_extract(payload_json, '$.modelSelection.model') ELSE NULL END AS model,
        CASE WHEN json_valid(payload_json) THEN json_extract(payload_json, '$.contextHandoffId') ELSE NULL END AS handoff_id
      FROM orchestration_v2_projection_runs
      WHERE thread_id IN (SELECT value FROM json_each(${idsJson}))
    `;
    const itemRows = yield* sql`
      SELECT thread_id, type, status, COUNT(*) AS cnt
      FROM orchestration_v2_projection_turn_items
      WHERE thread_id IN (SELECT value FROM json_each(${idsJson}))
      GROUP BY thread_id, type, status
    `;
    const cpCounts = yield* sql`
      SELECT thread_id, COUNT(*) AS cnt
      FROM orchestration_v2_projection_checkpoints
      WHERE thread_id IN (SELECT value FROM json_each(${idsJson}))
      GROUP BY thread_id
    `;
    const hoCounts = yield* sql`
      SELECT thread_id, COUNT(*) AS cnt
      FROM orchestration_v2_projection_context_handoffs
      WHERE thread_id IN (SELECT value FROM json_each(${idsJson}))
      GROUP BY thread_id
    `;
    const providerThreads = yield* sql`
      SELECT thread_id, driver, provider_instance_id,
        CASE WHEN json_valid(payload_json) THEN json_extract(payload_json, '$.contextUsage') ELSE NULL END AS context_usage_json
      FROM orchestration_v2_projection_provider_threads
      WHERE thread_id IN (SELECT value FROM json_each(${idsJson}))
    `;

    const rateTable = yield* t3tsGetRateTable;
    const payload = t3tsBuildPayload(threadId, { threads, subagents, turns, runs, itemRows, cpCounts, hoCounts, providerThreads }, rateTable, t3tsHelpers, Date.now());
    return p8(JSON.stringify(payload), { status: 200, contentType: `application/json`, headers: { "cache-control": `no-store` } });
  }).pipe(
    Wc({
      EnvironmentAuthInvalidError: _8,
      EnvironmentInternalError: _8,
      EnvironmentScopeRequiredError: _8,
    }),
    W(() => p8(JSON.stringify({ error: `stats_unavailable` }), { status: 500, contentType: `application/json`, headers: { "cache-control": `no-store` } })),
  ));
}
/* T3-THREAD-STATS-ROUTE-END */

export {
  t3tsResolveRate,
  t3tsPriceUsage,
  t3tsUnionDuration,
  t3tsAggregateActivity,
  t3tsComputeScope,
  t3tsBuildPayload,
  t3tsBuildRoute,
};
