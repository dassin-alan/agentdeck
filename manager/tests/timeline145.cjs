/* R14.5 · standalone Node built-in tests for timeline145.js / timeline145.css.
 * Test-first suite: runs with Node built-ins only (no React / jsdom dependency).
 * Loads timeline145.js from sibling ./timeline145.js or ../core/timeline145.js.
 * Loads R14 helpers from ../core/{tree,shelf}.js.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

function pickFirst(candidates, label) {
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('Missing ' + label + ': tried ' + candidates.join(', '));
}

const timelinePath = pickFirst([
  path.join(__dirname, 'timeline145.js'),
  path.join(__dirname, '..', 'core', 'timeline145.js')
], 'timeline145.js');

const cssCandidates = [
  path.join(__dirname, 'timeline145.css'),
  path.join(__dirname, '..', 'core', 'timeline145.css')
];
const cssPath = cssCandidates.find(p => fs.existsSync(p)) || null;

const helperBase = pickFirst([
  path.join(__dirname, '..', 'core'),
], 'helper directory');

const treeSrc = fs.readFileSync(path.join(helperBase, 'tree.js'), 'utf8');
const shelfSrc = fs.readFileSync(path.join(helperBase, 'shelf.js'), 'utf8');
const tlSrc = fs.readFileSync(timelinePath, 'utf8');

// Minimal synchronous React-like runtime (Z) using only built-in JS.
function createMiniReact() {
  const Fragment = Symbol('Fragment');
  let stateSlots = [];
  let refSlots = [];
  let memoSlots = [];
  let idSlots = [];
  let sIdx = 0;
  let rIdx = 0;
  let mIdx = 0;
  let iIdx = 0;
  let idSeq = 0;
  let renderFn = null;
  let lastTree = null;

  function depsEqual(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!Object.is(a[i], b[i])) return false;
    }
    return true;
  }

  function expand(node) {
    if (node == null || typeof node === 'boolean') return null;
    if (typeof node === 'string' || typeof node === 'number') return String(node);
    if (Array.isArray(node)) {
      return node.flatMap(child => {
        const out = expand(child);
        return out == null ? [] : Array.isArray(out) ? out : [out];
      });
    }
    if (node.type === Fragment) {
      return expand(node.children);
    }
    if (typeof node.type === 'function') {
      const rendered = node.type(node.props || {});
      return expand(rendered);
    }
    const children = [];
    for (const child of node.children) {
      const out = expand(child);
      if (out == null) continue;
      if (Array.isArray(out)) children.push(...out);
      else children.push(out);
    }
    return {
      type: node.type,
      props: node.props || {},
      children,
      focusCalls: 0
    };
  }

  const Z = {
    Fragment,
    createElement(type, props, ...children) {
      return { type, props: props || {}, children };
    },
    useState(init) {
      const idx = sIdx++;
      if (!(idx in stateSlots)) {
        stateSlots[idx] = typeof init === 'function' ? init() : init;
      }
      const setState = val => {
        const next = typeof val === 'function' ? val(stateSlots[idx]) : val;
        if (!Object.is(next, stateSlots[idx])) {
          stateSlots[idx] = next;
          rerender();
        }
      };
      return [stateSlots[idx], setState];
    },
    useRef(init) {
      const idx = rIdx++;
      if (!(idx in refSlots)) {
        refSlots[idx] = { current: init };
      }
      return refSlots[idx];
    },
    useMemo(factory, deps) {
      const idx = mIdx++;
      const prev = memoSlots[idx];
      if (!prev || !depsEqual(prev.deps, deps)) {
        memoSlots[idx] = { deps, value: factory() };
      }
      return memoSlots[idx].value;
    },
    useCallback(fn, deps) {
      return Z.useMemo(() => fn, deps);
    },
    useId() {
      const idx = iIdx++;
      if (!(idx in idSlots)) idSlots[idx] = ':r' + (++idSeq) + ':';
      return idSlots[idx];
    }
  };

  function bindRefs(vnode, registry) {
    if (!vnode || typeof vnode === 'string') return;
    if (vnode.props && vnode.props.ref) {
      const handle = {
        node: vnode,
        focus() {
          vnode.focusCalls++;
          registry.focused = vnode;
        },
        getAttribute(name) { return vnode.props[name]; }
      };
      if (typeof vnode.props.ref === 'function') {
        vnode.props.ref(handle);
      } else if (typeof vnode.props.ref === 'object') {
        vnode.props.ref.current = handle;
      }
      vnode._handle = handle;
    }
    for (const c of vnode.children) bindRefs(c, registry);
  }

  const registry = { focused: null };

  function rerender() {
    sIdx = 0; rIdx = 0; mIdx = 0; iIdx = 0;
    lastTree = expand(renderFn());
    bindRefs(lastTree, registry);
    return lastTree;
  }

  function mount(fn) {
    stateSlots = []; refSlots = []; memoSlots = []; idSlots = [];
    registry.focused = null;
    renderFn = fn;
    return rerender();
  }

  function getText(node) {
    if (node == null) return '';
    if (typeof node === 'string') return node;
    return node.children.map(getText).join('');
  }

  function findAll(node, pred, out = []) {
    if (!node || typeof node === 'string') return out;
    if (pred(node)) out.push(node);
    for (const c of node.children) findAll(c, pred, out);
    return out;
  }

  function findOne(node, pred) {
    return findAll(node, pred)[0] || null;
  }

  function fire(node, handlerName, eventInit = {}) {
    assert.ok(node, 'target node must exist for ' + handlerName);
    const fn = node.props && node.props[handlerName];
    assert.equal(typeof fn, 'function', 'expected ' + handlerName + ' handler on ' + node.type);
    const ev = {
      defaultPrevented: false,
      propagationStopped: false,
      isComposing: false,
      currentTarget: node._handle || node,
      target: node._handle || node,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() { this.propagationStopped = true; },
      ...eventInit
    };
    fn(ev);
    return ev;
  }

  return {
    Z,
    mount,
    getTree: () => lastTree,
    getFocused: () => registry.focused,
    getText,
    findAll,
    findOne,
    fire
  };
}

function loadRuntime(customAccount) {
  const react = createMiniReact();
  const LX = t => t.environmentId + ':' + t.id;
  const ma = (environmentId, threadId) => ({ environmentId, threadId });
  const atoms = new Map();
  const accountCalls = [];
  const baseCode = shelfSrc + '\n' + treeSrc + '\n' + tlSrc;
  const exportsObj = Function(
    'Z', 'LX', 'Cv', 'r12Flags', 'ma', 'Bh', 'w', 'X',
    baseCode +
    '\nreturn {' +
    ' R145Timeline: typeof R145Timeline === "function" ? R145Timeline : null,' +
    ' r145BuildTimeline: typeof r145BuildTimeline === "function" ? r145BuildTimeline : null,' +
    ' origAccount: r12Account' +
    '};'
  )(
    react.Z,
    LX,
    t => t.cue ?? 'ready',
    { done: true, work: true },
    ma,
    { quietThreadAtom: ref => ref },
    (ref, pick = x => x) => pick(atoms.get(ref.environmentId + ':' + ref.threadId) ?? null),
    { get: ref => atoms.get(ref.environmentId + ':' + ref.threadId) }
  );

  // Also test wrapping r12Account if requested.
  if (customAccount) {
    const wrappedSrc = shelfSrc + '\n' + treeSrc + '\n' +
      'const __origR12Account = r12Account;\n' +
      'r12Account = function(arg, providers){ accountCalls.push(arg); return customAccount(arg, providers, __origR12Account); };\n' +
      tlSrc;
    const wrapped = Function(
      'Z', 'LX', 'Cv', 'r12Flags', 'ma', 'Bh', 'w', 'X', 'accountCalls', 'customAccount',
      wrappedSrc +
      '\nreturn { R145Timeline: typeof R145Timeline === "function" ? R145Timeline : null, r145BuildTimeline: typeof r145BuildTimeline === "function" ? r145BuildTimeline : null };'
    )(
      react.Z, LX, t => t.cue ?? 'ready', { done: true, work: true }, ma,
      { quietThreadAtom: ref => ref },
      (ref, pick = x => x) => pick(atoms.get(ref.environmentId + ':' + ref.threadId) ?? null),
      { get: ref => atoms.get(ref.environmentId + ':' + ref.threadId) },
      accountCalls,
      customAccount
    );
    return { ...react, ...wrapped, accountCalls };
  }

  return { ...react, ...exportsObj, accountCalls };
}

// Synthetic fixtures.
const T0 = Date.UTC(2026, 11, 27, 9, 0, 0);
const ENV = 'local';

function makeThread(overrides = {}) {
  const rid = overrides.rid || 'r2';
  const status = overrides.status || 'completed';
  const base = {
    environmentId: ENV,
    id: 'p1',
    title: '主任务',
    providerInstanceId: 'codex_team_2',
    modelSelection: { model: 'gpt-5', options: [{ id: 'reasoningEffort', value: 'high' }] },
    source: {
      id: 'p1',
      status,
      latestRunId: rid,
      latestRunRequestedAt: T0 + 50000,
      latestRunStartedAt: T0 + 55000,
      latestRunCompletedAt: status === 'completed' ? T0 + 160000 : null,
      providerInstanceId: 'codex_team_2',
      updatedAt: T0 + 160000
    },
    latestRun: {
      runId: rid,
      status,
      providerInstanceId: 'codex_team_2',
      modelSelection: { model: 'gpt-5', options: [{ id: 'reasoningEffort', value: 'high' }] }
    }
  };
  return { ...base, ...overrides };
}

function makeRow(t, extra = {}) {
  return { t, online: true, now: T0 + 170000, ...extra };
}

// Poison getter helper to prove we NEVER read body fields.
function poison(obj, fields, label) {
  for (const k of fields) {
    Object.defineProperty(obj, k, {
      enumerable: false,
      configurable: true,
      get() {
        throw new Error('Forbidden body read: ' + label + '.' + k);
      }
    });
  }
  return obj;
}

const tests = [];
function test(name, fn) {
  tests.push({ name, fn });
}

// 1. Contract & static hygiene
test('exports R145Timeline function without JSX, imports, network or storage', () => {
  const rt = loadRuntime();
  assert.equal(typeof rt.R145Timeline, 'function', 'R145Timeline must be a function');
  assert.equal(typeof rt.r145BuildTimeline, 'function', 'r145BuildTimeline must be a function');
  assert.doesNotMatch(tlSrc, /\b(import|export)\s+/, 'must be plain injectable JS without ES module syntax');
  assert.doesNotMatch(tlSrc, /\brequire\s*\(/, 'must not call require()');
  assert.doesNotMatch(tlSrc, /\b(fetch|XMLHttpRequest|WebSocket|localStorage|sessionStorage|indexedDB|setTimeout|setInterval|sendBeacon)\b/, 'must not make requests, timers, or persist state');
  assert.doesNotThrow(() => new Function(tlSrc), 'must parse as plain ES JavaScript without JSX');
  assert.doesNotMatch(tlSrc, /<\/[A-Za-z]|<[A-Za-z][A-Za-z0-9]*\s+[A-Za-z-]+\s*=/, 'must not contain JSX tags');
});

// 2. Default collapsed state + accessible button toggle + keyboard Escape restores focus
test('renders collapsed by default with accessible button and keyboard toggle/Escape', () => {
  const rt = loadRuntime();
  const t = makeThread();
  const detail = {
    environmentId: ENV,
    thread: { id: 'p1' },
    runs: [
      { id: 'r2', threadId: 'p1', status: 'completed', startedAt: T0 + 55000, completedAt: T0 + 160000, providerInstanceId: 'codex_team_2', modelSelection: { model: 'gpt-5', options: [{ id: 'reasoningEffort', value: 'high' }] }, executedModel: 'gpt-5-actual' }
    ],
    subagents: [],
    turnItems: [],
    providerTurns: []
  };

  let tree = rt.mount(() => rt.Z.createElement(rt.R145Timeline, { row: makeRow(t), detail, now: T0 + 170000 }));
  assert.equal(tree.type, 'section');
  assert.equal(tree.props['aria-label'], '执行时间线');

  const toggle = rt.findOne(tree, n => n.type === 'button' && n.props['aria-expanded'] !== undefined);
  assert.ok(toggle, 'must render native toggle button');
  assert.equal(toggle.props['aria-expanded'], false);
  assert.ok(toggle.props['aria-controls'], 'toggle must reference panel via aria-controls');
  const panelId = toggle.props['aria-controls'];
  assert.equal(rt.findOne(tree, n => n.props.id === panelId), null, 'panel must not render while collapsed');

  // Expand via click
  rt.fire(toggle, 'onClick');
  tree = rt.getTree();
  const expandedToggle = rt.findOne(tree, n => n.type === 'button' && n.props['aria-expanded'] !== undefined);
  assert.equal(expandedToggle.props['aria-expanded'], true);
  const panel = rt.findOne(tree, n => n.props.id === panelId);
  assert.ok(panel, 'panel must exist when expanded');

  // Pressing Escape inside expanded panel collapses, stops propagation, and restores focus to toggle.
  const ev = rt.fire(panel, 'onKeyDown', { key: 'Escape' });
  assert.equal(ev.defaultPrevented, true);
  assert.equal(ev.propagationStopped, true);
  tree = rt.getTree();
  const afterToggle = rt.findOne(tree, n => n.type === 'button' && n.props['aria-expanded'] !== undefined);
  assert.equal(afterToggle.props['aria-expanded'], false);
  assert.equal(afterToggle.focusCalls >= 1, true, 'Escape must restore focus to toggle button');
});

// 3. Explicit lineage chain (root -> restart -> manual) & excludes unrelated/rolled-back runs
test('shows explicit continuation chain, excludes unrelated/rolled_back runs, flags truncation', () => {
  const rt = loadRuntime();
  const t = makeThread({ rid: 'r3' });
  const detail = {
    environmentId: ENV,
    thread: { id: 'p1' },
    runs: [
      { id: 'r_unrelated', threadId: 'p1', status: 'completed', startedAt: T0 - 50000, completedAt: T0 - 40000, providerInstanceId: 'codex_plus_1' },
      { id: 'r_rolled', threadId: 'p1', status: 'rolled_back', startedAt: T0 - 10000, completedAt: T0 - 5000 },
      { id: 'r1', threadId: 'p1', status: 'interrupted', startedAt: T0, completedAt: T0 + 20000, providerInstanceId: 'antigravity_2', modelSelection: { model: 'gem-ask', options: [{ id: 'thought_level', value: 'medium' }] }, executedModel: 'gem-real' },
      { id: 'r2', threadId: 'p1', status: 'failed', restartContinuationOfRunId: 'r1', startedAt: T0 + 30000, completedAt: T0 + 50000, providerInstanceId: 'antigravity_3', modelSelection: { model: 'gem-2', options: [{ id: 'reasoningEffort', value: 'low' }] } },
      { id: 'r3', threadId: 'p1', status: 'completed', manualContinuationOfRunId: 'r2', startedAt: T0 + 60000, completedAt: T0 + 100000, activeAttemptId: 'att3', providerInstanceId: 'codex_team_2', modelSelection: { model: 'gpt-5', options: [{ id: 'reasoningEffort', value: 'high' }] } }
    ],
    providerTurns: [
      { runAttemptId: 'att3', ordinal: 1, model: 'gpt-5-old' },
      { runAttemptId: 'att3', ordinal: 2, model: 'gpt-5-final' }
    ],
    subagents: [],
    turnItems: []
  };

  const vm = rt.r145BuildTimeline(makeRow(t), detail, T0 + 110000);
  assert.equal(vm.verified, true);
  assert.deepEqual(vm.chain.map(r => r.id), ['r1', 'r2', 'r3']);
  assert.deepEqual(vm.chain.map(r => r.kindLabel), ['起始轮', '重启续接', '手动续接']);
  assert.deepEqual(vm.chain.map(r => r.account), ['A1', 'A2', 'T2']);
  assert.equal(vm.chain[2].actualModel, 'gpt-5-final');
  assert.equal(vm.chain[2].actualEffort, '未知');
  assert.equal(vm.chain[0].requestedEffort, 'medium');
  assert.equal(vm.events.some(e => e.runId === 'r_unrelated' || e.runId === 'r_rolled'), false);
  // Wall-clock span (0 -> 100s = 100s) vs closed run coverage (20 + 20 + 40 = 80s) vs current run (40s)
  assert.equal(vm.metrics.currentRunElapsedMs, 40000);
  assert.equal(vm.metrics.chainSpanMs, 100000);
  assert.equal(vm.metrics.chainCoverageMs, 80000);
  assert.equal(vm.lineageWarning, null);

  // Truncated lineage (missing parent run)
  const truncated = {
    ...detail,
    runs: [
      { id: 'r3', threadId: 'p1', status: 'completed', usageLimitContinuationOfRunId: 'r_missing', startedAt: T0 + 60000, completedAt: T0 + 100000 }
    ]
  };
  const vm2 = rt.r145BuildTimeline(makeRow(t), truncated, T0 + 110000);
  assert.deepEqual(vm2.chain.map(r => r.id), ['r3']);
  assert.equal(vm2.chain[0].kindLabel, '额度续接');
  assert.equal(vm2.degraded, true);
  assert.ok(vm2.lineageWarning && /截断|缺失|待核实/.test(vm2.lineageWarning), 'must warn on missing continuation parent');
  // r3 has no providerInstanceId, falls back to r12Account(t) -> T2
  assert.equal(vm2.chain[0].account, 'T2');

  // Forked lineage (two continuation parents on same run)
  const forked = {
    ...detail,
    runs: [
      { id: 'r3', threadId: 'p1', status: 'completed', manualContinuationOfRunId: 'r1', restartContinuationOfRunId: 'r2', startedAt: T0 + 60000, completedAt: T0 + 100000 }
    ]
  };
  const vm3 = rt.r145BuildTimeline(makeRow(t), forked, T0 + 110000);
  assert.ok(vm3.lineageWarning && /分叉|待核实/.test(vm3.lineageWarning), 'must warn on ambiguous multi-parent fork');
});

// 4. Unverified or missing detail strictly degrades to summary and never leaks detail data
test('degrades safely when detail is null or fails r14ProjectionMatches', () => {
  const rt = loadRuntime();
  const t = makeThread({ rid: 'r2' });
  const badDetail = {
    environmentId: 'other-env',
    thread: { id: 'p1' },
    runs: [{ id: 'r2', threadId: 'p1', status: 'completed', startedAt: T0, completedAt: T0 + 1000 }],
    subagents: [{ id: 'secret-sub', threadId: 'p1', runId: 'r2', title: '不该泄露的子任务', status: 'completed', origin: 'app_owned', completionDelivery: { state: 'acknowledged', observedByRunId: 'r2' } }],
    turnItems: [{ id: 't1', runId: 'r2', type: 'command_execution', status: 'completed' }]
  };

  for (const d of [null, badDetail, { ...badDetail, environmentId: ENV, runs: [{ id: 'wrong', threadId: 'p1', status: 'completed' }] }]) {
    const vm = rt.r145BuildTimeline(makeRow(t), d, T0 + 5000);
    assert.equal(vm.verified, false);
    assert.equal(vm.degraded, true);
    assert.equal(vm.events.length, 0);
    assert.equal(vm.chain.length, 0);
    assert.equal(vm.account.verified, false);

    const tree = rt.mount(() => rt.Z.createElement(rt.R145Timeline, { row: makeRow(t), detail: d, now: T0 + 5000 }));
    rt.fire(rt.findOne(tree, n => n.type === 'button' && n.props['aria-expanded'] !== undefined), 'onClick');
    const txt = rt.getText(rt.getTree());
    assert.doesNotMatch(txt, /不该泄露的子任务/);
    assert.match(txt, /尚未载入|不匹配|待核实/);
  }
});

// 5. Subagent lifecycle: dispatch / start / complete / receipt — NO inferred receipt time, NO inferred dispatch time
test('renders subagent dispatch/start/complete/receipt without inferring receipt or dispatch times', () => {
  const rt = loadRuntime();
  const t = makeThread({ rid: 'r2' });
  const detail = {
    environmentId: ENV,
    thread: { id: 'p1' },
    runs: [
      { id: 'r1', threadId: 'p1', status: 'interrupted', startedAt: T0, completedAt: T0 + 30000, providerInstanceId: 'codex_team_1' },
      { id: 'r2', threadId: 'p1', status: 'completed', restartContinuationOfRunId: 'r1', startedAt: T0 + 40000, completedAt: T0 + 120000, providerInstanceId: 'codex_team_2' }
    ],
    subagents: [
      {
        id: 'sub1',
        threadId: 'p1',
        runId: 'r1',
        origin: 'app_owned',
        title: '代码核查',
        status: 'completed',
        providerInstanceId: 'antigravity_2',
        modelSelection: { model: 'gem-ask', options: [{ id: 'reasoningEffort', value: 'xhigh' }] },
        executedModel: 'gem-exec',
        requestedAt: T0 + 5000,
        startedAt: T0 + 10000,
        completedAt: T0 + 70000,
        updatedAt: T0 + 75000,
        childThreadId: 'c1',
        completionDelivery: { state: 'acknowledged', observedByRunId: 'r2', observedAt: T0 + 90000 }
      },
      {
        id: 'sub2',
        threadId: 'p1',
        runId: 'r2',
        origin: 'app_owned',
        title: '缺时间测试',
        status: 'completed',
        providerInstanceId: 'antigravity_3',
        startedAt: T0 + 45000,
        completedAt: T0 + 80000,
        updatedAt: T0 + 82000,
        completionDelivery: { state: 'delivered' }
      }
    ],
    turnItems: []
  };

  const vm = rt.r145BuildTimeline(makeRow(t), detail, T0 + 130000);
  const s1Events = vm.events.filter(e => e.subagentId === 'sub1');
  assert.deepEqual(s1Events.map(e => e.actionLabel), ['发出', '开始', '完成', '签收']);
  assert.equal(s1Events[0].time, T0 + 5000, 'explicit requestedAt is used');
  assert.equal(s1Events[1].time, T0 + 10000);
  assert.ok(s1Events[1].bar && s1Events[1].bar.widthPct > 0, 'closed subagent interval must draw bar');
  assert.equal(s1Events[2].time, T0 + 70000);
  assert.equal(s1Events[3].time, null, 'receipt time MUST NEVER be inferred');
  assert.equal(s1Events[3].timeLabel, '时间未记录');
  assert.equal(s1Events[3].statusLabel, '已签收');
  assert.equal(s1Events[3].bar, null, 'untimed receipt event must not draw interval bar');
  assert.equal(s1Events[1].account, 'A1');
  assert.equal(s1Events[1].requestedEffort, 'xhigh');
  assert.equal(s1Events[1].actualModel, 'gem-exec');
  assert.equal(s1Events[1].actualEffort, '未知');

  const s2Events = vm.events.filter(e => e.subagentId === 'sub2');
  assert.deepEqual(s2Events.map(e => e.actionLabel), ['发出', '开始', '完成', '签收']);
  assert.equal(s2Events[0].time, null, 'missing requestedAt must NOT fall back to startedAt');
  assert.equal(s2Events[0].timeLabel, '时间未记录');
  assert.equal(s2Events[3].time, null);
  assert.equal(s2Events[3].statusLabel, '已送达，待签收');
  assert.equal(s2Events[3].degraded, true);
  assert.equal(vm.metrics.subagentAcked, 1);
  assert.equal(vm.metrics.subagentAckPending, 1);
});

// 6. Concurrency coverage vs wall-clock elapsed vs cumulative sum
test('distinguishes concurrent overlap coverage from cumulative sum and wall-clock elapsed', () => {
  const rt = loadRuntime();
  const t = makeThread({ rid: 'r1' });
  const detail = {
    environmentId: ENV,
    thread: { id: 'p1' },
    runs: [{ id: 'r1', threadId: 'p1', status: 'completed', startedAt: T0, completedAt: T0 + 100000 }],
    subagents: [
      // [10, 70] = 60s
      { id: 'a', threadId: 'p1', runId: 'r1', origin: 'app_owned', status: 'completed', startedAt: T0 + 10000, completedAt: T0 + 70000, completionDelivery: { state: 'acknowledged', observedByRunId: 'r1' } },
      // [20, 80] = 60s (overlaps a on [20, 70] = 50s)
      { id: 'b', threadId: 'p1', runId: 'r1', origin: 'app_owned', status: 'completed', startedAt: T0 + 20000, completedAt: T0 + 80000, completionDelivery: { state: 'acknowledged', observedByRunId: 'r1' } },
      // [80, 90] = 10s (touches b at 80 -> sequential, NOT overlapping)
      { id: 'c', threadId: 'p1', runId: 'r1', origin: 'app_owned', status: 'completed', startedAt: T0 + 80000, completedAt: T0 + 90000, completionDelivery: { state: 'acknowledged', observedByRunId: 'r1' } },
      // missing completedAt -> excluded from closed coverage
      { id: 'd', threadId: 'p1', runId: 'r1', origin: 'app_owned', status: 'running', startedAt: T0 + 30000 }
    ],
    turnItems: []
  };

  const vm = rt.r145BuildTimeline(makeRow(t), detail, T0 + 100000);
  assert.equal(vm.metrics.currentRunElapsedMs, 100000);
  assert.equal(vm.metrics.subagentSumMs, 130000);
  assert.equal(vm.metrics.subagentCoverageMs, 80000);
  assert.equal(vm.metrics.subagentOverlapMs, 50000);
  assert.equal(vm.metrics.subagentPeakConcurrency, 2);
  assert.equal(vm.metrics.subagentExcludedCount, 1);

  // Timed events must be strictly non-decreasing.
  const timed = vm.events.filter(e => e.time !== null);
  for (let i = 1; i < timed.length; i++) {
    assert.ok(timed[i - 1].time <= timed[i].time, 'timed events out of order at ' + i);
  }

  // Zero-length intervals [50, 50] must not break concurrency calculation.
  const zeroDetail = {
    environmentId: ENV,
    thread: { id: 'p1' },
    runs: [{ id: 'r1', threadId: 'p1', status: 'completed', startedAt: T0, completedAt: T0 + 10000 }],
    subagents: [
      { id: 'z1', threadId: 'p1', runId: 'r1', origin: 'app_owned', status: 'completed', startedAt: T0 + 5000, completedAt: T0 + 5000, completionDelivery: { state: 'acknowledged', observedByRunId: 'r1' } },
      { id: 'z2', threadId: 'p1', runId: 'r1', origin: 'app_owned', status: 'completed', startedAt: T0 + 5000, completedAt: T0 + 5000, completionDelivery: { state: 'acknowledged', observedByRunId: 'r1' } }
    ],
    turnItems: []
  };
  const zvm = rt.r145BuildTimeline(makeRow(t), zeroDetail, T0 + 10000);
  assert.equal(zvm.metrics.subagentCoverageMs, 0);
  assert.equal(zvm.metrics.subagentOverlapMs, 0);
  assert.equal(zvm.metrics.subagentPeakConcurrency, 1);
});

// 7. Deduplication & conflict degradation for subagents, tools, runs, and handoffs
test('deduplicates identical entries and degrades contradictory duplicates', () => {
  const rt = loadRuntime();
  const t = makeThread({
    rid: 'r1',
    handoff: { state: 'completed', startedAt: T0 + 1000, completedAt: T0 + 3000 }
  });
  const goodSub = {
    id: 's1', threadId: 'p1', runId: 'r1', origin: 'app_owned', status: 'completed',
    requestedAt: T0 + 2000, startedAt: T0 + 4000, completedAt: T0 + 8000,
    completionDelivery: { state: 'acknowledged', observedByRunId: 'r1' }
  };
  const conflictSub = {
    id: 's2', threadId: 'p1', runId: 'r1', origin: 'app_owned', status: 'completed',
    startedAt: T0 + 5000, completedAt: T0 + 9000,
    completionDelivery: { state: 'acknowledged', observedByRunId: 'r1' }
  };
  const detail = {
    environmentId: ENV,
    thread: { id: 'p1' },
    runs: [{
      id: 'r1', threadId: 'p1', status: 'completed', startedAt: T0, completedAt: T0 + 20000,
      handoff: { state: 'completed', startedAt: T0 + 1000, completedAt: T0 + 3000 }
    }],
    subagents: [
      goodSub,
      { ...goodSub },
      conflictSub,
      { ...conflictSub, completionDelivery: { state: 'pending' } }
    ],
    turnItems: [
      { id: 'cmd1', runId: 'r1', type: 'command_execution', status: 'completed', startedAt: T0 + 6000, completedAt: T0 + 7000, exitCode: 0 },
      { id: 'cmd1', runId: 'r1', type: 'command_execution', status: 'completed', startedAt: T0 + 6000, completedAt: T0 + 7000, exitCode: 0 },
      { id: 'mcp1', runId: 'r1', type: 'mcp_tool_call', status: 'completed', startedAt: T0 + 7000, completedAt: T0 + 8000 },
      { id: 'mcp1', runId: 'r1', type: 'mcp_tool_call', status: 'failed', startedAt: T0 + 7000, completedAt: T0 + 8000 },
      { id: 'subcall', runId: 'r1', type: 'subagent', subagentId: 's1', status: 'completed', startedAt: T0 + 4000, completedAt: T0 + 8000 }
    ]
  };

  const vm = rt.r145BuildTimeline(makeRow(t), detail, T0 + 25000);
  // Handoff deduplicated to 1
  const handoffs = vm.events.filter(e => e.category === 'handoff');
  assert.equal(handoffs.length, 1);
  assert.equal(handoffs[0].statusLabel, '交接完成');
  // Good subagent appears once (4 lifecycle events); conflicting subagent degraded to 1 conflict event
  assert.equal(vm.events.filter(e => e.subagentId === 's1' && e.actionLabel === '完成').length, 1);
  const s2 = vm.events.filter(e => e.subagentId === 's2');
  assert.equal(s2.length, 1);
  assert.equal(s2[0].degraded, true);
  assert.match(s2[0].statusLabel, /待核实/);
  assert.equal(vm.metrics.subagentAcked, 1);
  // Tool deduplicated: cmd1 (1), mcp1 (1 degraded conflict), subcall matching known s1 skipped
  const tools = vm.events.filter(e => e.category === 'tool');
  assert.equal(tools.length, 2);
  const mcp = tools.find(e => e.actionLabel === 'MCP 工具');
  assert.ok(mcp && mcp.degraded && /待核实/.test(mcp.statusLabel));
  assert.equal(vm.degraded, true);
});

// 8. Strictly never reads body fields & never renders raw result/command/text
test('never accesses forbidden body fields on messages, subagents, turnItems, runs, or handoff', () => {
  const rt = loadRuntime();
  const bodyKeys = ['text', 'content', 'body', 'command', 'input', 'output', 'args', 'stdout', 'stderr', 'diff', 'patch', 'error', 'summary', 'reason', 'note'];
  const t = makeThread({
    rid: 'r1',
    handoff: poison({ state: 'switching', startedAt: T0 + 1000 }, bodyKeys, 't.handoff')
  });
  const msg = poison({ runId: 'r1', threadId: 'p1', role: 'assistant', delegatedCompletion: { parentRunId: 'r1', taskIds: ['s1'] } }, bodyKeys, 'message');
  const sub = poison({
    id: 's1', threadId: 'p1', runId: 'r1', origin: 'app_owned', status: 'completed',
    title: '安全子任务', startedAt: T0 + 2000, completedAt: T0 + 6000,
    result: 'SECRET_RESULT_BODY_SHOULD_NEVER_RENDER',
    completionDelivery: { state: 'acknowledged', observedByRunId: 'r1' }
  }, bodyKeys, 'subagent');
  const cmd = poison({ id: 'c1', runId: 'r1', type: 'command_execution', status: 'completed', startedAt: T0 + 3000, completedAt: T0 + 4000, exitCode: 1 }, bodyKeys, 'turnItem');
  const run = poison({ id: 'r1', threadId: 'p1', status: 'completed', startedAt: T0, completedAt: T0 + 10000 }, bodyKeys, 'run');

  const detail = {
    environmentId: ENV,
    thread: { id: 'p1' },
    runs: [run],
    messages: [msg],
    subagents: [sub],
    turnItems: [cmd]
  };

  const vm = rt.r145BuildTimeline(makeRow(t), detail, T0 + 12000);
  // exitCode: 1 overrides completed -> 失败
  const toolEv = vm.events.find(e => e.category === 'tool');
  assert.equal(toolEv.statusLabel, '失败');
  assert.equal(vm.metrics.toolFailedCount, 1);

  const tree = rt.mount(() => rt.Z.createElement(rt.R145Timeline, { row: makeRow(t), detail, now: T0 + 12000 }));
  rt.fire(rt.findOne(tree, n => n.type === 'button' && n.props['aria-expanded'] !== undefined), 'onClick');
  const txt = rt.getText(rt.getTree());
  assert.doesNotMatch(txt, /SECRET_RESULT_BODY_SHOULD_NEVER_RENDER/);
  assert.match(txt, /命令执行/);
  assert.match(txt, /失败/);
});

// 9. Account verification calls r12Account(t)
test('resolves verified accounts via r12Account and marks missing/unverified properly', () => {
  const rt = loadRuntime((arg, _providers, orig) => orig(arg));
  const t = makeThread({ rid: 'r1', providerInstanceId: 'antigravity_2', source: { id: 'p1', status: 'completed', latestRunId: 'r1', latestRunStartedAt: T0, latestRunCompletedAt: T0 + 5000, providerInstanceId: 'antigravity_2' }, latestRun: { runId: 'r1', status: 'completed', providerInstanceId: 'antigravity_2' } });
  const detail = {
    environmentId: ENV,
    thread: { id: 'p1' },
    runs: [{ id: 'r1', threadId: 'p1', status: 'completed', startedAt: T0, completedAt: T0 + 5000 }],
    subagents: [{ id: 's1', threadId: 'p1', runId: 'r1', origin: 'app_owned', status: 'completed', startedAt: T0 + 1000, completedAt: T0 + 2000, providerInstanceId: 'very_long_unverified_provider_id_123456', completionDelivery: { state: 'acknowledged', observedByRunId: 'r1' } }],
    turnItems: []
  };

  const vm = rt.r145BuildTimeline(makeRow(t), detail, T0 + 6000);
  assert.ok(rt.accountCalls.includes(t), 'must invoke r12Account(t) for verified thread fallback');
  assert.equal(vm.account.label, 'A1');
  assert.equal(vm.account.verified, true);
  const subStart = vm.events.find(e => e.subagentId === 's1' && e.actionLabel === '开始');
  assert.equal(subStart.account, '未知账号');
  assert.equal(subStart.accountVerified, false);
});

// 10. Filter chips keyboard navigation & category filtering
test('supports keyboard-navigable filter chips and narrows visible events', () => {
  const rt = loadRuntime();
  const t = makeThread({ rid: 'r1' });
  const detail = {
    environmentId: ENV,
    thread: { id: 'p1' },
    runs: [{ id: 'r1', threadId: 'p1', status: 'completed', startedAt: T0, completedAt: T0 + 10000 }],
    subagents: [{ id: 's1', threadId: 'p1', runId: 'r1', origin: 'app_owned', title: '子项', status: 'completed', startedAt: T0 + 1000, completedAt: T0 + 5000, completionDelivery: { state: 'pending' } }],
    turnItems: [{ id: 'f1', runId: 'r1', type: 'file_change', status: 'completed', startedAt: T0 + 2000, completedAt: T0 + 3000 }]
  };

  let tree = rt.mount(() => rt.Z.createElement(rt.R145Timeline, { row: makeRow(t), detail, now: T0 + 12000 }));
  rt.fire(rt.findOne(tree, n => n.type === 'button' && n.props['aria-expanded'] !== undefined), 'onClick');
  tree = rt.getTree();

  const filterBtns = rt.findAll(tree, n => n.type === 'button' && n.props['data-r145-filter']);
  assert.ok(filterBtns.length >= 4, 'expected filter buttons for available categories');
  const toolBtn = filterBtns.find(b => b.props['data-r145-filter'] === 'tool');
  assert.ok(toolBtn);
  rt.fire(toolBtn, 'onClick');
  tree = rt.getTree();
  const visibleItems = rt.findAll(tree, n => n.type === 'li' && n.props.className && n.props.className.includes('r145-tl-item'));
  assert.equal(visibleItems.length, 1);
  assert.match(rt.getText(visibleItems[0]), /文件变更/);

  // Filter toolbar ArrowRight moves focus to next chip
  const toolbar = rt.findOne(tree, n => n.props.role === 'toolbar');
  assert.ok(toolbar);
  const currentFilters = rt.findAll(toolbar, n => n.type === 'button' && n.props['data-r145-filter']);
  const toolIdx = currentFilters.findIndex(b => b.props['data-r145-filter'] === 'tool');
  const nextKey = (currentFilters[toolIdx + 1] || currentFilters[0]).props['data-r145-filter'];
  const arrowEv = rt.fire(toolbar, 'onKeyDown', { key: 'ArrowRight', target: currentFilters[toolIdx]._handle || currentFilters[toolIdx] });
  assert.equal(arrowEv.defaultPrevented, true);
  assert.equal(rt.getFocused() && rt.getFocused().props['data-r145-filter'], nextKey, 'ArrowRight must focus next filter button');
  assert.equal(rt.findOne(rt.getTree(), n => n.props['data-r145-filter'] === nextKey).props['aria-pressed'], true);

  // Switch back to all and navigate event list with ArrowDown / End / Home
  const allBtn = rt.findOne(rt.getTree(), n => n.props['data-r145-filter'] === 'all');
  rt.fire(allBtn, 'onClick');
  const list = rt.findOne(rt.getTree(), n => n.type === 'ol' && n.props.className === 'r145-tl-list');
  const downEv = rt.fire(list, 'onKeyDown', { key: 'ArrowDown' });
  assert.equal(downEv.defaultPrevented, true);
  let items = rt.findAll(rt.getTree(), n => n.type === 'li' && n.props.className === 'r145-tl-item');
  assert.equal(items[1].props.tabIndex, 0);
  assert.equal(items[0].props.tabIndex, -1);
  rt.fire(rt.findOne(rt.getTree(), n => n.type === 'ol' && n.props.className === 'r145-tl-list'), 'onKeyDown', { key: 'Home' });
  items = rt.findAll(rt.getTree(), n => n.type === 'li' && n.props.className === 'r145-tl-item');
  assert.equal(items[0].props.tabIndex, 0);
});

// 12. Extra edge cases: cycle, contradictory runs, handoff conflict, requestedAt conflict, subagent tool mismatch, skewed clock, missing now, raw row
test('handles cycle, contradictory runs/handoff/requestedAt, subagent mismatch, skewed clock, missing now and raw thread row', () => {
  const rt = loadRuntime();
  const rawThread = makeThread({
    rid: 'r2',
    status: 'running',
    providerInstanceId: 'codex_team_1',
    handoff: { state: 'switching', startedAt: T0 + 1000 }
  });

  // Cycle: r1 -> r2 -> r1
  const cycleDetail = {
    environmentId: ENV,
    thread: { id: 'p1' },
    runs: [
      { id: 'r1', threadId: 'p1', status: 'interrupted', manualContinuationOfRunId: 'r2', startedAt: T0, completedAt: T0 + 10000, providerInstanceId: 'antigravity_2' },
      { id: 'r2', threadId: 'p1', status: 'running', restartContinuationOfRunId: 'r1', startedAt: T0 + 20000, providerInstanceId: 'antigravity_3', handoff: { state: 'completed', startedAt: T0 + 1000, completedAt: T0 + 2000 } }
    ],
    subagents: [
      { id: 's1', threadId: 'p1', runId: 'r1', origin: 'app_owned', status: 'completed', requestedAt: T0 + 1000, startedAt: T0 + 5000, completedAt: T0 + 4000, completionDelivery: { state: 'acknowledged', observedByRunId: 'r2' } },
      { id: 's1', threadId: 'p1', runId: 'r1', origin: 'app_owned', status: 'completed', requestedAt: T0 + 2000, startedAt: T0 + 5000, completedAt: T0 + 4000, completionDelivery: { state: 'acknowledged', observedByRunId: 'r2' } }
    ],
    turnItems: [
      { id: 'm1', runId: 'r1', type: 'subagent', subagentId: 's1', status: 'running' }
    ]
  };

  // Pass rawThread directly (no {t} wrapper) and omit now.
  const vm = rt.r145BuildTimeline(rawThread, cycleDetail);
  assert.ok(vm.lineageWarning && /环路/.test(vm.lineageWarning), 'must detect continuation cycle');
  assert.equal(vm.account.label, 'A2', 'must use r2 providerInstanceId, not shell codex_team_1');
  assert.equal(vm.chain[0].account, 'A1');
  // Contradictory handoff state between t.handoff and r2.handoff
  const hEvents = vm.events.filter(e => e.category === 'handoff');
  assert.ok(hEvents.length >= 1 && hEvents.every(e => e.degraded && /冲突|待核实/.test(e.statusLabel)));
  // Conflicting requestedAt -> null, skewed interval -> durationMs null & 时间异常
  const s1Disp = vm.events.find(e => e.subagentId === 's1' && e.actionLabel === '发出');
  assert.equal(s1Disp.time, null);
  const s1End = vm.events.find(e => e.subagentId === 's1' && e.actionLabel === '完成');
  assert.equal(s1End.durationMs, null);
  assert.equal(s1End.durationNote, '时间异常');
  // Mismatched subagent turnItem
  assert.ok(vm.events.some(e => e.category === 'tool' && e.degraded && /不一致|待核实/.test(e.statusLabel)));
  // Missing now -> active run elapsedMs is null (no Date.now() inference)
  const r2Start = vm.events.find(e => e.runId === 'r2' && e.actionLabel === '续接开始');
  assert.equal(r2Start.elapsedMs, null);

  // Duplicate contradictory runs for r2
  const dupRunDetail = {
    environmentId: ENV,
    thread: { id: 'p1' },
    runs: [
      { id: 'r2', threadId: 'p1', status: 'running', startedAt: T0 + 1000, providerInstanceId: 'antigravity_2' },
      { id: 'r2', threadId: 'p1', status: 'running', startedAt: T0 + 2000, providerInstanceId: 'antigravity_3' }
    ],
    subagents: [],
    turnItems: []
  };
  const dvm = rt.r145BuildTimeline(rawThread, dupRunDetail, T0 + 5000);
  assert.equal(dvm.chain[0].conflict, true);
  assert.equal(dvm.account.verified, false);
  assert.equal(dvm.account.label, '待核实');
  assert.equal(dvm.degraded, true);
});

// 11. CSS guardrails (when timeline145.css exists)
test('CSS supports light/dark themes, narrow screens, focus-visible and reduced motion', () => {
  assert.ok(cssPath, 'timeline145.css must exist');
  const css = fs.readFileSync(cssPath, 'utf8');
  assert.match(css, /color-scheme|prefers-color-scheme:\s*dark/, 'CSS must support dark/light schemes');
  assert.match(css, /@media\s*\(max-width:/, 'CSS must adapt to narrow screens');
  assert.match(css, /:focus-visible/, 'CSS must define clear keyboard focus styles');
  assert.match(css, /prefers-reduced-motion/, 'CSS must respect reduced motion');
});

let passed = 0;
let failed = 0;
for (const tc of tests) {
  try {
    tc.fn();
    passed++;
  } catch (err) {
    failed++;
    console.error('FAIL:', tc.name, '\n ', err && err.stack ? err.stack.split('\n').slice(0, 3).join('\n  ') : err);
  }
}

if (failed > 0) {
  console.error('R14.5 timeline tests:', passed, 'passed,', failed, 'failed');
  process.exit(1);
}
console.log('PASS R14.5 timeline', passed, 'tests');
