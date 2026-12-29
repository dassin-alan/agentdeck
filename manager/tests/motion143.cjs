"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

// Load and extract engine directly from the built main bundle between markers.
const BUNDLE_PATH = "evidence/main-Bg2NIYRp.mjs";
const BEGIN_MARKER = "/*R143_MOTION_BEGIN*/";
const END_MARKER = "/*R143_MOTION_END*/";

const bundleSource = fs.readFileSync(BUNDLE_PATH, "utf8");
const beginIdx = bundleSource.indexOf(BEGIN_MARKER);
const endIdx = bundleSource.indexOf(END_MARKER);
assert.ok(beginIdx >= 0, "Missing R143_MOTION_BEGIN marker in " + BUNDLE_PATH);
assert.ok(endIdx > beginIdx, "Missing or misplaced R143_MOTION_END marker in " + BUNDLE_PATH);
assert.equal(
  bundleSource.indexOf(BEGIN_MARKER, beginIdx + 1),
  -1,
  "Duplicate R143_MOTION_BEGIN marker found"
);
assert.equal(
  bundleSource.indexOf(END_MARKER, endIdx + 1),
  -1,
  "Duplicate R143_MOTION_END marker found"
);
const engineSource = bundleSource.slice(beginIdx, endIdx + END_MARKER.length);

// ---------- Minimal faithful fake DOM / WAAPI / MutationObserver ----------
function parseSelectorPart(part) {
  const res = { tag: null, id: null, classes: [], attrs: [], nots: [] };
  let s = part.trim();
  s = s.replace(/:not\(([^)]+)\)/g, (_, inner) => {
    res.nots.push(inner.trim());
    return "";
  });
  s = s.replace(/\[([^\]]+)\]/g, (_, body) => {
    const m = body.match(/^([a-zA-Z0-9_-]+)(?:([*^$~|]?=)(?:"([^"]*)"|'([^']*)'|([^\s\]]+))(?:[ ]+([iI]))?)?$/);
    if (m) {
      res.attrs.push({
        name: m[1],
        op: m[2] || null,
        value: m[3] !== undefined ? m[3] : m[4] !== undefined ? m[4] : m[5] !== undefined ? m[5] : null,
        icase: !!m[6]
      });
    }
    return "";
  });
  s = s.replace(/#([a-zA-Z0-9_-]+)/g, (_, id) => {
    res.id = id;
    return "";
  });
  s = s.replace(/\.([a-zA-Z0-9_-]+)/g, (_, cls) => {
    res.classes.push(cls);
    return "";
  });
  if (s && s !== "*") res.tag = s.toLowerCase();
  return res;
}

function matchesSimple(el, sel) {
  if (!el || el.nodeType !== 1) return false;
  const spec = parseSelectorPart(sel);
  if (spec.tag && el.tagName.toLowerCase() !== spec.tag) return false;
  if (spec.id && el.getAttribute("id") !== spec.id) return false;
  for (const c of spec.classes) {
    if (!el.classList.contains(c)) return false;
  }
  for (const a of spec.attrs) {
    if (!el.hasAttribute(a.name)) return false;
    if (a.op) {
      let actual = el.getAttribute(a.name);
      let expected = a.value;
      if (a.icase) {
        actual = String(actual).toLowerCase();
        expected = String(expected).toLowerCase();
      }
      if (a.op === "=" && actual !== expected) return false;
      if (a.op === "*=" && !String(actual).includes(expected)) return false;
      if (a.op === "^=" && !String(actual).startsWith(expected)) return false;
      if (a.op === "$=" && !String(actual).endsWith(expected)) return false;
    }
  }
  for (const n of spec.nots) {
    if (matchesSelector(el, n)) return false;
  }
  return true;
}

function splitSelectorChain(sel) {
  const tokens = [];
  let buf = "";
  let depth = 0;
  let quote = null;
  for (let i = 0; i < sel.length; i++) {
    const ch = sel[i];
    if (quote) {
      buf += ch;
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      buf += ch;
      continue;
    }
    if (ch === "(" || ch === "[") depth++;
    else if (ch === ")" || ch === "]") depth--;
    if (depth === 0 && (ch === ">" || ch === " ")) {
      if (buf.trim()) tokens.push(buf.trim());
      buf = "";
      if (ch === ">") tokens.push(">");
      else if (tokens.length && tokens[tokens.length - 1] !== ">" && tokens[tokens.length - 1] !== " ") {
        tokens.push(" ");
      }
      continue;
    }
    buf += ch;
  }
  if (buf.trim()) tokens.push(buf.trim());
  while (tokens.length && (tokens[tokens.length - 1] === " " || tokens[tokens.length - 1] === ">")) tokens.pop();
  return tokens;
}

function splitCommaSelectors(sel) {
  const out = [];
  let buf = "";
  let depth = 0;
  let quote = null;
  for (let i = 0; i < sel.length; i++) {
    const ch = sel[i];
    if (quote) {
      buf += ch;
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      buf += ch;
      continue;
    }
    if (ch === "(" || ch === "[") depth++;
    else if (ch === ")" || ch === "]") depth--;
    if (depth === 0 && ch === ",") {
      if (buf.trim()) out.push(buf.trim());
      buf = "";
      continue;
    }
    buf += ch;
  }
  if (buf.trim()) out.push(buf.trim());
  return out;
}

function matchesSelector(el, sel) {
  if (!el || el.nodeType !== 1 || !sel) return false;
  for (const branch of splitCommaSelectors(sel)) {
    const tokens = splitSelectorChain(branch);
    let idx = tokens.length - 1;
    let cur = el;
    let ok = true;
    while (idx >= 0) {
      const part = tokens[idx];
      if (!matchesSimple(cur, part)) {
        ok = false;
        break;
      }
      idx--;
      if (idx < 0) break;
      const comb = tokens[idx];
      idx--;
      if (comb === ">") {
        cur = cur.parentElement;
        if (!cur) {
          ok = false;
          break;
        }
      } else {
        let p = cur.parentElement;
        let found = false;
        while (p) {
          if (matchesSelectorChainPrefix(p, tokens.slice(0, idx + 1))) {
            found = true;
            break;
          }
          p = p.parentElement;
        }
        ok = found;
        break;
      }
    }
    if (ok) return true;
  }
  return false;
}

function matchesSelectorChainPrefix(el, tokens) {
  return matchesSelector(el, tokens.join(" "));
}

function createFakeEnv(options = {}) {
  const observers = [];
  const animations = [];
  const timers = new Map();
  let nextTimerId = 1;
  const winListeners = new Map();
  const docListeners = new Map();
  const storage = new Map();
  if (options.initialStorage) {
    for (const [k, v] of Object.entries(options.initialStorage)) storage.set(k, v);
  }
  let reducedMatch = !!options.reducedMotion;
  const mqlListeners = new Set();

  function emitListeners(map, type, event) {
    const list = map.get(type) || [];
    for (const rec of list.slice()) rec.fn(event);
  }

  function addMapListener(map, type, fn, opts) {
    if (!map.has(type)) map.set(type, []);
    map.get(type).push({ fn, opts });
  }

  function removeMapListener(map, type, fn) {
    const list = map.get(type);
    if (!list) return;
    const i = list.findIndex((r) => r.fn === fn);
    if (i >= 0) list.splice(i, 1);
  }

  function notifyObservers(record) {
    for (const obs of observers) {
      if (!obs.active) continue;
      if (!obs.target.contains(record.target) && obs.target !== record.target) continue;
      if (record.type === "attributes") {
        if (!obs.opts.attributes) continue;
        if (obs.opts.attributeFilter && !obs.opts.attributeFilter.includes(record.attributeName)) continue;
      } else if (record.type === "childList") {
        if (!obs.opts.childList) continue;
      } else if (record.type === "characterData") {
        if (!obs.opts.characterData) continue;
      }
      obs.cb([record]);
    }
  }

  class FakeClassList {
    constructor() {
      this.set = new Set();
    }
    add(...names) {
      for (const n of names) if (n) this.set.add(n);
    }
    remove(...names) {
      for (const n of names) this.set.delete(n);
    }
    contains(n) {
      return this.set.has(n);
    }
    syncFrom(str) {
      this.set = new Set(String(str || "").split(/\s+/).filter(Boolean));
    }
    toString() {
      return [...this.set].join(" ");
    }
  }

  class FakeStyle {
    constructor(el) {
      this._el = el;
      this._map = new Map();
      return new Proxy(this, {
        get(target, prop) {
          if (prop in target) return target[prop];
          return target._map.get(String(prop)) || "";
        },
        set(target, prop, value) {
          if (prop === "_el" || prop === "_map") {
            target[prop] = value;
            return true;
          }
          const prev = target._el.getAttribute("style");
          target._map.set(String(prop), String(value));
          target._el._attrs.set("style", target.cssText);
          if (target._el.isConnected) {
            notifyObservers({
              type: "attributes",
              target: target._el,
              attributeName: "style",
              oldValue: prev
            });
          }
          return true;
        }
      });
    }
    get cssText() {
      return [...this._map.entries()].map(([k, v]) => `${k}:${v}`).join(";");
    }
    setProperty(k, v) {
      this._map.set(k, String(v));
    }
    removeProperty(k) {
      this._map.delete(k);
    }
    getPropertyValue(k) {
      return this._map.get(k) || "";
    }
  }

  class FakeElement {
    constructor(tag, attrs = {}, text = "") {
      this.nodeType = 1;
      this.tagName = tag.toUpperCase();
      this._attrs = new Map();
      this.classList = new FakeClassList();
      this.style = new FakeStyle(this);
      this.dataset = new Proxy({}, {
        get: (_, prop) => {
          const k = "data-" + String(prop).replace(/[A-Z]/g, (m) => "-" + m.toLowerCase());
          return this._attrs.get(k);
        },
        set: (_, prop, val) => {
          const k = "data-" + String(prop).replace(/[A-Z]/g, (m) => "-" + m.toLowerCase());
          this._attrs.set(k, String(val));
          return true;
        }
      });
      this.parentNode = null;
      this.parentElement = null;
      this.children = [];
      this.childNodes = [];
      this._text = text;
      this._rect = { left: 0, top: 0, width: 120, height: 32 };
      this._scrollTop = 0;
      this._scrollLeft = 0;
      this.scrollTopWrites = 0;
      this.scrollLeftWrites = 0;
      this.scrollIntoViewCalls = 0;
      this.disabled = false;
      this.anims = [];
      for (const [k, v] of Object.entries(attrs)) {
        if (k === "class") {
          this.classList.syncFrom(v);
          this._attrs.set("class", v);
        } else if (k === "style") {
          this._attrs.set("style", v);
          for (const pair of String(v).split(";")) {
            const idx = pair.indexOf(":");
            if (idx > 0) this.style._map.set(pair.slice(0, idx).trim(), pair.slice(idx + 1).trim());
          }
        } else {
          this._attrs.set(k, String(v));
        }
      }
    }
    get className() {
      return this.classList.toString();
    }
    set className(v) {
      this.classList.syncFrom(v);
      this._attrs.set("class", String(v));
    }
    get isConnected() {
      let cur = this;
      while (cur) {
        if (cur === doc.documentElement) return true;
        cur = cur.parentNode;
      }
      return false;
    }
    get textContent() {
      if (this.children.length === 0) return this._text;
      return this.children.map((c) => c.textContent).join("");
    }
    set textContent(v) {
      const next = String(v);
      this.children = [];
      this.childNodes = [];
      this._text = next;
      if (this.isConnected) {
        notifyObservers({
          type: "childList",
          target: this,
          addedNodes: [],
          removedNodes: []
        });
      }
    }
    get nextElementSibling() {
      if (!this.parentElement) return null;
      const i = this.parentElement.children.indexOf(this);
      return i >= 0 && i + 1 < this.parentElement.children.length ? this.parentElement.children[i + 1] : null;
    }
    get scrollTop() {
      return this._scrollTop;
    }
    set scrollTop(v) {
      this.scrollTopWrites++;
      this._scrollTop = v;
    }
    get scrollLeft() {
      return this._scrollLeft;
    }
    set scrollLeft(v) {
      this.scrollLeftWrites++;
      this._scrollLeft = v;
    }
    scrollIntoView() {
      this.scrollIntoViewCalls++;
    }
    getAttribute(k) {
      if (k === "class") return this.className;
      return this._attrs.has(k) ? this._attrs.get(k) : null;
    }
    hasAttribute(k) {
      if (k === "class") return this.classList.set.size > 0;
      return this._attrs.has(k);
    }
    setAttribute(k, v) {
      const old = this.getAttribute(k);
      if (k === "class") this.classList.syncFrom(v);
      this._attrs.set(k, String(v));
      if (this.isConnected) {
        notifyObservers({
          type: "attributes",
          target: this,
          attributeName: k,
          oldValue: old
        });
      }
    }
    removeAttribute(k) {
      const old = this.getAttribute(k);
      this._attrs.delete(k);
      if (this.isConnected && old !== null) {
        notifyObservers({
          type: "attributes",
          target: this,
          attributeName: k,
          oldValue: old
        });
      }
    }
    appendChild(child) {
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      child.parentElement = this;
      this.children.push(child);
      this.childNodes.push(child);
      if (this.isConnected) {
        notifyObservers({
          type: "childList",
          target: this,
          addedNodes: [child],
          removedNodes: []
        });
      }
      return child;
    }
    removeChild(child) {
      const i = this.children.indexOf(child);
      if (i >= 0) this.children.splice(i, 1);
      const j = this.childNodes.indexOf(child);
      if (j >= 0) this.childNodes.splice(j, 1);
      child.parentNode = null;
      child.parentElement = null;
      if (this.isConnected) {
        notifyObservers({
          type: "childList",
          target: this,
          addedNodes: [],
          removedNodes: [child]
        });
      }
      return child;
    }
    contains(node) {
      let cur = node;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentNode;
      }
      return false;
    }
    matches(sel) {
      return matchesSelector(this, sel);
    }
    closest(sel) {
      let cur = this;
      while (cur && cur.nodeType === 1) {
        if (matchesSelector(cur, sel)) return cur;
        cur = cur.parentElement;
      }
      return null;
    }
    querySelectorAll(sel) {
      const out = [];
      const walk = (node) => {
        for (const c of node.children) {
          if (matchesSelector(c, sel)) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    }
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    }
    getBoundingClientRect() {
      return { ...this._rect };
    }
    getTotalLength() {
      return 160;
    }
    animate(keyframes, opts) {
      let cancelled = false;
      let finished = false;
      const anim = {
        target: this,
        keyframes,
        opts,
        cancelled: false,
        finishedFlag: false,
        onfinish: null,
        oncancel: null,
        cancel() {
          if (cancelled) return;
          cancelled = true;
          this.cancelled = true;
          if (this.oncancel) this.oncancel();
        },
        finish() {
          finished = true;
          this.finishedFlag = true;
          if (this.onfinish) this.onfinish();
        }
      };
      this.anims.push(anim);
      animations.push(anim);
      return anim;
    }
  }

  class FakeMutationObserver {
    constructor(cb) {
      this.cb = cb;
      this.active = false;
      this.target = null;
      this.opts = {};
      observers.push(this);
    }
    observe(target, opts) {
      this.target = target;
      this.opts = opts || {};
      this.active = true;
    }
    disconnect() {
      this.active = false;
    }
  }

  class FakeCustomEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.detail = init.detail;
    }
  }

  const doc = {
    documentElement: new FakeElement("html"),
    body: null,
    hidden: !!options.hidden,
    createElement: (tag) => new FakeElement(tag),
    getElementById: (id) => doc.body.querySelector(`#${id}`),
    querySelector: (sel) => doc.body.querySelector(sel),
    querySelectorAll: (sel) => doc.body.querySelectorAll(sel),
    addEventListener: (t, fn, opts) => addMapListener(docListeners, t, fn, opts),
    removeEventListener: (t, fn) => removeMapListener(docListeners, t, fn),
    dispatchEvent: (ev) => emitListeners(docListeners, ev.type, ev)
  };
  doc.body = new FakeElement("body");
  doc.documentElement.appendChild(doc.body);

  const localStorage = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k)
  };

  const win = {
    document: doc,
    localStorage,
    MutationObserver: FakeMutationObserver,
    CustomEvent: FakeCustomEvent,
    getComputedStyle: () => ({ position: "static" }),
    matchMedia: () => ({
      get matches() {
        return reducedMatch;
      },
      addEventListener: (_, fn) => mqlListeners.add(fn),
      removeEventListener: (_, fn) => mqlListeners.delete(fn)
    }),
    setTimeout: (fn, ms) => {
      const id = nextTimerId++;
      timers.set(id, { fn, ms });
      return id;
    },
    clearTimeout: (id) => timers.delete(id),
    requestAnimationFrame: (fn) => {
      const id = nextTimerId++;
      timers.set(id, { fn: () => fn(Date.now()), ms: 16 });
      return id;
    },
    cancelAnimationFrame: (id) => timers.delete(id),
    addEventListener: (t, fn, opts) => addMapListener(winListeners, t, fn, opts),
    removeEventListener: (t, fn) => removeMapListener(winListeners, t, fn),
    dispatchEvent: (ev) => emitListeners(winListeners, ev.type, ev)
  };

  const sandbox = {
    window: win,
    document: doc,
    globalThis: null,
    localStorage,
    MutationObserver: FakeMutationObserver,
    CustomEvent: FakeCustomEvent,
    Symbol,
    Object,
    Array,
    Set,
    Map,
    WeakMap,
    Number,
    String,
    Math,
    Date,
    JSON,
    RegExp,
    parseFloat,
    isFinite,
    isNaN
  };
  sandbox.globalThis = sandbox;
  win.globalThis = sandbox;

  const ctx = vm.createContext(sandbox);
  function boot() {
    return vm.runInContext(engineSource, ctx);
  }
  function flushTimers() {
    const entries = [...timers.entries()];
    timers.clear();
    for (const [, t] of entries) t.fn();
  }
  function setReducedMotion(v) {
    reducedMatch = !!v;
    for (const fn of mqlListeners) fn({ matches: reducedMatch });
  }
  function setHidden(v) {
    doc.hidden = !!v;
    doc.dispatchEvent({ type: "visibilitychange" });
  }
  function el(tag, attrs, text, parent) {
    const node = new FakeElement(tag, attrs, text);
    if (parent) parent.appendChild(node);
    return node;
  }

  return {
    win,
    doc,
    sandbox,
    storage,
    observers,
    animations,
    timers,
    winListeners,
    docListeners,
    boot,
    flushTimers,
    setReducedMotion,
    setHidden,
    el,
    emitWin: (type, detail) => win.dispatchEvent(new FakeCustomEvent(type, { detail })),
    emitDoc: (type, event) => doc.dispatchEvent({ type, ...event }),
    clearAnims: () => {
      animations.length = 0;
    },
    lastEventCount: (api, id) => api.stats().events[id] || 0
  };
}

// ---------- Test runner ----------
const tests = [];
function test(name, fn) {
  tests.push({ name, fn });
}

// Marker & static safety checks
test("T00_markers_and_no_network", () => {
  assert.ok(engineSource.startsWith(BEGIN_MARKER));
  assert.ok(engineSource.endsWith(END_MARKER));
  const codeOnly = engineSource.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
  assert.ok(!/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon/.test(codeOnly), "Engine must never perform network calls");
  assert.ok(!/scrollIntoView\s*\(/.test(codeOnly), "Engine must never call scrollIntoView");
  assert.ok(!/new\s+(?:MouseEvent|PointerEvent)/.test(codeOnly), "Engine must never simulate mouse/pointer events");
  assert.ok(!/\.scrollTop\s*=|\.scrollLeft\s*=/.test(codeOnly), "Engine must never mutate scrollTop/scrollLeft");
});

test("T00_idempotent_single_boot", () => {
  const env = createFakeEnv();
  const a = env.boot();
  const countFirst = a.stats().listeners;
  const b = env.boot();
  assert.equal(a, b, "Second injection must return existing controller without double-binding");
  assert.equal(b.stats().listeners, countFirst, "Listeners must only bind once");
  assert.equal(countFirst, 14, "4 window + 10 document listeners after removing hover and scroll");
  a.dispose();
});

test("M01_removed_no_measurement_or_overlay", () => {
  const env = createFakeEnv();
  const sidebar = env.el("aside", { "data-app-sidebar": "" }, "", env.doc.body);
  const r1 = env.el("div", { "data-sidebar-row": "t1" }, "A", sidebar);
  const r2 = env.el("div", { "data-sidebar-row": "t2" }, "B", sidebar);
  r1._rect = { left: 8, top: 20, width: 200, height: 36 };
  r2._rect = { left: 8, top: 64, width: 200, height: 36 };
  const api = env.boot();

  let reads=0;
  for(const el of [sidebar,r1,r2]) el.getBoundingClientRect=()=>{reads++;return el._rect};
  for(const target of [r1,r2,r1,env.doc.body]) env.emitDoc("pointerover",{target,buttons:0});
  assert.equal(reads,0);
  assert.equal(sidebar.querySelector(".r143-hover-pill"),null);
  assert.equal(env.lastEventCount(api,"M01"),0);
  api.dispose();
});

test("M01_hover_disabled_while_dragging", () => {
  const env = createFakeEnv();
  const sidebar = env.el("aside", { "data-app-sidebar": "" }, "", env.doc.body);
  const r1 = env.el("div", { "data-sidebar-row": "t1" }, "A", sidebar);
  const api = env.boot();
  env.emitDoc("dragstart", { target: r1 });
  env.emitDoc("pointerover", { target: r1, buttons: 0 });
  assert.equal(env.lastEventCount(api, "M01"), 0);
  env.emitDoc("dragend", { target: r1 });
  env.emitDoc("pointerover", { target: r1, buttons: 0 });
  assert.equal(env.lastEventCount(api, "M01"), 0);
  api.dispose();
});

test("M02_sidebar_selected_indicator", () => {
  const env = createFakeEnv();
  const row = env.el("div", { "data-sidebar-row": "t1", "aria-current": "false" }, "Task", env.doc.body);
  const api = env.boot();
  row.setAttribute("aria-current", "page");
  assert.equal(env.lastEventCount(api, "M02"), 1);
  assert.ok(row.classList.contains("r143-row-selected"));
  api.dispose();
});

test("M03_folder_expand", () => {
  const env = createFakeEnv();
  const head = env.el("div", {}, "", env.doc.body);
  const btn = env.el("button", { "data-project-folder": "p1", "aria-expanded": "false", "aria-controls": "panel1" }, "", head);
  env.el("i", {}, "", btn);
  const panel = env.el("div", { id: "panel1" }, "Children", env.doc.body);
  const api = env.boot();
  btn.setAttribute("aria-expanded", "true");
  assert.ok(env.lastEventCount(api, "M03") >= 1);
  assert.ok(panel.classList.contains("r143-folder-open"));
  api.dispose();
});

test("M04_folder_collapse", () => {
  const env = createFakeEnv();
  const btn = env.el("button", { class: "t3ws-trigger", "aria-expanded": "true", "aria-controls": "shelf1" }, "", env.doc.body);
  env.el("i", {}, "", btn);
  const panel = env.el("div", { id: "shelf1" }, "Items", env.doc.body);
  const api = env.boot();
  btn.setAttribute("aria-expanded", "false");
  assert.ok(env.lastEventCount(api, "M04") >= 1);
  assert.ok(panel.classList.contains("r143-folder-closing"));
  api.dispose();
});

test("M05_sidebar_new_item_after_hydration", () => {
  const env = createFakeEnv();
  const list = env.el("ul", { class: "t3ws-items" }, "", env.doc.body);
  const api = env.boot();
  env.el("li", { "data-thread-item": "before" }, "Old", list);
  assert.equal(env.lastEventCount(api, "M05"), 0, "Should skip animation during initial hydration window");
  env.flushTimers();
  const li = env.el("li", { "data-thread-item": "new1" }, "New", list);
  assert.equal(env.lastEventCount(api, "M05"), 1);
  assert.ok(li.classList.contains("r143-item-enter"));
  api.dispose();
});

test("M06_handoff_via_event_and_signal_state_change", () => {
  const env = createFakeEnv();
  const row = env.el("li", { "data-sidebar-row": "t1" }, "", env.doc.body);
  const sig = env.el("span", { class: "t3ws-signal", "data-state": "running" }, "", row);
  const api = env.boot();
  sig.setAttribute("data-state", "done");
  assert.equal(env.lastEventCount(api, "M06"), 1);
  assert.ok(row.classList.contains("r143-handoff"));
  env.emitWin("r143:motion", { kind: "handoff", element: row });
  assert.equal(env.lastEventCount(api, "M06"), 2);
  api.dispose();
});

test("M07_settle_highlight_never_scrolls", () => {
  const env = createFakeEnv();
  const container = env.el("div", { "data-slot": "sidebar-content" }, "", env.doc.body);
  const row = env.el("li", { "data-sidebar-row": "t9" }, "Done item", container);
  const api = env.boot();
  env.emitWin("r143:motion", { kind: "settle", element: row });
  assert.equal(env.lastEventCount(api, "M07"), 1);
  assert.ok(row.classList.contains("r143-settle"));
  assert.equal(row.scrollIntoViewCalls, 0);
  assert.equal(container.scrollTopWrites, 0);
  assert.equal(row.scrollTopWrites, 0);
  api.dispose();
});

test("M08_undo_via_custom_event_and_toast", () => {
  const env = createFakeEnv();
  const row = env.el("li", { "data-sidebar-row": "t3" }, "Restored", env.doc.body);
  const toast = env.el("div", { "data-slot": "toast-popup" }, "", env.doc.body);
  const undoBtn = env.el("button", { "data-slot": "toast-action" }, "撤销", toast);
  const api = env.boot();
  env.emitWin("r143:motion", { kind: "undo", element: row });
  assert.equal(env.lastEventCount(api, "M08"), 1);
  assert.ok(row.classList.contains("r143-undo"));
  env.emitDoc("click", { target: undoBtn });
  assert.equal(env.lastEventCount(api, "M08"), 2);
  api.dispose();
});

test("M09_pin_and_unpin_transition", () => {
  const env = createFakeEnv();
  const item = env.el("li", { "data-thread-item": "t1", "data-sidebar-section": "active" }, "Row", env.doc.body);
  const api = env.boot();
  item.setAttribute("data-sidebar-section", "pinned");
  assert.equal(env.lastEventCount(api, "M09"), 1);
  assert.ok(item.classList.contains("r143-pinned"));
  item.setAttribute("data-sidebar-section", "active");
  assert.equal(env.lastEventCount(api, "M09"), 2);
  assert.ok(item.classList.contains("r143-unpinned"));
  api.dispose();
});

test("M10_unread_dot_appearance", () => {
  const env = createFakeEnv();
  const sig = env.el("span", { class: "t3ws-signal", "data-state": "done" }, "", env.doc.body);
  const api = env.boot();
  env.flushTimers();
  const dot = env.el("b", {}, "", sig);
  assert.equal(env.lastEventCount(api, "M10"), 1);
  assert.ok(dot.classList.contains("r143-unread-in"));
  api.dispose();
});

test("M11_quota_numeric_local_roll_fixed_width", () => {
  const env = createFakeEnv();
  const root = env.el("section", { class: "t3cq-root" }, "", env.doc.body);
  const pct = env.el("strong", { class: "t3cq-pct" }, "100%", root);
  const api = env.boot();
  pct.textContent = "82%";
  assert.equal(env.lastEventCount(api, "M11"), 1);
  assert.equal(pct.style.fontVariantNumeric, "tabular-nums");
  assert.equal(pct.style.minWidth, "4ch");
  assert.equal(pct.dataset.r143Dir, "down");
  pct.textContent = "95%";
  assert.equal(env.lastEventCount(api, "M11"), 2);
  assert.equal(pct.style.minWidth, "4ch", "Fixed width must stay reserved and not shrink");
  assert.equal(pct.dataset.r143Dir, "up");
  api.dispose();
});

test("M12_quota_progress_bar_scale_transition", () => {
  const env = createFakeEnv();
  const fill = env.el("span", { class: "t3cq-fill", style: "width:80%" }, "", env.doc.body);
  const api = env.boot();
  fill.style.width = "40%";
  assert.equal(env.lastEventCount(api, "M12"), 1);
  const anim = env.animations[env.animations.length - 1];
  assert.equal(anim.keyframes[0].transform, "scaleX(2.000)");
  assert.equal(anim.keyframes[1].transform, "scaleX(1)");
  api.dispose();
});

test("M13_low_quota_finite_warning_pulse", () => {
  const env = createFakeEnv();
  const cell = env.el("button", { class: "r9-cell", "data-low": "no" }, "15%", env.doc.body);
  const api = env.boot();
  cell.setAttribute("data-low", "yes");
  assert.equal(env.lastEventCount(api, "M13"), 1);
  const anim = env.animations[env.animations.length - 1];
  assert.equal(anim.opts.iterations, 1, "Low quota pulse must stay finite in standard mode");
  api.setPrefs({ level: "enhanced" });
  cell.setAttribute("data-low", "no");
  cell.setAttribute("data-low", "yes");
  assert.equal(env.animations[env.animations.length - 1].opts.iterations, 2);
  api.dispose();
});

test("M14_quota_real_account_switch", () => {
  const env = createFakeEnv();
  const r1 = env.el("div", { class: "t3cq-row", "data-active": "no" }, "A1", env.doc.body);
  const api = env.boot();
  r1.setAttribute("data-active", "yes");
  assert.equal(env.lastEventCount(api, "M14"), 0);
  env.emitWin("r143:motion", {kind:"transfer",element:r1});
  assert.equal(env.lastEventCount(api, "M14"), 1);
  assert.ok(r1.classList.contains("r143-account-active"));
  api.dispose();
});

test("M15_quota_refresh_spin_and_settle_stop", () => {
  const env = createFakeEnv();
  const btn = env.el("button", { class: "t3cq-refresh", "aria-busy": "false" }, "", env.doc.body);
  env.el("svg", {}, "", btn);
  const api = env.boot();
  btn.setAttribute("aria-busy", "true");
  assert.ok(btn.classList.contains("r143-spinning"));
  const spinAnim = env.animations[env.animations.length - 1];
  assert.equal(spinAnim.opts.iterations, Infinity);
  btn.setAttribute("aria-busy", "false");
  assert.ok(!btn.classList.contains("r143-spinning"));
  assert.equal(spinAnim.cancelled, true, "Infinite spin must cancel immediately when busy ends");
  api.dispose();
});

test("M16_quota_panel_expand_collapse", () => {
  const env = createFakeEnv();
  const root = env.el("section", { class: "t3cq-root", "data-open": "no" }, "", env.doc.body);
  env.el("span", { class: "t3cq-chevron" }, "", root);
  const panel = env.el("div", { class: "t3cq-panel" }, "", root);
  const api = env.boot();
  root.setAttribute("data-open", "yes");
  assert.ok(panel.classList.contains("r143-panel-open"));
  assert.ok(env.lastEventCount(api, "M16") >= 1);
  root.setAttribute("data-open", "no");
  assert.ok(panel.classList.contains("r143-panel-close"));
  api.dispose();
});

test("M17_quota_detail_and_chart_reveal", () => {
  const env = createFakeEnv();
  const api = env.boot();
  const detail = env.el("div", { class: "r13-detail" }, "", env.doc.body);
  const chart = env.el("div", { class: "r132-chart" }, "", detail);
  const svg = env.el("svg", {}, "", chart);
  env.el("path", {}, "", svg);
  assert.ok(detail.classList.contains("r143-detail-in"));
  assert.ok(env.lastEventCount(api, "M17") >= 1);
  api.dispose();
});

test("M18_quota_reset_and_health_change", () => {
  const env = createFakeEnv();
  const root = env.el("section", { class: "t3cq-root" }, "", env.doc.body);
  const rst = env.el("span", { class: "t3cq-rst" }, "2h 10m", root);
  const api = env.boot();
  rst.textContent = "1h 59m";
  assert.equal(env.lastEventCount(api, "M18"), 1);
  assert.ok(rst.classList.contains("r143-reset-swap"));
  api.dispose();
});

test("M19_task_center_open", () => {
  const env = createFakeEnv();
  const dlg = env.el("dialog", { class: "r14-board" }, "", env.doc.body);
  const api = env.boot();
  dlg.setAttribute("open", "");
  assert.equal(env.lastEventCount(api, "M19"), 1);
  assert.ok(dlg.classList.contains("r143-dialog-open"));
  api.dispose();
});

test("M20_task_center_tab_sliding_bar", () => {
  const env = createFakeEnv();
  const dlg = env.el("dialog", { class: "r14-board", open: "" }, "", env.doc.body);
  const nav = env.el("nav", {}, "", dlg);
  nav._rect = { left: 0, top: 0, width: 400, height: 32 };
  const t1 = env.el("button", { "data-tab": "all", "aria-pressed": "true" }, "全部 3", nav);
  const t2 = env.el("button", { "data-tab": "work", "aria-pressed": "false" }, "工作中 1", nav);
  t1._rect = { left: 0, top: 0, width: 64, height: 30 };
  t2._rect = { left: 72, top: 0, width: 80, height: 30 };
  env.el("div", { class: "r14-list" }, "", dlg);
  const api = env.boot();
  t1.setAttribute("aria-pressed", "false");
  t2.setAttribute("aria-pressed", "true");
  const bar = nav.querySelector(".r143-tab-bar");
  assert.ok(bar, "Shared sliding tab bar should be created");
  assert.equal(bar.style.transform, "translateX(72px)");
  assert.ok(env.lastEventCount(api, "M20") >= 1);
  api.dispose();
});

test("M21_task_and_shelf_count_roll", () => {
  const env = createFakeEnv();
  const shelf = env.el("li", { class: "t3ws-shelf" }, "", env.doc.body);
  const count = env.el("span", { class: "t3ws-count" }, "3", shelf);
  const api = env.boot();
  count.textContent = "4";
  assert.equal(env.lastEventCount(api, "M21"), 1);
  assert.equal(count.style.fontVariantNumeric, "tabular-nums");
  api.dispose();
});

test("M22_task_search_settle_skips_ime_composition", () => {
  const env = createFakeEnv();
  const dlg = env.el("dialog", { class: "r14-board", open: "" }, "", env.doc.body);
  const q = env.el("input", { class: "r14-query", type: "search" }, "", dlg);
  env.el("div", { class: "r14-list" }, "", dlg);
  const api = env.boot();
  env.emitDoc("input", { target: q, isComposing: true });
  env.flushTimers();
  assert.equal(env.lastEventCount(api, "M22"), 0, "Must ignore IME composing input");
  env.emitDoc("input", { target: q, isComposing: false });
  env.flushTimers();
  assert.equal(env.lastEventCount(api, "M22"), 1);
  api.dispose();
});

test("M23_task_detail_expansion", () => {
  const env = createFakeEnv();
  const dlg = env.el("dialog", { class: "r14-board", open: "" }, "", env.doc.body);
  const sec = env.el("section", {}, "", env.el("div", { class: "r14-list" }, "", dlg));
  const api = env.boot();
  const exp = env.el("div", { class: "r14-expansion" }, "Detail", sec);
  assert.equal(env.lastEventCount(api, "M23"), 1);
  assert.ok(exp.classList.contains("r143-expansion-in"));
  api.dispose();
});

test("M24_subtree_nodes_stagger_capped", () => {
  const env = createFakeEnv();
  const tree = env.el("section", { class: "r14-tree" }, "", env.doc.body);
  const ol = env.el("ol", {}, "", tree);
  const api = env.boot();
  const nodes = [];
  for (let i = 0; i < 8; i++) {
    nodes.push(env.el("li", { class: "r14-tree-node" }, "Child " + i, ol));
  }
  assert.equal(nodes[0].classList.contains("r143-tree-in"), true);
  assert.equal(env.lastEventCount(api, "M24"), 8);
  api.dispose();
});

test("M25_task_multi_select_mode", () => {
  const env = createFakeEnv();
  const dlg = env.el("dialog", { class: "r14-board", open: "" }, "", env.doc.body);
  const btn = env.el("button", { "data-op": "multi", "aria-pressed": "false" }, "多选", dlg);
  const batch = env.el("div", { class: "r14-batch" }, "", dlg);
  const choice = env.el("div", { class: "r14-choice" }, "", dlg);
  env.el("input", { type: "checkbox" }, "", choice);
  const api = env.boot();
  btn.setAttribute("aria-pressed", "true");
  assert.ok(batch.classList.contains("r143-batch-in"));
  assert.ok(env.lastEventCount(api, "M25") >= 1);
  api.dispose();
});

test("M26_task_batch_status_feedback", () => {
  const env = createFakeEnv();
  const dlg = env.el("dialog", { class: "r14-board", open: "" }, "", env.doc.body);
  const footer = env.el("footer", {}, "", dlg);
  const status = env.el("span", { role: "status" }, "就绪", footer);
  const api = env.boot();
  status.textContent = "已确认 3 条，跳过 0 条";
  assert.equal(env.lastEventCount(api, "M26"), 1);
  assert.ok(status.classList.contains("r143-batch-feedback"));
  api.dispose();
});

test("M27_button_press_and_release_skips_disabled_and_drag", () => {
  const env = createFakeEnv();
  const btn = env.el("button", { "data-slot": "button" }, "OK", env.doc.body);
  const dis = env.el("button", { "data-slot": "button", "aria-disabled": "true" }, "No", env.doc.body);
  const drag = env.el("button", { "data-slot": "button", draggable: "true" }, "Drag", env.doc.body);
  const api = env.boot();
  env.emitDoc("pointerdown", { target: dis, button: 0 });
  env.emitDoc("pointerdown", { target: drag, button: 0 });
  assert.equal(env.lastEventCount(api, "M27"), 0);
  env.emitDoc("pointerdown", { target: btn, button: 0 });
  env.emitDoc("pointerup", { target: btn, button: 0 });
  assert.equal(env.lastEventCount(api, "M27"), 2);
  api.dispose();
});

test("M28_switch_slide_toggle", () => {
  const env = createFakeEnv();
  const sw = env.el("button", { "data-slot": "switch", role: "switch", "aria-checked": "false" }, "", env.doc.body);
  env.el("span", { "data-slot": "switch-thumb" }, "", sw);
  const api = env.boot();
  sw.setAttribute("aria-checked", "true");
  assert.equal(env.lastEventCount(api, "M28"), 1);
  assert.ok(sw.classList.contains("r143-switch-flip"));
  api.dispose();
});

test("M29_menu_popup_open", () => {
  const env = createFakeEnv();
  const api = env.boot();
  const menu = env.el("div", { "data-slot": "menu-popup" }, "Menu", env.doc.body);
  assert.equal(env.lastEventCount(api, "M29"), 1);
  assert.ok(menu.classList.contains("r143-menu-open"));
  api.dispose();
});

test("M30_tooltip_bubble_open", () => {
  const env = createFakeEnv();
  const api = env.boot();
  const tip = env.el("div", { "data-slot": "tooltip-popup" }, "Hint", env.doc.body);
  assert.equal(env.lastEventCount(api, "M30"), 1);
  assert.ok(tip.classList.contains("r143-tooltip-open"));
  api.dispose();
});

test("M31_dialog_and_sheet_open", () => {
  const env = createFakeEnv();
  const api = env.boot();
  const dlg = env.el("div", { "data-slot": "alert-dialog-popup" }, "Confirm", env.doc.body);
  const sheet = env.el("div", { "data-slot": "sheet-popup" }, "Drawer", env.doc.body);
  assert.equal(env.lastEventCount(api, "M31"), 2);
  assert.ok(dlg.classList.contains("r143-modal-open"));
  assert.ok(sheet.classList.contains("r143-sheet-open"));
  api.dispose();
});

test("M32_subagent_running_breath_disabled_in_minimal", () => {
  const env = createFakeEnv();
  const node = env.el("li", { class: "r14-tree-node" }, "", env.doc.body);
  env.el("span", { "data-kind": "wait" }, "运行中 · 送达中", node);
  const api = env.boot();
  assert.ok(node.classList.contains("r143-breathing"));
  assert.equal(env.lastEventCount(api, "M32"), 1);
  api.setPrefs({ level: "minimal" });
  assert.ok(!node.classList.contains("r143-breathing"), "Minimal mode must disable ambient breathing");
  api.dispose();
});

test("M33_subagent_completion_cancels_breath", () => {
  const env = createFakeEnv();
  const node = env.el("li", { class: "r14-tree-node" }, "", env.doc.body);
  const badge = env.el("span", { "data-kind": "wait" }, "运行中", node);
  const api = env.boot();
  const breathAnim = env.animations[env.animations.length - 1];
  badge.setAttribute("data-kind", "ok");
  assert.equal(breathAnim.cancelled, true, "Completion must cancel running breath");
  assert.ok(!node.classList.contains("r143-breathing"));
  assert.ok(node.classList.contains("r143-subagent-done"));
  assert.equal(env.lastEventCount(api, "M33"), 1);
  api.dispose();
});

test("M34_error_shake_softens_in_minimal", () => {
  const env = createFakeEnv();
  const inp = env.el("input", { "aria-invalid": "false" }, "", env.doc.body);
  const api = env.boot();
  inp.setAttribute("aria-invalid", "true");
  const shake = env.animations[env.animations.length - 1];
  assert.ok(shake.keyframes.some((k) => k.transform && k.transform.includes("translateX(-3px)")));
  api.setPrefs({ level: "minimal" });
  inp.setAttribute("aria-invalid", "false");
  inp.setAttribute("aria-invalid", "true");
  const soft = env.animations[env.animations.length - 1];
  assert.ok(!soft.keyframes.some((k) => k.transform), "Minimal mode avoids shake transform");
  api.dispose();
});

test("M35_copy_success_feedback_only_on_confirmed_state", () => {
  const env = createFakeEnv();
  const btn = env.el("button", { "aria-label": "复制摘要", "data-copied": "false" }, "复制", env.doc.body);
  const api = env.boot();
  env.emitDoc("click", { target: btn });
  assert.equal(env.lastEventCount(api, "M35"), 0, "Must not fake copy success before confirmation");
  btn.setAttribute("data-copied", "true");
  assert.equal(env.lastEventCount(api, "M35"), 1);
  assert.ok(btn.classList.contains("r143-copy-ok"));
  api.dispose();
});

test("M36_settings_transition_and_live_prefs_update", () => {
  const env = createFakeEnv();
  const panel = env.el("section", { id: "r143-motion-settings", class: "r143-settings" }, "", env.doc.body);
  env.el("span", { class: "r143-status-badge" }, "标准 · 1×", panel);
  const api = env.boot();
  const next = api.setPrefs({ speed: 1.5, level: "enhanced" });
  assert.equal(next.speed, 1.5);
  assert.equal(next.level, "enhanced");
  assert.equal(env.doc.documentElement.getAttribute("data-r143-speed"), "1.5");
  assert.equal(env.doc.documentElement.getAttribute("data-r143-level"), "enhanced");
  assert.ok(env.lastEventCount(api, "M36") >= 1);
  api.resetPrefs();
  assert.equal(api.getPrefs().speed, 1);
  assert.equal(api.getPrefs().level, "standard");
  api.dispose();
});

test("GOV01_speed_scaling_changes_animation_duration", () => {
  const env = createFakeEnv();
  const row = env.el("li", { "data-sidebar-row": "t1" }, "Row", env.doc.body);
  const api = env.boot();
  api.setPrefs({ speed: 0.75 });
  env.emitWin("r143:motion", { kind: "handoff", element: row });
  const slowDur = env.animations[env.animations.length - 1].opts.duration;
  api.setPrefs({ speed: 1.5 });
  env.emitWin("r143:motion", { kind: "handoff", element: row });
  const fastDur = env.animations[env.animations.length - 1].opts.duration;
  assert.ok(fastDur < slowDur, `Expected 1.5x (${fastDur}ms) < 0.75x (${slowDur}ms)`);
  assert.equal(slowDur, 400);
  assert.equal(fastDur, 200);
  api.dispose();
});

test("GOV02_category_switches_gate_motions_independently", () => {
  const env = createFakeEnv();
  const row = env.el("li", { "data-sidebar-row": "t1" }, "Row", env.doc.body);
  const tip = env.el("div", { "data-slot": "tooltip-popup" }, "", env.doc.body);
  const api = env.boot();
  api.setPrefs({ categories: { sidebar: false, controls: true } });
  env.emitWin("r143:motion", { kind: "handoff", element: row });
  assert.equal(env.lastEventCount(api, "M06"), 0);
  assert.equal(env.doc.documentElement.getAttribute("data-r143-cat-sidebar"), "off");
  tip.setAttribute("data-open", "true");
  assert.equal(env.lastEventCount(api, "M30"), 1);
  api.dispose();
});

test("GOV03_prefers_reduced_motion_and_override", () => {
  const env = createFakeEnv({ reducedMotion: true });
  const row = env.el("li", { "data-sidebar-row": "t1" }, "Row", env.doc.body);
  const api = env.boot();
  assert.equal(api.effectiveLevel(), "off");
  env.emitWin("r143:motion", { kind: "settle", element: row });
  assert.equal(env.lastEventCount(api, "M07"), 0);
  api.setPrefs({ respectReducedMotion: false });
  assert.equal(api.effectiveLevel(), "standard");
  env.emitWin("r143:motion", { kind: "settle", element: row });
  assert.equal(env.lastEventCount(api, "M07"), 1);
  env.setReducedMotion(false);
  api.setPrefs({ respectReducedMotion: true });
  assert.equal(api.effectiveLevel(), "standard");
  api.dispose();
});

test("GOV04_pause_when_hidden_cancels_active_animations", () => {
  const env = createFakeEnv();
  const node = env.el("li", { class: "r14-tree-node" }, "", env.doc.body);
  env.el("span", { "data-kind": "wait" }, "运行中", node);
  const api = env.boot();
  const anim = env.animations[env.animations.length - 1];
  assert.equal(anim.cancelled, false);
  env.setHidden(true);
  assert.equal(api.effectiveLevel(), "off");
  assert.equal(anim.cancelled, true, "Hiding window must cancel active animations");
  env.setHidden(false);
  assert.equal(api.effectiveLevel(), "standard");
  assert.ok(node.classList.contains("r143-breathing"), "Resuming visible window restarts running breath");
  api.dispose();
});

test("GOV05_streaming_chat_text_never_observed", () => {
  const env = createFakeEnv();
  const msg = env.el("div", { role: "assistant", "data-streaming": "true" }, "", env.doc.body);
  const api = env.boot();
  const mainObs = env.observers.find((o) => o.target === env.doc.body);
  assert.ok(mainObs, "Main observer should attach to document.body");
  assert.equal(mainObs.opts.characterData, false, "Main observer must NEVER observe characterData");
  env.el("span", { role: "alert" }, "token", msg);
  assert.equal(env.lastEventCount(api, "M34"), 0, "Nodes inside streaming message must be ignored");
  api.dispose();
});

test("GOV06_dispose_releases_all_resources_and_attributes", () => {
  const env = createFakeEnv();
  const sidebar = env.el("aside", { "data-app-sidebar": "" }, "", env.doc.body);
  const row = env.el("div", { "data-sidebar-row": "t1" }, "A", sidebar);
  const root = env.el("section", { class: "t3cq-root" }, "", env.doc.body);
  env.el("strong", { class: "t3cq-pct" }, "50%", root);
  const api = env.boot();
  env.emitDoc("pointerover", { target: row, buttons: 0 });
  assert.equal(sidebar.querySelector(".r143-hover-pill"),null);
  api.dispose();
  const st = api.stats();
  assert.equal(st.disposed, true);
  assert.equal(st.activeAnims, 0);
  assert.equal(st.scopedObservers, 0);
  assert.equal(st.hasMainObserver, false);
  assert.equal(st.listeners, 0);
  assert.equal(st.timers, 0);
  assert.equal(sidebar.querySelector(".r143-hover-pill"), null);
  assert.equal(env.doc.documentElement.getAttribute("data-r143-enabled"), null);
  assert.equal(env.win.__t3R143Motion, undefined);
});

test("M14_independent_toggle_and_confirmed_marker", () => {
  const env = createFakeEnv();
  const r = env.el("div", {class:"t3cq-row"}, "", env.doc.body);
  env.el("span",{class:"r143-current-mark"},"",r);
  const api=env.boot();
  api.setPrefs({categories:{handoff:false}});
  env.emitWin("r143:motion",{kind:"transfer",element:r});
  assert.equal(env.lastEventCount(api,"M14"),0);
  api.setPrefs({categories:{handoff:true}});
  env.emitWin("r143:motion",{kind:"transfer",element:r});
  assert.equal(env.lastEventCount(api,"M14"),1);
  assert.equal(env.animations.at(-1).opts.duration,480);
  api.dispose();
});
test("M27_window_blur_clears_held_press", () => {
  const env=createFakeEnv();
  const btn=env.el("button",{"data-slot":"button"},"OK",env.doc.body);
  const api=env.boot();
  env.emitDoc("pointerdown",{target:btn,button:0});
  env.emitWin("blur",{});
  env.emitDoc("pointerup",{target:btn,button:0});
  assert.equal(env.lastEventCount(api,"M27"),2);
  api.dispose();
});
let passed = 0;
let failed = 0;
for (const t of tests) {
  try {
    t.fn();
    passed++;
  } catch (err) {
    failed++;
    console.error(`FAIL ${t.name}:`, err && err.stack ? err.stack : err);
  }
}
console.log(`R14.3 motion143.cjs: ${passed} passed, ${failed} failed (total ${tests.length})`);
if (failed > 0) process.exit(1);
