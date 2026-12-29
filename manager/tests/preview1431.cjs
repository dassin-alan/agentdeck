'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const targetArg = process.argv[2];
if (!targetArg) {
  console.error('Usage: node preview1431.cjs PATH_TO_PREVIEW_JS');
  process.exit(2);
}

const targetPath = path.resolve(targetArg);
const rawSource = fs.readFileSync(targetPath, 'utf8');

// Extract named function declarations safely from standalone preview.js or full bundles.
const REQUIRED_FUNCTIONS = ['r13Jump', 'r13Final', 'R13Preview', 'useR13Preview'];

function skipRegex(src, start) {
  let i = start + 1;
  let inClass = false;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '\\') {
      i += 2;
      continue;
    }
    if (ch === '[') inClass = true;
    else if (ch === ']') inClass = false;
    else if (ch === '/' && !inClass) {
      i += 1;
      while (i < src.length && /[a-z]/i.test(src[i])) i += 1;
      return i;
    } else if (ch === '\n' || ch === '\r') {
      return start + 1;
    }
    i += 1;
  }
  return src.length;
}

function canPrecedeRegex(src, idx) {
  let j = idx - 1;
  while (j >= 0 && /\s/.test(src[j])) j -= 1;
  if (j < 0) return true;
  const ch = src[j];
  if ('(=,[!&|?:;{}~+-*%^<>'.includes(ch)) return true;
  if (/[A-Za-z_$]/.test(ch)) {
    let end = j + 1;
    while (j >= 0 && /[A-Za-z0-9_$]/.test(src[j])) j -= 1;
    const word = src.slice(j + 1, end);
    return ['return', 'case', 'throw', 'typeof', 'void', 'delete', 'new', 'in', 'instanceof', 'else', 'do', 'yield', 'await'].includes(word);
  }
  return false;
}

function extractFunction(src, name) {
  const fnRe = new RegExp(`\\bfunction\\s+${name}\\s*\\(`);
  const templateStack = [];
  let i = 0;

  while (i < src.length) {
    const ch = src[i];
    const next = src[i + 1];

    if (templateStack.length && templateStack[templateStack.length - 1] === 'tpl') {
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === '`') {
        templateStack.pop();
        i += 1;
        continue;
      }
      if (ch === '$' && next === '{') {
        templateStack.push('expr:0');
        i += 2;
        continue;
      }
      i += 1;
      continue;
    }

    if (ch === '/' && next === '/') {
      const end = src.indexOf('\n', i + 2);
      i = end === -1 ? src.length : end + 1;
      continue;
    }
    if (ch === '/' && next === '*') {
      const end = src.indexOf('*/', i + 2);
      i = end === -1 ? src.length : end + 2;
      continue;
    }
    if (ch === "'" || ch === '"') {
      const quote = ch;
      i += 1;
      while (i < src.length) {
        if (src[i] === '\\') i += 2;
        else if (src[i] === quote) {
          i += 1;
          break;
        } else i += 1;
      }
      continue;
    }
    if (ch === '`') {
      templateStack.push('tpl');
      i += 1;
      continue;
    }
    if (ch === '/' && canPrecedeRegex(src, i)) {
      i = skipRegex(src, i);
      continue;
    }
    if (templateStack.length && templateStack[templateStack.length - 1].startsWith('expr:')) {
      const depth = Number(templateStack[templateStack.length - 1].slice(5));
      if (ch === '{') {
        templateStack[templateStack.length - 1] = 'expr:' + (depth + 1);
        i += 1;
        continue;
      }
      if (ch === '}') {
        if (depth === 0) templateStack.pop();
        else templateStack[templateStack.length - 1] = 'expr:' + (depth - 1);
        i += 1;
        continue;
      }
    }

    if (ch === 'f' && src.startsWith('function', i) && (i === 0 || !/[A-Za-z0-9_$]/.test(src[i - 1]))) {
      const slice = src.slice(i, i + name.length + 24);
      const m = fnRe.exec(slice);
      if (m && m.index === 0) {
        const start = i;
        let j = i + m[0].length - 1; // at '('
        let paren = 0;
        let brace = 0;
        let seenBody = false;
        const innerTpl = [];
        while (j < src.length) {
          const c = src[j];
          const n = src[j + 1];
          if (innerTpl.length && innerTpl[innerTpl.length - 1] === 'tpl') {
            if (c === '\\') {
              j += 2;
              continue;
            }
            if (c === '`') {
              innerTpl.pop();
              j += 1;
              continue;
            }
            if (c === '$' && n === '{') {
              innerTpl.push('expr:0');
              j += 2;
              continue;
            }
            j += 1;
            continue;
          }
          if (c === '/' && n === '/') {
            const end = src.indexOf('\n', j + 2);
            j = end === -1 ? src.length : end + 1;
            continue;
          }
          if (c === '/' && n === '*') {
            const end = src.indexOf('*/', j + 2);
            j = end === -1 ? src.length : end + 2;
            continue;
          }
          if (c === "'" || c === '"') {
            const q = c;
            j += 1;
            while (j < src.length) {
              if (src[j] === '\\') j += 2;
              else if (src[j] === q) {
                j += 1;
                break;
              } else j += 1;
            }
            continue;
          }
          if (c === '`') {
            innerTpl.push('tpl');
            j += 1;
            continue;
          }
          if (c === '/' && canPrecedeRegex(src, j)) {
            j = skipRegex(src, j);
            continue;
          }
          if (innerTpl.length && innerTpl[innerTpl.length - 1].startsWith('expr:')) {
            const d = Number(innerTpl[innerTpl.length - 1].slice(5));
            if (c === '{') {
              innerTpl[innerTpl.length - 1] = 'expr:' + (d + 1);
              j += 1;
              continue;
            }
            if (c === '}') {
              if (d === 0) innerTpl.pop();
              else innerTpl[innerTpl.length - 1] = 'expr:' + (d - 1);
              j += 1;
              continue;
            }
          }
          if (!seenBody) {
            if (c === '(') paren += 1;
            else if (c === ')') paren -= 1;
            else if (c === '{' && paren === 0) {
              seenBody = true;
              brace = 1;
            }
          } else {
            if (c === '{') brace += 1;
            else if (c === '}') {
              brace -= 1;
              if (brace === 0) return src.slice(start, j + 1);
            }
          }
          j += 1;
        }
        throw new Error(`Unclosed function body for ${name}`);
      }
    }

    i += 1;
  }
  throw new Error(`Missing function ${name} in ${targetPath}`);
}

const extractedCode = REQUIRED_FUNCTIONS.map((n) => extractFunction(rawSource, n)).join('\n');

// Minimal deterministic synthetic DOM, Event, localStorage, fake-timer, and React-like hook runtime (in-memory only).
function createEnv() {
  let now = 1000000;
  let nextTimerId = 1;
  const timers = new Map();

  function fakeSetTimeout(fn, ms = 0, ...args) {
    const id = nextTimerId++;
    const delay = Math.max(0, Number(ms) || 0);
    timers.set(id, { id, fn, args, due: now + delay });
    return id;
  }

  function fakeClearTimeout(id) {
    timers.delete(id);
  }

  function advanceBy(ms) {
    const target = now + ms;
    while (true) {
      let earliest = null;
      for (const entry of timers.values()) {
        if (entry.due <= target && (!earliest || entry.due < earliest.due || (entry.due === earliest.due && entry.id < earliest.id))) {
          earliest = entry;
        }
      }
      if (!earliest) break;
      now = earliest.due;
      timers.delete(earliest.id);
      earliest.fn(...earliest.args);
    }
    now = target;
  }

  function makeEventTarget(kind) {
    const listeners = new Map(); // type -> Array<{ fn, capture }>
    let totalAdded = 0;

    function addEventListener(type, fn, opts) {
      const capture = typeof opts === 'boolean' ? opts : Boolean(opts && opts.capture);
      if (!listeners.has(type)) listeners.set(type, []);
      const list = listeners.get(type);
      if (!list.some((x) => x.fn === fn && x.capture === capture)) {
        list.push({ fn, capture });
        totalAdded += 1;
      }
    }

    function removeEventListener(type, fn, opts) {
      const capture = typeof opts === 'boolean' ? opts : Boolean(opts && opts.capture);
      const list = listeners.get(type);
      if (!list) return;
      const idx = list.findIndex((x) => x.fn === fn && x.capture === capture);
      if (idx >= 0) list.splice(idx, 1);
      if (list.length === 0) listeners.delete(type);
    }

    function listenerCount(type) {
      if (type) return (listeners.get(type) || []).length;
      let sum = 0;
      for (const arr of listeners.values()) sum += arr.length;
      return sum;
    }

    function snapshot(type, capture) {
      return (listeners.get(type) || []).filter((x) => x.capture === capture).map((x) => x.fn);
    }

    return {
      _kind: kind,
      addEventListener,
      removeEventListener,
      _listenerCount: listenerCount,
      _totalAdded: () => totalAdded,
      _snapshot: snapshot,
      _listeners: listeners,
    };
  }

  class FakeEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.bubbles = Boolean(init.bubbles);
      this.cancelable = Boolean(init.cancelable);
      this.key = init.key;
      this.altKey = Boolean(init.altKey);
      this.buttons = init.buttons ?? 0;
      this.relatedTarget = init.relatedTarget ?? null;
      this.defaultPrevented = false;
      this.propagationStopped = false;
      this.target = null;
      this.currentTarget = null;
    }
    preventDefault() {
      this.defaultPrevented = true;
    }
    stopPropagation() {
      this.propagationStopped = true;
    }
  }

  class FakeCustomEvent extends FakeEvent {
    constructor(type, init = {}) {
      super(type, init);
      this.detail = init.detail;
    }
  }

  let doc;
  let win;

  class FakeElement {
    constructor(tagName, attrs = {}) {
      this.tagName = String(tagName || 'div').toUpperCase();
      this.nodeType = 1;
      this.attrs = new Map();
      this.dataset = {};
      this.children = [];
      this.parentNode = null;
      this.style = {};
      this.offsetHeight = 140;
      this.focusCalls = 0;
      this.lastFocusOpts = null;
      this._et = makeEventTarget(this.tagName);
      this.rect = { left: 10, top: 80, right: 210, bottom: 112, width: 200, height: 32 };
      this.textContent = '';
      for (const [k, v] of Object.entries(attrs)) this.setAttribute(k, v);
    }

    get parentElement() {
      return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null;
    }

    get isConnected() {
      let cur = this;
      while (cur) {
        if (cur === doc.body) return true;
        cur = cur.parentNode;
      }
      return false;
    }

    setAttribute(name, value) {
      const str = String(value);
      this.attrs.set(name, str);
      if (name === 'class' || name === 'className') this.className = str;
      if (name.startsWith('data-')) {
        const camel = name
          .slice(5)
          .replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
        this.dataset[camel] = str;
      }
    }

    getAttribute(name) {
      return this.attrs.has(name) ? this.attrs.get(name) : null;
    }

    hasAttribute(name) {
      return this.attrs.has(name);
    }

    removeAttribute(name) {
      this.attrs.delete(name);
      if (name === 'class' || name === 'className') this.className = '';
      if (name.startsWith('data-')) {
        const camel = name
          .slice(5)
          .replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
        delete this.dataset[camel];
      }
    }

    appendChild(child) {
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      this.children.push(child);
      return child;
    }

    removeChild(child) {
      const idx = this.children.indexOf(child);
      if (idx >= 0) {
        this.children.splice(idx, 1);
        child.parentNode = null;
      }
      return child;
    }

    remove() {
      if (this.parentNode) this.parentNode.removeChild(this);
    }

    contains(node) {
      let cur = node;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentNode;
      }
      return false;
    }

    matches(selector) {
      const s = selector.trim();
      if (s.startsWith('.')) {
        const cls = s.slice(1);
        return (this.className || '').split(/\s+/).includes(cls);
      }
      const attrMatch = /^\[([a-z0-9_-]+)(?:="([^"]*)")?\]$/i.exec(s);
      if (attrMatch) {
        const [, name, val] = attrMatch;
        if (!this.attrs.has(name)) return false;
        return val === undefined ? true : this.attrs.get(name) === val;
      }
      return this.tagName === s.toUpperCase();
    }

    closest(selector) {
      let cur = this;
      while (cur && cur.nodeType === 1) {
        if (cur.matches(selector)) return cur;
        cur = cur.parentNode;
      }
      return null;
    }

    querySelector(selector) {
      for (const child of this.children) {
        if (child.nodeType === 1) {
          if (child.matches(selector)) return child;
          const found = child.querySelector(selector);
          if (found) return found;
        }
      }
      return null;
    }

    getBoundingClientRect() {
      return this.rect;
    }

    focus(opts) {
      this.focusCalls += 1;
      this.lastFocusOpts = opts ?? null;
      doc.activeElement = this;
    }

    addEventListener(type, fn, opts) {
      this._et.addEventListener(type, fn, opts);
    }
    removeEventListener(type, fn, opts) {
      this._et.removeEventListener(type, fn, opts);
    }

    dispatchEvent(event) {
      return dispatchThrough(this, event);
    }
  }

  function buildPath(target) {
    const chain = [];
    if (target === win) return [win];
    if (target === doc) return [doc, win];
    let cur = target;
    while (cur) {
      chain.push(cur);
      cur = cur.parentNode;
    }
    if (target && target.isConnected) {
      chain.push(doc);
      chain.push(win);
    }
    return chain;
  }

  function invokeListeners(node, event, capture) {
    const et = node._et || node;
    const fns = et._snapshot ? et._snapshot(event.type, capture) : [];
    for (const fn of fns) {
      event.currentTarget = node;
      fn.call(node, event);
      if (event.propagationStopped) return true;
    }
    return false;
  }

  function dispatchThrough(target, event) {
    event.target = target;
    const pathNodes = buildPath(target); // [target, ..., doc, win]
    // Capture phase: win -> doc -> ... -> target
    for (let i = pathNodes.length - 1; i >= 0; i -= 1) {
      if (invokeListeners(pathNodes[i], event, true)) return !event.defaultPrevented;
    }
    // Bubble phase: target -> ... -> win (when bubbles or target itself)
    for (let i = 0; i < pathNodes.length; i += 1) {
      if (i > 0 && !event.bubbles) break;
      if (invokeListeners(pathNodes[i], event, false)) return !event.defaultPrevented;
    }
    return !event.defaultPrevented;
  }

  const body = new FakeElement('body');
  doc = {
    nodeType: 9,
    body,
    hidden: false,
    activeElement: body,
    _et: makeEventTarget('document'),
    addEventListener(type, fn, opts) {
      this._et.addEventListener(type, fn, opts);
    },
    removeEventListener(type, fn, opts) {
      this._et.removeEventListener(type, fn, opts);
    },
    _listenerCount(type) {
      return this._et._listenerCount(type);
    },
    dispatchEvent(event) {
      return dispatchThrough(this, event);
    },
    createElement(tag) {
      return new FakeElement(tag);
    },
  };
  body.parentNode = doc;

  const alerts = [];
  const clipboardWrites = [];
  const winEt = makeEventTarget('window');
  win = {
    innerWidth: 1200,
    innerHeight: 800,
    __r13Jump: undefined,
    _et: winEt,
    addEventListener: winEt.addEventListener,
    removeEventListener: winEt.removeEventListener,
    _listenerCount: winEt._listenerCount,
    dispatchEvent(event) {
      return dispatchThrough(this, event);
    },
    alert(msg) {
      alerts.push(msg);
    },
  };

  const storageData = new Map();
  let storageWrites = 0;
  let throwOnGetItem = false;
  const localStorageMock = {
    getItem(key) {
      if (throwOnGetItem) throw new Error('SecurityError');
      return storageData.has(key) ? storageData.get(key) : null;
    },
    setItem(key, val) {
      storageWrites += 1;
      storageData.set(String(key), String(val));
    },
    removeItem(key) {
      storageWrites += 1;
      storageData.delete(String(key));
    },
    clear() {
      storageWrites += 1;
      storageData.clear();
    },
  };

  const navigatorMock = {
    clipboard: {
      async writeText(text) {
        clipboardWrites.push(text);
      },
    },
  };

  // Minimal React-like hook runner for useState, useRef, useMemo, useLayoutEffect, useEffect, createElement, createPortal.
  function createHookHost() {
    const states = [];
    const refs = [];
    const memos = [];
    const layoutEffects = [];
    const effects = [];
    let stateIdx = 0;
    let refIdx = 0;
    let memoIdx = 0;
    let layoutIdx = 0;
    let effectIdx = 0;
    let pendingRender = false;
    let mounted = true;
    let currentRenderFn = null;
    let lastResult = null;
    let postRenderStateUpdates = 0;

    function depsChanged(prev, next) {
      if (!prev || !next) return true;
      if (prev.length !== next.length) return true;
      for (let i = 0; i < prev.length; i += 1) {
        if (!Object.is(prev[i], next[i])) return true;
      }
      return false;
    }

    function runEffects(list) {
      const toRun = [];
      for (let i = 0; i < list.length; i += 1) {
        const e = list[i];
        if (e.dirty) {
          e.dirty = false;
          if (typeof e.cleanup === 'function') {
            const fn = e.cleanup;
            e.cleanup = undefined;
            fn();
          }
          toRun.push(e);
        }
      }
      for (const e of toRun) {
        const ret = e.fn();
        e.cleanup = typeof ret === 'function' ? ret : undefined;
      }
    }

    const Z = {
      createElement(type, props, ...children) {
        return { type, props: props || {}, children };
      },
      useState(init) {
        const idx = stateIdx++;
        if (idx >= states.length) {
          states.push(typeof init === 'function' ? init() : init);
        }
        const setState = (val) => {
          if (!mounted) {
            postRenderStateUpdates += 1;
            return;
          }
          const next = typeof val === 'function' ? val(states[idx]) : val;
          if (!Object.is(states[idx], next)) {
            states[idx] = next;
            pendingRender = true;
            flush();
          }
        };
        return [states[idx], setState];
      },
      useRef(init) {
        const idx = refIdx++;
        if (idx >= refs.length) refs.push({ current: init });
        return refs[idx];
      },
      useMemo(fn, deps) {
        const idx = memoIdx++;
        if (idx >= memos.length || depsChanged(memos[idx].deps, deps)) {
          memos[idx] = { value: fn(), deps };
        }
        return memos[idx].value;
      },
      useLayoutEffect(fn, deps) {
        const idx = layoutIdx++;
        if (idx >= layoutEffects.length) {
          layoutEffects.push({ fn, deps, cleanup: undefined, dirty: true });
        } else {
          const prev = layoutEffects[idx];
          if (depsChanged(prev.deps, deps)) {
            prev.fn = fn;
            prev.deps = deps;
            prev.dirty = true;
          }
        }
      },
      useEffect(fn, deps) {
        const idx = effectIdx++;
        if (idx >= effects.length) {
          effects.push({ fn, deps, cleanup: undefined, dirty: true });
        } else {
          const prev = effects[idx];
          if (depsChanged(prev.deps, deps)) {
            prev.fn = fn;
            prev.deps = deps;
            prev.dirty = true;
          }
        }
      },
    };

    const T6 = {
      createPortal(node, container) {
        return { __portal: true, node, container };
      },
    };

    let rendering = false;
    function flush() {
      if (rendering || !mounted || !currentRenderFn) return;
      let guard = 0;
      do {
        if (++guard > 20) throw new Error('Too many synchronous re-renders');
        pendingRender = false;
        rendering = true;
        try {
          stateIdx = 0;
          refIdx = 0;
          memoIdx = 0;
          layoutIdx = 0;
          effectIdx = 0;
          lastResult = currentRenderFn();
        } finally {
          rendering = false;
        }
        runEffects(layoutEffects);
        runEffects(effects);
      } while (pendingRender && mounted);
    }

    function render(fn) {
      currentRenderFn = fn;
      pendingRender = true;
      flush();
      return lastResult;
    }

    function unmount() {
      mounted = false;
      for (let i = layoutEffects.length - 1; i >= 0; i -= 1) {
        if (typeof layoutEffects[i].cleanup === 'function') {
          layoutEffects[i].cleanup();
          layoutEffects[i].cleanup = undefined;
        }
      }
      for (let i = effects.length - 1; i >= 0; i -= 1) {
        if (typeof effects[i].cleanup === 'function') {
          effects[i].cleanup();
          effects[i].cleanup = undefined;
        }
      }
    }

    return {
      Z,
      T6,
      render,
      unmount,
      get result() {
        return lastResult;
      },
      get postRenderStateUpdates() {
        return postRenderStateUpdates;
      },
    };
  }

  function loadApi(host, detailRef) {
    const r12Flags = { stats: true };
    const ma = (env, id) => ({ environmentId: env, threadId: id });
    const useR14Detail = (ref) => detailRef.current.get(ref.environmentId + ':' + ref.threadId) ?? null;

    const factory = new Function(
      'Z',
      'T6',
      'ma',
      'useR14Detail',
      'r12Flags',
      'window',
      'document',
      'localStorage',
      'navigator',
      'innerHeight',
      'setTimeout',
      'clearTimeout',
      'Event',
      'CustomEvent',
      `${extractedCode}\nreturn { r13Jump, r13Final, R13Preview, useR13Preview };`
    );
    return factory(
      host.Z,
      host.T6,
      ma,
      useR14Detail,
      r12Flags,
      win,
      doc,
      localStorageMock,
      navigatorMock,
      win.innerHeight,
      fakeSetTimeout,
      fakeClearTimeout,
      FakeEvent,
      FakeCustomEvent
    );
  }

  function makeFixture(options = {}) {
    const host = createHookHost();
    const detailRef = { current: new Map() };
    const api = loadApi(host, detailRef);

    const ul = new FakeElement('ul', { class: 't3ws-items' });
    const dateLi = new FakeElement('li', { class: 'r12-date' });
    dateLi.textContent = '今天';
    const outsideEl = new FakeElement('div', { class: 'outside' });
    ul.appendChild(dateLi);
    doc.body.appendChild(ul);
    doc.body.appendChild(outsideEl);

    function createRow(key, title, opts = {}) {
      const li = new FakeElement('li', { 'data-sidebar-row': 'thread:' + key });
      const keySpan = new FakeElement('span', { 'data-r13-key': key });
      keySpan.textContent = title;
      const subSpan = new FakeElement('span', { class: 'sub' });
      subSpan.textContent = 'meta';
      li.appendChild(keySpan);
      li.appendChild(subSpan);
      ul.appendChild(li);

      const t = {
        environmentId: 'local',
        id: key,
        title,
        worktreePath: '/synthetic/' + key,
        runningSubagentCount: 1,
        source: { latestRunId: 'run-' + key },
        latestRun: {
          runId: 'run-' + key,
          modelSelection: { options: { reasoningEffort: 'high' } },
        },
        ...(opts.t || {}),
      };
      const item = {
        key,
        version: opts.version ?? key + ':v1',
        t,
        projectName: opts.projectName ?? 'Demo',
        account: opts.account ?? 'acc1',
        model: opts.model ?? 'model-x',
        duration: opts.duration ?? 12300,
      };
      detailRef.current.set('local:' + key, {
        runs: [{ id: 'run-' + key }],
        subagents: [{ id: 'sub1' }],
        turnItems: [{ runId: 'run-' + key, type: 'command_execution' }],
        messages: [
          {
            role: 'assistant',
            runId: 'run-' + key,
            text: 'final-output-' + key,
            attachments: opts.attachments ?? [],
          },
        ],
      });
      return { li, keySpan, subSpan, item };
    }

    const rowA = createRow('a', 'Task A', options.rowA);
    const rowB = createRow('b', 'Task B', options.rowB);
    const extraRow = new FakeElement('li', { 'data-sidebar-row': 'shelf:done' });
    ul.appendChild(extraRow); // row without [data-r13-key]

    let model = {
      ui: { multi: false },
      byKey: new Map([
        ['a', rowA.item],
        ['b', rowB.item],
      ]),
      visible: [rowA.item.t, rowB.item.t],
      sections: [{ id: 'done', open: true }],
    };

    const navigated = [];
    const notices = [];

    function render(nextModel) {
      if (nextModel) model = nextModel;
      return host.render(() => api.useR13Preview(model, (t) => navigated.push(t), (msg) => notices.push(msg)));
    }

    function hoverTarget(target, opts = {}) {
      const ev = new FakeEvent('mouseover', {
        bubbles: true,
        relatedTarget: opts.relatedTarget ?? null,
        buttons: opts.buttons ?? 0,
      });
      dispatchThrough(target, ev);
      // Mirror React's onMouseOver on <ul className="t3ws-items">
      if (ul.contains(target) && !opts.skipDirect) {
        host.result.hover(ev);
      }
      return ev;
    }

    function fireWindow(type, init = {}) {
      const ev = new FakeEvent(type, init);
      win.dispatchEvent(ev);
      return ev;
    }

    function fireEl(el, type, init = {}) {
      const ev = new FakeEvent(type, init);
      el.dispatchEvent(ev);
      return ev;
    }

    function leaveList() {
      host.result.leave();
    }

    function peekKey() {
      return host.result.element ? host.result.element.props.item.key : null;
    }

    function peekProps() {
      return host.result.element ? host.result.element.props : null;
    }

    function isOpen() {
      return host.result.element !== null;
    }

    function triggerAltEnter(key, anchorEl) {
      if (anchorEl) doc.activeElement = anchorEl;
      win.dispatchEvent(new FakeCustomEvent('r13:peek', { detail: key }));
    }

    render();

    return {
      api,
      host,
      ul,
      dateLi,
      outsideEl,
      extraRow,
      rowA,
      rowB,
      get model() {
        return model;
      },
      render,
      hoverTarget,
      fireWindow,
      fireEl,
      leaveList,
      peekKey,
      peekProps,
      isOpen,
      triggerAltEnter,
      navigated,
      notices,
      detailRef,
      unmount: () => host.unmount(),
    };
  }

  return {
    win,
    doc,
    body,
    localStorageMock,
    storageData,
    alerts,
    clipboardWrites,
    advanceBy,
    FakeEvent,
    FakeCustomEvent,
    FakeElement,
    makeFixture,
    setPref(val) {
      if (val === undefined || val === null) storageData.delete('t3.r1431.preview');
      else storageData.set('t3.r1431.preview', String(val));
    },
    setThrowOnGetItem(v) {
      throwOnGetItem = v;
    },
    get storageWrites() {
      return storageWrites;
    },
    get activeTimerCount() {
      return timers.size;
    },
  };
}

function collectNodes(vnode, predicate, out = []) {
  if (!vnode || typeof vnode !== 'object') return out;
  if (vnode.__portal) return collectNodes(vnode.node, predicate, out);
  if (predicate(vnode)) out.push(vnode);
  if (Array.isArray(vnode.children)) {
    for (const c of vnode.children) collectNodes(c, predicate, out);
  }
  return out;
}

const tests = [];
const t = (name, fn) => tests.push({ name, fn });

// --- Preference & delay tests ---
t('default delay is 400ms when localStorage key is absent and never writes storage', () => {
  const env = createEnv();
  const fx = env.makeFixture();
  fx.hoverTarget(fx.rowA.keySpan);
  env.advanceBy(399);
  assert.equal(fx.isOpen(), false, 'must not open at 399ms');
  env.advanceBy(1);
  assert.equal(fx.peekKey(), 'a', 'must open at 400ms');
  assert.equal(env.storageWrites, 0, 'must never write localStorage');
  fx.unmount();
});

t('invalid localStorage values and throwing getItem fall back to 400ms', () => {
  for (const bad of ['', '0', '200', 'fast', '400 ']) {
    const env = createEnv();
    env.setPref(bad);
    const fx = env.makeFixture();
    fx.hoverTarget(fx.rowA.keySpan);
    env.advanceBy(399);
    assert.equal(fx.isOpen(), false, `bad="${bad}" must not open at 399ms`);
    env.advanceBy(1);
    assert.equal(fx.peekKey(), 'a', `bad="${bad}" must fall back to 400ms`);
    assert.equal(env.storageWrites, 0);
    fx.unmount();
  }
  const env = createEnv();
  env.setThrowOnGetItem(true);
  const fx = env.makeFixture();
  fx.hoverTarget(fx.rowA.keySpan);
  env.advanceBy(399);
  assert.equal(fx.isOpen(), false);
  env.advanceBy(1);
  assert.equal(fx.peekKey(), 'a');
  assert.equal(env.storageWrites, 0);
  fx.unmount();
});

t('delay 700ms opens at 700ms', () => {
  const env = createEnv();
  env.setPref('700');
  const fx = env.makeFixture();
  fx.hoverTarget(fx.rowA.keySpan);
  env.advanceBy(699);
  assert.equal(fx.isOpen(), false, 'must not open at 699ms');
  env.advanceBy(1);
  assert.equal(fx.peekKey(), 'a', 'must open at 700ms');
  assert.equal(env.storageWrites, 0);
  fx.unmount();
});

t('delay 1000ms opens at 1000ms', () => {
  const env = createEnv();
  env.setPref('1000');
  const fx = env.makeFixture();
  fx.hoverTarget(fx.rowA.keySpan);
  env.advanceBy(999);
  assert.equal(fx.isOpen(), false, 'must not open at 999ms');
  env.advanceBy(1);
  assert.equal(fx.peekKey(), 'a', 'must open at 1000ms');
  assert.equal(env.storageWrites, 0);
  fx.unmount();
});

t('mode "off" blocks both hover and Alt+Enter', () => {
  const env = createEnv();
  env.setPref('off');
  const fx = env.makeFixture();
  fx.hoverTarget(fx.rowA.keySpan);
  env.advanceBy(2000);
  assert.equal(fx.isOpen(), false, 'hover must be blocked under off');
  fx.triggerAltEnter('a', fx.rowA.li);
  assert.equal(fx.isOpen(), false, 'Alt+Enter must be blocked under off');
  assert.equal(env.storageWrites, 0);
  fx.unmount();
});

t('mode "keyboard" blocks hover but allows Alt+Enter', () => {
  const env = createEnv();
  env.setPref('keyboard');
  const fx = env.makeFixture();
  fx.hoverTarget(fx.rowA.keySpan);
  env.advanceBy(2000);
  assert.equal(fx.isOpen(), false, 'hover must be blocked under keyboard');
  fx.triggerAltEnter('a', fx.rowA.li);
  assert.equal(fx.peekKey(), 'a', 'Alt+Enter must open under keyboard');
  assert.equal(fx.peekProps().focused, true);
  assert.equal(env.storageWrites, 0);
  fx.unmount();
});

t('reads preference dynamically on every trigger without remount', () => {
  const env = createEnv();
  const fx = env.makeFixture();

  env.setPref('1000');
  fx.hoverTarget(fx.rowA.keySpan);
  env.advanceBy(400);
  assert.equal(fx.isOpen(), false);
  env.advanceBy(600);
  assert.equal(fx.peekKey(), 'a');
  fx.peekProps().close();

  env.setPref('keyboard');
  fx.hoverTarget(fx.rowB.keySpan);
  env.advanceBy(1500);
  assert.equal(fx.isOpen(), false);
  fx.triggerAltEnter('b', fx.rowB.li);
  assert.equal(fx.peekKey(), 'b');
  fx.peekProps().close();

  env.setPref('off');
  fx.triggerAltEnter('a', fx.rowA.li);
  assert.equal(fx.isOpen(), false);

  env.setPref('700');
  fx.hoverTarget(fx.rowA.keySpan);
  env.advanceBy(699);
  assert.equal(fx.isOpen(), false);
  env.advanceBy(1);
  assert.equal(fx.peekKey(), 'a');
  assert.equal(env.storageWrites, 0);
  fx.unmount();
});

t('switching preference to "off" or "keyboard" during wait cancels pending open', () => {
  for (const nextPref of ['off', 'keyboard']) {
    const env = createEnv();
    env.setPref('400');
    const fx = env.makeFixture();
    fx.hoverTarget(fx.rowA.keySpan);
    env.advanceBy(150);
    env.setPref(nextPref);
    env.advanceBy(500);
    assert.equal(fx.isOpen(), false, `switching to ${nextPref} mid-wait must prevent open`);
    fx.unmount();
  }
});

// --- Pending-wait cancellation tests ---
t('moving onto date header during pending wait cancels preview', () => {
  const env = createEnv();
  const fx = env.makeFixture();
  fx.hoverTarget(fx.rowA.keySpan);
  env.advanceBy(120);
  fx.hoverTarget(fx.dateLi, { relatedTarget: fx.rowA.keySpan });
  env.advanceBy(600);
  assert.equal(fx.isOpen(), false, 'must cancel when moving onto date header');
  fx.unmount();
});

t('moving onto blank ul space or non-key row during pending wait cancels preview', () => {
  for (const targetKind of ['ul', 'extraRow']) {
    const env = createEnv();
    const fx = env.makeFixture();
    fx.hoverTarget(fx.rowA.keySpan);
    env.advanceBy(100);
    const dest = targetKind === 'ul' ? fx.ul : fx.extraRow;
    fx.hoverTarget(dest, { relatedTarget: fx.rowA.keySpan });
    env.advanceBy(600);
    assert.equal(fx.isOpen(), false, `must cancel when moving onto ${targetKind}`);
    fx.unmount();
  }
});

t('moving mouseover outside ul during pending wait cancels preview even without mouseleave', () => {
  const env = createEnv();
  const fx = env.makeFixture();
  fx.hoverTarget(fx.rowA.keySpan);
  env.advanceBy(100);
  fx.fireEl(fx.outsideEl, 'mouseover', { bubbles: true, relatedTarget: fx.rowA.keySpan });
  env.advanceBy(600);
  assert.equal(fx.isOpen(), false, 'must cancel on mouseover outside anchor');
  fx.unmount();
});

t('mouseleave on ul during pending wait cancels preview cleanly', () => {
  const env = createEnv();
  const fx = env.makeFixture();
  fx.hoverTarget(fx.rowA.keySpan);
  env.advanceBy(150);
  fx.leaveList();
  assert.equal(env.activeTimerCount, 0, 'must not leave dangling close timer when closed');
  env.advanceBy(600);
  assert.equal(fx.isOpen(), false);
  fx.unmount();
});

t('moving between child elements inside the same row does not reset wait delay', () => {
  const env = createEnv();
  const fx = env.makeFixture();
  fx.hoverTarget(fx.rowA.keySpan);
  env.advanceBy(250);
  fx.hoverTarget(fx.rowA.subSpan, { relatedTarget: fx.rowA.keySpan });
  env.advanceBy(150);
  assert.equal(fx.peekKey(), 'a', 'should open at original 400ms mark');
  fx.unmount();
});

t('moving from row A to row B cancels A and opens B after fresh delay', () => {
  const env = createEnv();
  const fx = env.makeFixture();
  fx.hoverTarget(fx.rowA.keySpan);
  env.advanceBy(300);
  fx.hoverTarget(fx.rowB.keySpan, { relatedTarget: fx.rowA.keySpan });
  env.advanceBy(399);
  assert.equal(fx.isOpen(), false, 'must not open A or early B');
  env.advanceBy(1);
  assert.equal(fx.peekKey(), 'b', 'must open B at 400ms after switching');
  fx.unmount();
});

t('scroll and wheel during pending wait cancel preview', () => {
  for (const evName of ['scroll', 'wheel']) {
    const env = createEnv();
    const fx = env.makeFixture();
    fx.hoverTarget(fx.rowA.keySpan);
    env.advanceBy(150);
    fx.fireEl(fx.ul, evName, { bubbles: evName === 'wheel' });
    env.advanceBy(600);
    assert.equal(fx.isOpen(), false, `must cancel on ${evName}`);
    fx.unmount();
  }
});

t('pointerdown, mousedown, click, contextmenu, resize during pending wait cancel preview', () => {
  for (const evName of ['pointerdown', 'mousedown', 'click', 'contextmenu', 'resize']) {
    const env = createEnv();
    const fx = env.makeFixture();
    fx.hoverTarget(fx.rowA.keySpan);
    env.advanceBy(120);
    if (evName === 'resize') fx.fireWindow('resize');
    else fx.fireEl(fx.rowA.keySpan, evName, { bubbles: true });
    env.advanceBy(600);
    assert.equal(fx.isOpen(), false, `must cancel on ${evName}`);
    fx.unmount();
  }
});

t('Escape during pending wait cancels preview without swallowing event or stealing focus', () => {
  const env = createEnv();
  const fx = env.makeFixture();
  fx.rowA.li.focusCalls = 0;
  fx.hoverTarget(fx.rowA.keySpan);
  env.advanceBy(120);
  const ev = fx.fireWindow('keydown', { key: 'Escape' });
  assert.equal(ev.defaultPrevented, false, 'pending Escape must not preventDefault');
  assert.equal(ev.propagationStopped, false, 'pending Escape must not stopPropagation');
  assert.equal(fx.rowA.li.focusCalls, 0, 'pending Escape must not steal focus');
  env.advanceBy(600);
  assert.equal(fx.isOpen(), false, 'must cancel on pending Escape');
  fx.unmount();
});

t('window blur, element blur/focusout, and hidden visibilitychange cancel pending preview', () => {
  const env1 = createEnv();
  const fx1 = env1.makeFixture();
  fx1.hoverTarget(fx1.rowA.keySpan);
  env1.advanceBy(100);
  fx1.fireWindow('blur');
  env1.advanceBy(600);
  assert.equal(fx1.isOpen(), false, 'must cancel on window blur');
  fx1.unmount();

  const env2 = createEnv();
  const fx2 = env2.makeFixture();
  fx2.hoverTarget(fx2.rowA.keySpan);
  env2.advanceBy(100);
  fx2.fireEl(fx2.rowA.li, 'blur', { bubbles: false });
  env2.advanceBy(600);
  assert.equal(fx2.isOpen(), false, 'must cancel on element blur (capture)');
  fx2.unmount();

  const env3 = createEnv();
  const fx3 = env3.makeFixture();
  fx3.hoverTarget(fx3.rowA.keySpan);
  env3.advanceBy(100);
  fx3.fireEl(fx3.rowA.li, 'focusout', { bubbles: true });
  env3.advanceBy(600);
  assert.equal(fx3.isOpen(), false, 'must cancel on focusout');
  fx3.unmount();

  const env4 = createEnv();
  const fx4 = env4.makeFixture();
  fx4.hoverTarget(fx4.rowA.keySpan);
  env4.advanceBy(100);
  env4.doc.hidden = true;
  env4.doc.dispatchEvent(new env4.FakeEvent('visibilitychange'));
  env4.advanceBy(600);
  assert.equal(fx4.isOpen(), false, 'must cancel when document becomes hidden');
  fx4.unmount();
});

t('unmount during pending wait cancels timer and removes all listeners', () => {
  const env = createEnv();
  const fx = env.makeFixture();
  fx.hoverTarget(fx.rowA.keySpan);
  env.advanceBy(100);
  fx.unmount();
  assert.equal(env.activeTimerCount, 0, 'unmount must clear pending timers');
  assert.equal(env.win._listenerCount(), 0, 'unmount must remove all window listeners');
  assert.equal(env.doc._listenerCount(), 0, 'unmount must remove all document listeners');
  env.advanceBy(1000);
  assert.equal(fx.host.postRenderStateUpdates, 0, 'must not call setState after unmount');
});

t('row detached from DOM during wait cancels preview (with and without model re-render)', () => {
  for (const rerender of [false, true]) {
    const env = createEnv();
    const fx = env.makeFixture();
    fx.hoverTarget(fx.rowA.keySpan);
    env.advanceBy(100);
    fx.rowA.li.remove();
    if (rerender) fx.render({ ...fx.model });
    env.advanceBy(600);
    assert.equal(fx.isOpen(), false, `detached row (rerender=${rerender}) must not open`);
    fx.unmount();
  }
});

t('row replaced in model (new t ref or version) during wait cancels even if restored before 400ms', () => {
  for (const kind of ['tRef', 'version']) {
    const env = createEnv();
    const fx = env.makeFixture();
    fx.hoverTarget(fx.rowA.keySpan);
    env.advanceBy(100);

    const origModel = fx.model;
    const replacedItem =
      kind === 'tRef'
        ? { ...fx.rowA.item, t: { ...fx.rowA.item.t } }
        : { ...fx.rowA.item, version: 'a:v2' };
    const nextByKey = new Map(origModel.byKey);
    nextByKey.set('a', replacedItem);
    const nextVisible = kind === 'tRef' ? [replacedItem.t, fx.rowB.item.t] : origModel.visible;
    fx.render({ ...origModel, byKey: nextByKey, visible: nextVisible });

    env.advanceBy(100);
    // Restore original object before the 400ms mark — timer must already have been cancelled!
    fx.render({ ...origModel });
    env.advanceBy(400);
    assert.equal(fx.isOpen(), false, `row replaced (${kind}) must cancel pending preview`);
    fx.unmount();
  }
});

t('reused row DOM node with mutated data-r13-key cancels pending preview', () => {
  const env = createEnv();
  const fx = env.makeFixture();
  fx.hoverTarget(fx.rowA.keySpan);
  env.advanceBy(100);
  fx.rowA.keySpan.setAttribute('data-r13-key', 'b');
  env.advanceBy(600);
  assert.equal(fx.isOpen(), false, 'reused DOM node with changed key must not open old preview');
  fx.unmount();
});

t('item removed from visible, multi enabled, or done section collapsed cancels pending preview', () => {
  const cases = [
    ['removedFromVisible', (m) => ({ ...m, visible: [m.byKey.get('b').t] })],
    ['multiEnabled', (m) => ({ ...m, ui: { ...m.ui, multi: true } })],
    ['doneCollapsed', (m) => ({ ...m, sections: [{ id: 'done', open: false }] })],
  ];
  for (const [label, mutate] of cases) {
    const env = createEnv();
    const fx = env.makeFixture();
    fx.hoverTarget(fx.rowA.keySpan);
    env.advanceBy(100);
    fx.render(mutate(fx.model));
    env.advanceBy(600);
    assert.equal(fx.isOpen(), false, `${label} must cancel pending preview`);
    fx.unmount();
  }
});

t('unrelated model update keeps pending preview alive and opens on time', () => {
  const env = createEnv();
  const fx = env.makeFixture();
  fx.hoverTarget(fx.rowA.keySpan);
  env.advanceBy(200);
  const nextByKey = new Map(fx.model.byKey);
  const newB = { ...fx.rowB.item, version: 'b:v2' };
  nextByKey.set('b', newB);
  fx.render({ ...fx.model, byKey: nextByKey });
  env.advanceBy(199);
  assert.equal(fx.isOpen(), false);
  env.advanceBy(1);
  assert.equal(fx.peekKey(), 'a');
  fx.unmount();
});

// --- Popover enterability & open-state preservation ---
t('popover stays enterable across leave grace period and closes after 180ms when not entered', () => {
  const env = createEnv();
  const fx = env.makeFixture();
  fx.hoverTarget(fx.rowA.keySpan);
  env.advanceBy(400);
  assert.equal(fx.peekKey(), 'a');

  // Leave list -> cross gap -> enter popover within 180ms
  fx.leaveList();
  env.advanceBy(100);
  assert.equal(fx.peekKey(), 'a', 'should stay open during 180ms grace');
  fx.peekProps().enter();
  env.advanceBy(600);
  assert.equal(fx.peekKey(), 'a', 'should remain open after entering popover');

  // Leave popover without re-entering -> closes after 180ms
  fx.peekProps().leave();
  env.advanceBy(179);
  assert.equal(fx.peekKey(), 'a');
  env.advanceBy(1);
  assert.equal(fx.isOpen(), false);
  fx.unmount();
});

t('crossing blank gap and brushing another row before entering popover keeps original popover open', () => {
  const env = createEnv();
  const fx = env.makeFixture();
  fx.hoverTarget(fx.rowA.keySpan);
  env.advanceBy(400);
  assert.equal(fx.peekKey(), 'a');

  fx.hoverTarget(fx.dateLi, { relatedTarget: fx.rowA.keySpan });
  env.advanceBy(60);
  fx.hoverTarget(fx.rowB.keySpan, { relatedTarget: fx.dateLi });
  env.advanceBy(60);
  fx.peekProps().enter();
  env.advanceBy(1000);
  assert.equal(fx.peekKey(), 'a', 'entering popover must cancel pending switch to B and close timer');
  fx.unmount();
});

t('open popover interactions: inside scroll/click preserved, outside dismisses, Escape restores focus', () => {
  const env = createEnv();
  const fx = env.makeFixture();
  fx.triggerAltEnter('a', fx.rowA.li);
  assert.equal(fx.peekKey(), 'a');
  assert.equal(fx.peekProps().focused, true);

  const previewEl = new env.FakeElement('aside', { class: 'r13-preview' });
  const innerBtn = new env.FakeElement('button');
  previewEl.appendChild(innerBtn);
  env.doc.body.appendChild(previewEl);

  // Scroll & click inside .r13-preview must NOT dismiss
  fx.fireEl(innerBtn, 'scroll', { bubbles: false });
  fx.fireEl(innerBtn, 'pointerdown', { bubbles: true });
  fx.fireEl(innerBtn, 'click', { bubbles: true });
  assert.equal(fx.peekKey(), 'a', 'events inside .r13-preview must not close popover');

  // Escape when open prevents default, stops propagation, closes, restores focus
  fx.rowA.li.focusCalls = 0;
  const esc = fx.fireWindow('keydown', { key: 'Escape' });
  assert.equal(esc.defaultPrevented, true);
  assert.equal(esc.propagationStopped, true);
  assert.equal(fx.isOpen(), false);
  assert.equal(fx.rowA.li.focusCalls, 1);

  // Outside click dismisses without stealing focus
  fx.triggerAltEnter('a', fx.rowA.li);
  fx.rowA.li.focusCalls = 0;
  fx.fireEl(fx.outsideEl, 'pointerdown', { bubbles: true });
  assert.equal(fx.isOpen(), false);
  assert.equal(fx.rowA.li.focusCalls, 0);

  // Window blur dismisses open popover without stealing focus
  fx.triggerAltEnter('a', fx.rowA.li);
  fx.rowA.li.focusCalls = 0;
  fx.fireWindow('blur');
  assert.equal(fx.isOpen(), false);
  assert.equal(fx.rowA.li.focusCalls, 0);
  fx.unmount();
});

// --- Existing interface, r13Final, r13Jump, R13Preview buttons ---
t('preserves r13Final, r13Jump, R13Preview outputs and buttons', async () => {
  const env = createEnv();
  const fx = env.makeFixture({ rowA: { attachments: [{ id: 'f1', name: 'out.txt' }] } });

  // r13Final rejects stale run, returns matching final message
  const data = { runs: [{ id: 'b' }], messages: [{ role: 'assistant', text: 'old', runId: 'a' }] };
  assert.equal(fx.api.r13Final(data, 'a'), null);
  assert.equal(fx.api.r13Final(data, 'b'), null);
  data.messages.push({ role: 'assistant', runId: 'b', text: 'demo' });
  assert.equal(fx.api.r13Final(data, 'b').text, 'demo');

  // Render R13Preview via separate hook host so its hooks are isolated
  const pHost = env.makeFixture({ rowA: { attachments: [{ id: 'f1', name: 'out.txt' }] } });
  const closed = [];
  const nav = [];
  const rendered = pHost.host.render(() =>
    pHost.api.R13Preview({
      item: pHost.rowA.item,
      anchor: pHost.rowA.li,
      focused: false,
      navigate: (t) => nav.push(t.id),
      close: (r) => closed.push(r),
      enter: () => {},
      leave: () => {},
    })
  );
  const buttons = collectNodes(rendered, (n) => n.type === 'button');
  assert.deepEqual(
    buttons.map((b) => b.children[0]),
    ['查看结果', '复制摘要', '打开附件', '关闭']
  );
  assert.equal(buttons[2].props.disabled, false, '打开附件 should be enabled when attachments exist');

  // Click 查看结果
  let jumpEvents = 0;
  env.win.addEventListener('r13:jump', () => {
    jumpEvents += 1;
  });
  buttons[0].props.onClick();
  assert.equal(jumpEvents, 1);
  assert.equal(env.win.__r13Jump.action, 'end');
  assert.deepEqual(nav, ['a']);

  // Verify r13Jump timeout info notification if unconsumed
  env.advanceBy(8050);
  assert.equal(env.win.__r13Jump, undefined);
  assert.equal(fx.notices.at(-1), '当前视图没有可用的操作，请打开对话核对。');

  // Click 复制摘要
  await buttons[1].props.onClick();
  assert.match(env.clipboardWrites[0], /Task A/);
  assert.match(env.clipboardWrites[0], /final-output-a/);

  // Click 打开附件
  buttons[2].props.onClick();
  assert.equal(env.win.__r13Jump.action, 'file');

  // Click 关闭
  buttons[3].props.onClick();
  assert.equal(closed.at(-1), true);

  // Disabled 打开附件 when no attachments
  const pNoAtt = env.makeFixture();
  const rendered2 = pNoAtt.host.render(() =>
    pNoAtt.api.R13Preview({
      item: pNoAtt.rowA.item,
      anchor: pNoAtt.rowA.li,
      focused: false,
      navigate: () => {},
      close: () => {},
      enter: () => {},
      leave: () => {},
    })
  );
  const buttons2 = collectNodes(rendered2, (n) => n.type === 'button');
  assert.equal(buttons2[2].props.disabled, true);

  pNoAtt.unmount();
  pHost.unmount();
  fx.unmount();
});

t('no leaked window/document listeners after repeated hover/cancel/unmount cycles', () => {
  const env = createEnv();
  const fx = env.makeFixture();
  for (let i = 0; i < 5; i += 1) {
    fx.hoverTarget(fx.rowA.keySpan);
    env.advanceBy(50);
    fx.hoverTarget(fx.dateLi, { relatedTarget: fx.rowA.keySpan });
  }
  assert.equal(env.activeTimerCount, 0);
  assert.equal(env.win._listenerCount(), 2, 'only r13:peek and r13:info should remain');
  assert.equal(env.doc._listenerCount(), 0);
  fx.unmount();
  assert.equal(env.win._listenerCount(), 0);
  assert.equal(env.doc._listenerCount(), 0);
});

async function main() {
  let passed = 0;
  let failed = 0;
  for (const tc of tests) {
    try {
      await tc.fn();
      passed += 1;
      console.log(`PASS ${tc.name}`);
    } catch (err) {
      failed += 1;
      console.log(`FAIL ${tc.name}: ${err.message}`);
    }
  }
  console.log(`SUMMARY passed=${passed} failed=${failed} total=${tests.length} file=${targetPath}`);
  if (failed > 0) process.exit(1);
}

main();
