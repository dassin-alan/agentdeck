/*R143_MOTION_BEGIN*/
(function r143MotionBootstrap() {
  "use strict";

  var SLOT = Symbol.for("t3.r143.motion.v1");
  var STORAGE_KEY = "t3.r143.motion.v1";
  var EVENT_MOTION = "r143:motion";
  var EVENT_PREFS = "r143:motion:prefs";
  var MAX_ACTIVE_ANIMS = 48;
  var MAX_STAGGER_ITEMS = 5;
  var MAX_ADD_BURST = 8;

  var g = typeof globalThis !== "undefined" ? globalThis : window;
  if (!g || g[SLOT] && g[SLOT].__r143Active) {
    return g ? g[SLOT] : undefined;
  }

  var win = typeof window !== "undefined" ? window : null;
  var doc = typeof document !== "undefined" ? document : null;
  if (!win || !doc || !doc.documentElement) {
    return undefined;
  }

  var LEVELS = ["off", "minimal", "standard", "enhanced"];
  var SPEEDS = [0.75, 1, 1.25, 1.5];
  var CATEGORY_KEYS = ["sidebar", "quota", "tasks", "controls", "status", "feedback", "handoff"];

  var DEFAULT_PREFS = {
    enabled: true,
    level: "standard",
    speed: 1,
    categories: {
      sidebar: true,
      quota: true,
      tasks: true,
      controls: true,
      status: true,
      feedback: true,
      handoff: true
    },
    respectReducedMotion: true,
    pauseWhenHidden: true
  };

  var LEVEL_PARAMS = {
    off: { travel: 0, dur: 0, ambient: false },
    minimal: { travel: 0.45, dur: 0.72, ambient: false },
    standard: { travel: 1, dur: 1, ambient: true },
    enhanced: { travel: 1.35, dur: 1.15, ambient: true }
  };

  var EASE_SETTLE = "cubic-bezier(0.22, 0.8, 0.2, 1)";
  var EASE_LOCAL = "cubic-bezier(0.4, 0, 0.2, 1)";
  var EASE_PRESS = "cubic-bezier(0.2, 0, 0, 1)";

  var STREAM_SKIP_SELECTOR =
    '[role="assistant"],[role="user"],[data-message-id],[data-streaming="true"],.streaming,pre,code,[contenteditable="true"],textarea';
  var SIDEBAR_ROW_SELECTOR = "[data-sidebar-row]";
  var FOLDER_TRIGGER_SELECTOR = "[data-project-folder],.t3ws-trigger";
  var QUOTA_NUM_SELECTOR = ".t3cq-pct,.t3cq-val,.t3qd-val";
  var QUOTA_RESET_SELECTOR = ".t3cq-rst,[data-reset]";
  var TASK_COUNT_SELECTOR = ".t3ws-count,.r14-launch span,.r14-board nav button[data-tab]";
  var BUTTON_SELECTOR =
    '[data-slot="button"],[data-slot="inline-button"],[data-slot="toggle"],.r9-btn,.r14-launch,.r14-board button,.t3ws-shelf button,.r132-choice button';
  var DIALOG_SELECTOR =
    '[data-slot="alert-dialog-popup"],[data-slot="sheet-popup"],[role="dialog"]:not(.r14-board),[role="alertdialog"]';
  var MENU_SELECTOR =
    '[data-slot="menu-popup"],[data-slot="menu-sub-content"],[role="menu"]';
  var TOOLTIP_SELECTOR =
    '[data-slot="tooltip-popup"],[role="tooltip"],.r13-preview';
  var ACTIVE_SIGNAL_STATES = {
    running: 1,
    preparing: 1,
    queued: 1,
    waiting: 1,
    handoff: 1,
    reset: 1
  };
  var COPY_SELECTOR =
    '[data-testid*="copy"],[aria-label*="复制"],[aria-label*="Copy" i],[title*="复制"],[title*="Copy" i],[data-copied]';

  function cloneDefaults() {
    return {
      enabled: DEFAULT_PREFS.enabled,
      level: DEFAULT_PREFS.level,
      speed: DEFAULT_PREFS.speed,
      categories: {
        sidebar: true,
        quota: true,
        tasks: true,
        controls: true,
        status: true,
        feedback: true,
        handoff: true
      },
      respectReducedMotion: DEFAULT_PREFS.respectReducedMotion,
      pauseWhenHidden: DEFAULT_PREFS.pauseWhenHidden
    };
  }

  function normalizePrefs(raw) {
    var out = cloneDefaults();
    if (!raw || typeof raw !== "object") return out;
    if (typeof raw.enabled === "boolean") out.enabled = raw.enabled;
    if (LEVELS.indexOf(raw.level) !== -1) out.level = raw.level;
    var numSpeed = Number(raw.speed);
    if (SPEEDS.indexOf(numSpeed) !== -1) out.speed = numSpeed;
    if (raw.categories && typeof raw.categories === "object") {
      for (var i = 0; i < CATEGORY_KEYS.length; i++) {
        var k = CATEGORY_KEYS[i];
        if (typeof raw.categories[k] === "boolean") out.categories[k] = raw.categories[k];
      }
    }
    if (typeof raw.respectReducedMotion === "boolean") {
      out.respectReducedMotion = raw.respectReducedMotion;
    }
    if (typeof raw.pauseWhenHidden === "boolean") {
      out.pauseWhenHidden = raw.pauseWhenHidden;
    }
    return out;
  }

  function readStoredPrefs() {
    try {
      if (!win.localStorage) return cloneDefaults();
      var text = win.localStorage.getItem(STORAGE_KEY);
      if (!text) return cloneDefaults();
      return normalizePrefs(JSON.parse(text));
    } catch (_) {
      return cloneDefaults();
    }
  }

  function writeStoredPrefs(next) {
    try {
      if (win.localStorage) {
        win.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  var state = {
    prefs: readStoredPrefs(),
    systemReduced: false,
    hidden: !!doc.hidden,
    dragging: false,
    disposed: false,
    hydrated: false,
    pressedEl: null,
    tabBar: null,
    tabNav: null,
    tabRect: null,
    tabAnim: null,
    lastQueryAt: 0,
    lastCopyTs: new WeakMap(),
    fillRatios: new WeakMap(),
    numTexts: new WeakMap(),
    resetTexts: new WeakMap(),
    countTexts: new WeakMap(),
    signalStates: new WeakMap(),
    subagentStates: new WeakMap(),
    activeAnims: new Set(),
    tracks: new WeakMap(),
    ambientAnims: new WeakMap(),
    timers: new Set(),
    rafs: new Set(),
    listeners: [],
    scopedObservers: new Map(),
    mainObserver: null,
    mql: null,
    eventCounts: Object.create(null),
    motionLog: []
  };

  function recordMotion(id, el) {
    state.eventCounts[id] = (state.eventCounts[id] || 0) + 1;
    state.motionLog.push({ id: id, tag: el && el.tagName ? el.tagName.toLowerCase() : "" });
    if (state.motionLog.length > 64) state.motionLog.shift();
  }

  function isElement(node) {
    return !!(node && node.nodeType === 1);
  }

  function matches(el, sel) {
    if (!isElement(el) || typeof el.matches !== "function") return false;
    try {
      return el.matches(sel);
    } catch (_) {
      return false;
    }
  }

  function closest(el, sel) {
    if (!isElement(el)) return null;
    if (typeof el.closest === "function") {
      try {
        return el.closest(sel);
      } catch (_) {
        return null;
      }
    }
    var cur = el;
    while (cur && cur.nodeType === 1) {
      if (matches(cur, sel)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  function qsa(root, sel) {
    if (!root || typeof root.querySelectorAll !== "function") return [];
    try {
      return root.querySelectorAll(sel);
    } catch (_) {
      return [];
    }
  }

  function qs(root, sel) {
    if (!root || typeof root.querySelector !== "function") return null;
    try {
      return root.querySelector(sel);
    } catch (_) {
      return null;
    }
  }

  function isInternal(node) {
    if (!node) return false;
    var el = node.nodeType === 1 ? node : node.parentElement;
    return !!(el && closest(el, '[data-r143-internal="true"]'));
  }

  function isInStream(node) {
    if (!node) return false;
    var el = node.nodeType === 1 ? node : node.parentElement;
    if (!el) return false;
    if (closest(el, ".t3cq-root,.r14-board,.t3ws-shelf,#r143-motion-settings,.r143-settings")) {
      return false;
    }
    return !!closest(el, STREAM_SKIP_SELECTOR);
  }

  function isReducedActive() {
    return !!(state.prefs.respectReducedMotion && state.systemReduced);
  }

  function isPaused() {
    return !!(state.prefs.pauseWhenHidden && state.hidden);
  }

  function effectiveLevel() {
    if (state.disposed || !state.prefs.enabled || state.prefs.level === "off") return "off";
    if (isReducedActive()) return "off";
    if (isPaused()) return "off";
    return state.prefs.level;
  }

  function canRun(category) {
    if (effectiveLevel() === "off") return false;
    if (category && state.prefs.categories[category] === false) return false;
    return true;
  }

  function scaleDur(baseMs) {
    var lv = effectiveLevel();
    var p = LEVEL_PARAMS[lv] || LEVEL_PARAMS.off;
    if (!p.dur) return 0;
    return Math.max(40, Math.round((baseMs * p.dur) / state.prefs.speed));
  }

  function scalePx(px) {
    var lv = effectiveLevel();
    var p = LEVEL_PARAMS[lv] || LEVEL_PARAMS.off;
    return Math.round(px * p.travel * 100) / 100;
  }

  function syncRootAttributes() {
    var root = doc.documentElement;
    if (!root || !root.setAttribute) return;
    var lv = effectiveLevel();
    root.setAttribute("data-r143-enabled", state.prefs.enabled ? "true" : "false");
    root.setAttribute("data-r143-level", lv);
    root.setAttribute("data-r143-raw-level", state.prefs.level);
    root.setAttribute("data-r143-speed", String(state.prefs.speed));
    root.setAttribute("data-r143-reduced", isReducedActive() ? "true" : "false");
    root.setAttribute("data-r143-respect-rm", state.prefs.respectReducedMotion ? "true" : "false");
    root.setAttribute("data-r143-paused", isPaused() ? "true" : "false");
    for (var i = 0; i < CATEGORY_KEYS.length; i++) {
      var k = CATEGORY_KEYS[i];
      root.setAttribute("data-r143-cat-" + k, state.prefs.categories[k] ? "on" : "off");
    }
    if (root.style && typeof root.style.setProperty === "function") {
      var p = LEVEL_PARAMS[lv] || LEVEL_PARAMS.off;
      var mult = p.dur ? p.dur / state.prefs.speed : 0;
      root.style.setProperty("--r143-speed", String(state.prefs.speed));
      root.style.setProperty("--r143-dur-mult", mult.toFixed(3));
      root.style.setProperty("--r143-travel", String(p.travel));
    }
  }

  function removeRootAttributes() {
    var root = doc.documentElement;
    if (!root || !root.removeAttribute) return;
    var attrs = [
      "data-r143-enabled",
      "data-r143-level",
      "data-r143-raw-level",
      "data-r143-speed",
      "data-r143-reduced",
      "data-r143-respect-rm",
      "data-r143-paused"
    ];
    for (var i = 0; i < attrs.length; i++) root.removeAttribute(attrs[i]);
    for (var j = 0; j < CATEGORY_KEYS.length; j++) {
      root.removeAttribute("data-r143-cat-" + CATEGORY_KEYS[j]);
    }
    if (root.style && typeof root.style.removeProperty === "function") {
      root.style.removeProperty("--r143-speed");
      root.style.removeProperty("--r143-dur-mult");
      root.style.removeProperty("--r143-travel");
    }
  }

  function addListener(target, type, fn, opts) {
    if (!target || typeof target.addEventListener !== "function") return;
    target.addEventListener(type, fn, opts);
    state.listeners.push([target, type, fn, opts]);
  }

  function setTrackedTimer(fn, ms) {
    var id = win.setTimeout(function () {
      state.timers.delete(id);
      if (!state.disposed) fn();
    }, ms);
    state.timers.add(id);
    return id;
  }

  function clearTrackedTimer(id) {
    if (id != null && state.timers.has(id)) {
      win.clearTimeout(id);
      state.timers.delete(id);
    }
  }

  function requestTrackedFrame(fn) {
    if (typeof win.requestAnimationFrame !== "function") {
      return setTrackedTimer(fn, 16);
    }
    var id = win.requestAnimationFrame(function (ts) {
      state.rafs.delete(id);
      if (!state.disposed) fn(ts);
    });
    state.rafs.add(id);
    return id;
  }

  // Only observe repeating effects, never the entire list or streaming text.
  var visibleLoops = typeof win.IntersectionObserver === "function" ? new win.IntersectionObserver(function(entries){
    for (var entry of entries) {
      var loop = state.ambientAnims.get(entry.target);
      if (!loop || state.disposed || isPaused()) continue;
      if (!entry.isIntersecting) loop.pause();
      else if (loop.playState === "paused") loop.play();
    }
  }) : null;
  function cancelAnim(anim) {
    if (!anim) return;
    state.activeAnims.delete(anim);
    try {
      anim.cancel();
    } catch (_) {}
  }

  function cancelAllAnims() {
    if (state.pressAnim) cancelAnim(state.pressAnim);
    state.pressAnim = state.pressedEl = null;
    var list = Array.from(state.activeAnims);
    state.activeAnims.clear();
    if (visibleLoops) visibleLoops.disconnect();
    state.ambientAnims=new WeakMap();
    state.tracks=new WeakMap();
    for (var i = 0; i < list.length; i++) {
      try {
        list[i].cancel();
      } catch (_) {}
    }
    state.tabAnim = null;
  }

  function runAnimate(el, keyframes, opts, motionId, category) {
    if (!isElement(el) || !canRun(category)) return null;
    var dur = opts && typeof opts.duration === "number" ? opts.duration : scaleDur(220);
    if (dur <= 0) return null;
    var finalOpts = {
      duration: dur,
      easing: (opts && opts.easing) || EASE_SETTLE,
      fill: (opts && opts.fill) || "none"
    };
    if (opts && opts.delay) finalOpts.delay = opts.delay;
    if (opts && opts.iterations) finalOpts.iterations = opts.iterations;
    if (opts && opts.direction) finalOpts.direction = opts.direction;
    if (opts && opts.composite) finalOpts.composite = opts.composite;

    recordMotion(motionId, el);
    if (typeof el.animate !== "function") return null;

    if (state.activeAnims.size >= MAX_ACTIVE_ANIMS) {
      var oldest = state.activeAnims.values().next().value;
      if (oldest) cancelAnim(oldest);
    }

    var tracks = state.tracks.get(el);
    if (!tracks) { tracks = new Map(); state.tracks.set(el, tracks); }
    var previous = tracks.get(motionId);
    if (previous) cancelAnim(previous);
    var anim = null;
    try {
      anim = el.animate(keyframes, finalOpts);
    } catch (_) {
      return null;
    }
    if (!anim) return null;
    tracks.set(motionId, anim);
    state.activeAnims.add(anim);
    if (visibleLoops && finalOpts.iterations === Infinity) visibleLoops.observe(el);
    var cleanup = function () {
      if (tracks.get(motionId)===anim) tracks.delete(motionId);
      if (visibleLoops && finalOpts.iterations === Infinity && (!state.ambientAnims.has(el) || state.ambientAnims.get(el)===anim)) visibleLoops.unobserve(el);
      if (state.ambientAnims.get(el)===anim) state.ambientAnims.delete(el);
      state.activeAnims.delete(anim);
    };
    if (anim.finished && typeof anim.finished.then === "function") {
      anim.finished.then(cleanup, cleanup);
    } else {
      anim.onfinish = cleanup;
      anim.oncancel = cleanup;
    }
    return anim;
  }

  function safeRect(el) {
    if (!isElement(el) || typeof el.getBoundingClientRect !== "function") return null;
    try {
      var r = el.getBoundingClientRect();
      if (!r || !isFinite(r.left) || !isFinite(r.top)) return null;
      return { left: r.left, top: r.top, width: r.width || 0, height: r.height || 0 };
    } catch (_) {
      return null;
    }
  }

  function addTempClass(el, cls, ms) {
    if (!isElement(el) || !el.classList) return;
    el.classList.add(cls);
    setTrackedTimer(function () {
      if (el.classList) el.classList.remove(cls);
    }, Math.max(80, ms));
  }

  // ---- M02: Sidebar active selection ----
  function animateRowSelected(row) {
    if (!canRun("sidebar")) return;
    addTempClass(row, "r143-row-selected", scaleDur(320));
    var dx = scalePx(3);
    runAnimate(
      row,
      [
        { transform: "translateX(" + -dx + "px)", opacity: 0.78 },
        { transform: "translateX(0px)", opacity: 1 }
      ],
      { duration: scaleDur(220), easing: EASE_SETTLE },
      "M02",
      "sidebar"
    );
  }

  // ---- M03 & M04: Folder expand & collapse ----
  function findFolderPanel(trigger) {
    var ctrlId = trigger.getAttribute && trigger.getAttribute("aria-controls");
    if (ctrlId) {
      var target = doc.getElementById ? doc.getElementById(ctrlId) : null;
      if (target) return target;
    }
    var next = trigger.nextElementSibling;
    if (next) return next;
    var head = trigger.parentElement;
    if (head && head.nextElementSibling) return head.nextElementSibling;
    return null;
  }

  function animateFolderToggle(trigger, expanded) {
    if (!canRun("sidebar")) return;
    var panel = findFolderPanel(trigger);
    var motionId = expanded ? "M03" : "M04";
    var icon = qs(trigger, "i,svg");
    if (icon) {
      var isSvg = icon.tagName && icon.tagName.toLowerCase() === "svg";
      var openRot = isSvg ? "rotate(0deg)" : "rotate(45deg)";
      var closedRot = isSvg ? "rotate(-90deg)" : "rotate(-45deg)";
      runAnimate(
        icon,
        expanded
          ? [{ transform: closedRot }, { transform: openRot }]
          : [{ transform: openRot }, { transform: closedRot }],
        { duration: scaleDur(180), easing: EASE_SETTLE },
        motionId,
        "sidebar"
      );
    }
    var dy = scalePx(expanded ? -6 : -3);
    if (panel) {
      if (expanded) {
        addTempClass(panel, "r143-folder-open", scaleDur(280));
        runAnimate(
          panel,
          [
            { opacity: 0.01, transform: "translateY(" + dy + "px)" },
            { opacity: 1, transform: "translateY(0px)" }
          ],
          { duration: scaleDur(240), easing: EASE_SETTLE },
          "M03",
          "sidebar"
        );
      } else {
        addTempClass(panel, "r143-folder-closing", scaleDur(200));
        runAnimate(
          panel,
          [
            { opacity: 1, transform: "translateY(0px)" },
            { opacity: 0.4, transform: "translateY(" + dy + "px)" }
          ],
          { duration: scaleDur(160), easing: EASE_LOCAL },
          "M04",
          "sidebar"
        );
      }
    } else {
      runAnimate(
        trigger,
        [
          { transform: "translateX(" + scalePx(expanded ? 2 : -2) + "px)" },
          { transform: "translateX(0px)" }
        ],
        { duration: scaleDur(160), easing: EASE_SETTLE },
        motionId,
        "sidebar"
      );
    }
  }

  // ---- M05: Sidebar new item added ----
  function animateSidebarAdded(el, index) {
    if (!canRun("sidebar") || index >= MAX_STAGGER_ITEMS) return;
    var dy = scalePx(-6);
    addTempClass(el, "r143-item-enter", scaleDur(320));
    runAnimate(
      el,
      [
        { opacity: 0.01, transform: "translateY(" + dy + "px) scale(0.99)" },
        { opacity: 1, transform: "translateY(0px) scale(1)" }
      ],
      { duration: scaleDur(240), delay: index * Math.round(scaleDur(28)), easing: EASE_SETTLE },
      "M05",
      "sidebar"
    );
  }

  // ---- M06: Working -> Completed handoff ----
  function animateHandoff(el) {
    if (!canRun("sidebar") || !isElement(el)) return;
    var dy = scalePx(-5);
    addTempClass(el, "r143-handoff", scaleDur(420));
    runAnimate(
      el,
      [
        { opacity: 0.5, transform: "translateY(" + dy + "px)" },
        { opacity: 1, transform: "translateY(0px)" }
      ],
      { duration: scaleDur(300), easing: EASE_SETTLE },
      "M06",
      "sidebar"
    );
  }

  // ---- M07: Settle back into original project highlight WITHOUT scrolling ----
  function animateSettleNoScroll(el) {
    if (!canRun("sidebar") || !isElement(el)) return;
    // Explicitly NEVER call scrollIntoView() or mutate scrollTop/scrollLeft.
    addTempClass(el, "r143-settle", scaleDur(520));
    var accent = "color-mix(in srgb, #539df4 22%, transparent)";
    var peak = "color-mix(in srgb, #539df4 34%, transparent)";
    var ring = "inset 0 0 0 2px #539df4";
    runAnimate(
      el,
      [
        { boxShadow: "inset 0 0 0 0px transparent", backgroundColor: "transparent", offset: 0 },
        { boxShadow: ring, backgroundColor: accent, offset: 0.2 },
        { boxShadow: "inset 0 0 0 1px #539df4", backgroundColor: "transparent", offset: 0.48 },
        { boxShadow: ring, backgroundColor: peak, offset: 0.68 },
        { boxShadow: "inset 0 0 0 0px transparent", backgroundColor: "transparent", offset: 1 }
      ],
      { duration: scaleDur(480), easing: EASE_SETTLE },
      "M07",
      "sidebar"
    );
  }

  // ---- M08: Undo feedback ----
  function animateUndo(el) {
    if (!canRun("sidebar") || !isElement(el)) return;
    var dx = scalePx(-6);
    addTempClass(el, "r143-undo", scaleDur(360));
    runAnimate(
      el,
      [
        { opacity: 0.65, transform: "translateX(" + dx + "px)" },
        { opacity: 1, transform: "translateX(" + scalePx(2) + "px)", offset: 0.65 },
        { opacity: 1, transform: "translateX(0px)" }
      ],
      { duration: scaleDur(280), easing: EASE_SETTLE },
      "M08",
      "sidebar"
    );
  }

  // ---- M09: Pin / Unpin ----
  function animatePinChange(el, pinned) {
    if (!canRun("sidebar") || !isElement(el)) return;
    var dy = scalePx(pinned ? 5 : -4);
    addTempClass(el, pinned ? "r143-pinned" : "r143-unpinned", scaleDur(300));
    runAnimate(
      el,
      [
        { opacity: 0.72, transform: "translateY(" + dy + "px)" },
        { opacity: 1, transform: "translateY(0px)" }
      ],
      { duration: scaleDur(230), easing: EASE_SETTLE },
      "M09",
      "sidebar"
    );
  }

  // ---- M10: Unread indicator ----
  function animateUnreadDot(dot, appear) {
    if (!canRun("sidebar") || !isElement(dot)) return;
    addTempClass(dot, appear ? "r143-unread-in" : "r143-unread-out", scaleDur(260));
    runAnimate(
      dot,
      appear
        ? [
            { opacity: 0, transform: "scale(0.3)" },
            { opacity: 1, transform: "scale(1.12)", offset: 0.65 },
            { opacity: 1, transform: "scale(1)" }
          ]
        : [
            { opacity: 1, transform: "scale(1)" },
            { opacity: 0, transform: "scale(0.25)" }
          ],
      { duration: scaleDur(appear ? 220 : 160), easing: EASE_SETTLE },
      "M10",
      "sidebar"
    );
  }

  // ---- M11: Quota numeric local roll with fixed width ----
  function extractNum(text) {
    var m = String(text || "").match(/-?\d+(?:\.\d+)?/);
    return m ? parseFloat(m[0]) : NaN;
  }

  function reserveFixedWidth(el, oldText, newText) {
    if (!el || !el.style) return;
    var maxChars = Math.max(
      String(oldText || "").length,
      String(newText || "").length,
      el.dataset && el.dataset.r143WChars ? Number(el.dataset.r143WChars) : 0
    );
    if (el.dataset) el.dataset.r143WChars = String(maxChars);
    el.style.fontVariantNumeric = "tabular-nums";
    if (matches(el, ".t3cq-val,.t3cq-pct,.t3qd-val")) el.style.minWidth = matches(el,".t3cq-pct") ? "4ch" : "4.75ch";
    if (matches(el, ".t3cq-val,.t3cq-pct,.t3qd-val")) el.style.display = "inline-block";
    el.style.overflow = "hidden";
  }

  function animateNumericRoll(el, oldText, newText, motionId, category) {
    if (!canRun(category) || !isElement(el)) return;
    if (oldText === newText) return;
    var oldVal = extractNum(oldText);
    var newVal = extractNum(newText);
    var up = !isNaN(oldVal) && !isNaN(newVal) ? newVal > oldVal : true;
    reserveFixedWidth(el, oldText, newText);
    var dist = scalePx(10);
    var fromY = up ? dist : -dist;
    var dur = scaleDur(260);
    addTempClass(el, "r143-num-roll", dur + 40);
    if (el.dataset) {
      el.dataset.r143Old = String(oldText).trim();
      el.dataset.r143Dir = up ? "up" : "down";
    }
    var digits = motionId === "M11" && qs(el, ".r143-roll");
    var roll = digits && /^<?\d+(?:\.\d+)?%$/.test(oldText);
    if (roll) digits.dataset.before = oldText.slice(0,-1);
    runAnimate(
      digits || el,
      [
        roll ? { opacity: 1, transform: up?"translateY(100%)":"translateY(-100%)" }
             : { opacity: 0.15, transform: "translateY(" + fromY + "px)" },
        { opacity: 1, transform: "translateY(0px)" }
      ],
      { duration: dur, easing: EASE_LOCAL },
      motionId,
      category
    );
  }

  // ---- M12: Quota progress bar smooth transition ----
  function parsePercentWidth(el) {
    var w = el && el.style && el.style.width ? String(el.style.width) : "";
    var m = w.match(/(\d+(?:\.\d+)?)\s*%/);
    return m ? Math.max(0, Math.min(100, parseFloat(m[1]))) : NaN;
  }

  function animateQuotaFill(el) {
    if (!canRun("quota") || !isElement(el)) return;
    var next = parsePercentWidth(el);
    if (isNaN(next)) return;
    var prev = state.fillRatios.has(el) ? state.fillRatios.get(el) : next;
    if (next === prev) return;
    var running = state.tracks.get(el)?.get("M12");
    if (running && running.effect?.getComputedTiming) {
      var progress = running.effect.getComputedTiming().progress;
      if (Number.isFinite(progress)) prev = running.r143From + (prev - running.r143From) * progress;
    }
    state.fillRatios.set(el, next);
    var fromScale = next > 0 ? prev / next : 1;
    if (el.style) el.style.transformOrigin = "left center";
    var fillAnim = runAnimate(
      el,
      next === 0 ? [{width:prev+"%"},{width:"0%"}] : [
        { transform: "scaleX(" + fromScale.toFixed(3) + ")" },
        { transform: "scaleX(1)" }
      ],
      { duration: scaleDur(260), easing: EASE_LOCAL },
      "M12",
      "quota"
    );
    if (fillAnim) fillAnim.r143From = prev;
  }

  // ---- M13: Low quota warning pulse (finite, calm) ----
  function animateLowQuota(el) {
    if (!canRun("quota") || !isElement(el)) return;
    addTempClass(el, "r143-low-pulse", scaleDur(900));
    var iterations = effectiveLevel() === "enhanced" ? 2 : 1;
    runAnimate(
      el,
      [
        { boxShadow: "inset 0 0 0 1px rgba(217, 79, 79, 0.25)", opacity: 1 },
        { boxShadow: "inset 0 0 0 1px rgba(217, 79, 79, 0.78)", opacity: 0.92 },
        { boxShadow: "inset 0 0 0 1px rgba(217, 79, 79, 0.25)", opacity: 1 }
      ],
      { duration: scaleDur(680), easing: "ease-in-out", iterations: iterations },
      "M13",
      "quota"
    );
  }

  // ---- M14: Real account switch ----
  function animateAccountSwitch(row, source) {
    if (!canRun("quota") || !canRun("handoff") || !isElement(row)) return;
    var mark = qs(row, ".r143-current-mark");
    if (mark) {
      var a = safeRect(source), b = safeRect(row);
      var distance = a && b && effectiveLevel() !== "minimal" ? a.top - b.top : 0;
      runAnimate(mark, [{opacity:.45, transform:"translateY("+distance+"px)"},
        {opacity:1, transform:"translateY(0px)"}],
        {duration:scaleDur(480), easing:EASE_SETTLE}, "M14", "handoff");
      return;
    }
    addTempClass(row, "r143-account-active", scaleDur(340));
    var dx = scalePx(4);
    runAnimate(
      row,
      [
        { opacity: 0.68, transform: "translateX(" + dx + "px)" },
        { opacity: 1, transform: "translateX(0px)" }
      ],
      { duration: scaleDur(260), easing: EASE_SETTLE },
      "M14",
      "quota"
    );
  }

  // ---- M15: Quota refresh spin & settle ----
  function stopAmbient(el) {
    var prev = state.ambientAnims.get(el);
    if (prev) {
      cancelAnim(prev);
      state.ambientAnims.delete(el);
    }
  }

  function animateQuotaRefresh(btn, busy) {
    if (!isElement(btn)) return;
    var svg = qs(btn, "svg") || btn;
    stopAmbient(svg);
    if (!canRun("quota")) {
      if (btn.classList) btn.classList.remove("r143-spinning");
      return;
    }
    if (busy) {
      if (btn.classList) btn.classList.add("r143-spinning");
      var anim = runAnimate(
        svg,
        [{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }],
        { duration: scaleDur(760), easing: "linear", iterations: Infinity },
        "M15",
        "quota"
      );
      if (anim) state.ambientAnims.set(svg, anim);
    } else {
      if (btn.classList) btn.classList.remove("r143-spinning");
      runAnimate(
        svg,
        [{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }],
        { duration: scaleDur(320), easing: EASE_SETTLE },
        "M15",
        "quota"
      );
    }
  }

  // ---- M16: Quota panel expand/collapse ----
  function animateQuotaPanel(root, open) {
    if (!canRun("quota") || !isElement(root)) return;
    var panel = qs(root, ".t3cq-panel,.t3cq-panel-inner");
    var chev = qs(root, ".t3cq-chevron");
    if (chev) {
      runAnimate(
        chev,
        open
          ? [{ transform: "rotate(0deg)" }, { transform: "rotate(180deg)" }]
          : [{ transform: "rotate(180deg)" }, { transform: "rotate(0deg)" }],
        { duration: scaleDur(200), easing: EASE_SETTLE },
        "M16",
        "quota"
      );
    }
    if (panel) {
      var dy = scalePx(open ? 6 : -4);
      addTempClass(panel, open ? "r143-panel-open" : "r143-panel-close", scaleDur(300));
      runAnimate(
        panel,
        open
          ? [
              { opacity: 0.01, transform: "translateY(" + dy + "px)" },
              { opacity: 1, transform: "translateY(0px)" }
            ]
          : [
              { opacity: 1, transform: "translateY(0px)" },
              { opacity: 0.35, transform: "translateY(" + dy + "px)" }
            ],
        { duration: scaleDur(open ? 260 : 170), easing: EASE_SETTLE },
        "M16",
        "quota"
      );
    }
  }

  // ---- M17: Quota detail & chart transition ----
  function animateQuotaDetail(el) {
    if (!canRun("quota") || !isElement(el)) return;
    addTempClass(el, "r143-detail-in", scaleDur(280));
    runAnimate(
      el,
      [
        { opacity: 0.01, transform: "translateY(" + scalePx(4) + "px)" },
        { opacity: 1, transform: "translateY(0px)" }
      ],
      { duration: scaleDur(220), easing: EASE_SETTLE },
      "M17",
      "quota"
    );
    var chartLine = qs(el, ".r132-chart svg path:last-of-type");
    if (chartLine && typeof chartLine.getTotalLength === "function") {
      try {
        var len = chartLine.getTotalLength();
        if (len > 0 && isFinite(len)) {
          chartLine.style.strokeDasharray = String(len);
          runAnimate(
            chartLine,
            [{ strokeDashoffset: String(len) }, { strokeDashoffset: "0" }],
            { duration: scaleDur(380), easing: EASE_SETTLE },
            "M17",
            "quota"
          );
        }
      } catch (_) {}
    }
  }

  // ---- M18: Quota reset timestamp / health change ----
  function animateQuotaReset(el, oldText, newText) {
    if (!canRun("quota") || !isElement(el) || oldText === newText) return;
    addTempClass(el, "r143-reset-swap", scaleDur(260));
    runAnimate(
      el,
      [
        { opacity: 0.3, transform: "translateY(" + scalePx(3) + "px)" },
        { opacity: 1, transform: "translateY(0px)" }
      ],
      { duration: scaleDur(210), easing: EASE_LOCAL },
      "M18",
      "quota"
    );
  }

  // ---- M19: Task center open/close ----
  function animateTaskDialogOpen(dialog) {
    if (!canRun("tasks") || !isElement(dialog)) return;
    addTempClass(dialog, "r143-dialog-open", scaleDur(320));
    runAnimate(
      dialog,
      [
        { opacity: 0.01, transform: "scale(0.97) translateY(" + scalePx(8) + "px)" },
        { opacity: 1, transform: "scale(1) translateY(0px)" }
      ],
      { duration: scaleDur(250), easing: EASE_SETTLE },
      "M19",
      "tasks"
    );
  }

  // ---- M20: Task center tab switch with sliding underline ----
  function removeTabBar() {
    if (state.tabAnim) {
      cancelAnim(state.tabAnim);
      state.tabAnim = null;
    }
    if (state.tabBar && state.tabBar.parentNode) {
      state.tabBar.parentNode.removeChild(state.tabBar);
    }
    state.tabBar = null;
    state.tabNav = null;
    state.tabRect = null;
  }

  function animateTaskTabSwitch(btn) {
    if (!canRun("tasks") || !isElement(btn)) return;
    var nav = closest(btn, ".r14-board nav");
    if (!nav) {
      runAnimate(
        btn,
        [{ opacity: 0.6 }, { opacity: 1 }],
        { duration: scaleDur(180), easing: EASE_LOCAL },
        "M20",
        "tasks"
      );
      return;
    }
    var navRect = safeRect(nav);
    var btnRect = safeRect(btn);
    if (!navRect || !btnRect || btnRect.width <= 0) {
      runAnimate(
        btn,
        [{ opacity: 0.6 }, { opacity: 1 }],
        { duration: scaleDur(180), easing: EASE_LOCAL },
        "M20",
        "tasks"
      );
      return;
    }
    if (!state.tabBar || state.tabNav !== nav) {
      removeTabBar();
      var bar = doc.createElement("span");
      bar.className = "r143-tab-bar";
      bar.setAttribute("aria-hidden", "true");
      bar.setAttribute("data-r143-internal", "true");
      bar.style.position = "absolute";
      bar.style.left = "0";
      bar.style.bottom = "0";
      bar.style.height = "2px";
      bar.style.pointerEvents = "none";
      nav.appendChild(bar);
      state.tabBar = bar;
      state.tabNav = nav;
    }
    var x = Math.round((btnRect.left - navRect.left) * 10) / 10;
    var w = Math.round(btnRect.width * 10) / 10;
    var prev = state.tabRect;
    if (state.tabAnim) cancelAnim(state.tabAnim);
    state.tabBar.style.width = w + "px";
    state.tabBar.style.transform = "translateX(" + x + "px)";
    state.tabAnim = runAnimate(
      state.tabBar,
      [
        {
          transform: "translateX(" + (prev ? prev.x : x) + "px)",
          width: (prev ? prev.w : w) + "px"
        },
        { transform: "translateX(" + x + "px)", width: w + "px" }
      ],
      { duration: scaleDur(220), easing: EASE_SETTLE },
      "M20",
      "tasks"
    );
    state.tabRect = { x: x, w: w };

    var list = closest(nav, ".r14-board");
    var listEl = list ? qs(list, ".r14-list") : null;
    if (listEl) {
      runAnimate(
        listEl,
        [
          { opacity: 0.72, transform: "translateY(" + scalePx(3) + "px)" },
          { opacity: 1, transform: "translateY(0px)" }
        ],
        { duration: scaleDur(180), easing: EASE_LOCAL },
        "M20",
        "tasks"
      );
    }
  }

  // ---- M21: Task & shelf count bump/roll ----
  function animateCountChange(el, oldText, newText) {
    animateNumericRoll(el, oldText, newText, "M21", "tasks");
  }

  // ---- M22: Search result settle ----
  function animateSearchResults(board) {
    if (!canRun("tasks") || !isElement(board)) return;
    var list = qs(board, ".r14-list");
    if (!list) return;
    runAnimate(
      list,
      [
        { opacity: 0.74, transform: "translateY(" + scalePx(3) + "px)" },
        { opacity: 1, transform: "translateY(0px)" }
      ],
      { duration: scaleDur(180), easing: EASE_LOCAL },
      "M22",
      "tasks"
    );
  }

  // ---- M23: Task detail expansion ----
  function animateTaskExpansion(el) {
    if (!canRun("tasks") || !isElement(el)) return;
    addTempClass(el, "r143-expansion-in", scaleDur(280));
    runAnimate(
      el,
      [
        { opacity: 0.01, transform: "translateY(" + scalePx(-4) + "px)" },
        { opacity: 1, transform: "translateY(0px)" }
      ],
      { duration: scaleDur(210), easing: EASE_SETTLE },
      "M23",
      "tasks"
    );
  }

  // ---- M24: Subtree expand & child facts ----
  function animateSubtreeNode(el, index) {
    if (!canRun("tasks") || !isElement(el) || index >= MAX_STAGGER_ITEMS) return;
    addTempClass(el, "r143-tree-in", scaleDur(300));
    runAnimate(
      el,
      [
        { opacity: 0.01, transform: "translateX(" + scalePx(-4) + "px)" },
        { opacity: 1, transform: "translateX(0px)" }
      ],
      { duration: scaleDur(200), delay: index * Math.round(scaleDur(24)), easing: EASE_SETTLE },
      "M24",
      "tasks"
    );
  }

  // ---- M25: Multi-select mode toggle ----
  function animateMultiSelect(board, active) {
    if (!canRun("tasks") || !isElement(board)) return;
    var batch = qs(board, ".r14-batch");
    if (batch) {
      addTempClass(batch, "r143-batch-in", scaleDur(280));
      runAnimate(
        batch,
        active
          ? [
              { opacity: 0.01, transform: "translateY(" + scalePx(-6) + "px)" },
              { opacity: 1, transform: "translateY(0px)" }
            ]
          : [
              { opacity: 1, transform: "translateY(0px)" },
              { opacity: 0.4, transform: "translateY(" + scalePx(-4) + "px)" }
            ],
        { duration: scaleDur(200), easing: EASE_SETTLE },
        "M25",
        "tasks"
      );
    }
    var checks = qsa(board, '.r14-choice input[type="checkbox"]');
    for (var i = 0; i < checks.length && i < MAX_STAGGER_ITEMS; i++) {
      runAnimate(
        checks[i],
        [
          { opacity: 0.2, transform: "scale(0.84)" },
          { opacity: 1, transform: "scale(1)" }
        ],
        { duration: scaleDur(170), easing: EASE_SETTLE },
        "M25",
        "tasks"
      );
    }
  }

  // ---- M26: Batch operation confirmation ----
  function animateBatchStatus(el) {
    if (!canRun("tasks") || !isElement(el)) return;
    addTempClass(el, "r143-batch-feedback", scaleDur(460));
    runAnimate(
      el,
      [
        { opacity: 0.55, transform: "translateY(" + scalePx(2) + "px)" },
        { opacity: 1, transform: "translateY(0px)" }
      ],
      { duration: scaleDur(240), easing: EASE_SETTLE },
      "M26",
      "tasks"
    );
  }

  // ---- M27: Button press feedback ----
  function pressDown(btn) {
    if (!canRun("controls") || state.dragging || !isElement(btn)) return;
    if (btn.disabled || (btn.getAttribute && btn.getAttribute("aria-disabled") === "true")) return;
    if (btn.getAttribute && btn.getAttribute("draggable") === "true") return;
    if (state.pressAnim) cancelAnim(state.pressAnim);
    state.pressedEl = btn;
    var s = effectiveLevel() === "minimal" ? 0.985 : effectiveLevel() === "enhanced" ? 0.955 : 0.97;
    state.pressAnim = runAnimate(
      btn,
      [{ transform: "scale(1)" }, { transform: "scale(" + s + ")" }],
      { duration: scaleDur(100), easing: EASE_PRESS, fill: "forwards" },
      "M27",
      "controls"
    );
  }

  function pressUp() {
    var btn = state.pressedEl;
    if (state.pressAnim) cancelAnim(state.pressAnim);
    state.pressAnim = state.pressedEl = null;
    if (!btn || !canRun("controls")) return;
    var s = effectiveLevel() === "minimal" ? 0.985 : effectiveLevel() === "enhanced" ? 0.955 : 0.97;
    runAnimate(
      btn,
      [{ transform: "scale(" + s + ")" }, { transform: "scale(1)" }],
      { duration: scaleDur(140), easing: EASE_SETTLE },
      "M27",
      "controls"
    );
  }

  // ---- M28: Switch slide toggle ----
  function animateSwitch(sw, checked) {
    if (!canRun("controls") || !isElement(sw)) return;
    var thumb = qs(sw, '[data-slot="switch-thumb"],.r143-sw-thumb');
    addTempClass(sw, "r143-switch-flip", scaleDur(240));
    if (thumb) {
      runAnimate(
        thumb,
        [
          { transform: "scaleX(1.18)" },
          { transform: "scaleX(1)" }
        ],
        { duration: scaleDur(190), easing: EASE_SETTLE },
        "M28",
        "controls"
      );
    } else {
      runAnimate(
        sw,
        [
          { transform: "translateX(" + scalePx(checked ? -2 : 2) + "px)" },
          { transform: "translateX(0px)" }
        ],
        { duration: scaleDur(180), easing: EASE_SETTLE },
        "M28",
        "controls"
      );
    }
  }

  // ---- M29: Menu open ----
  function animateMenuOpen(el) {
    if (!canRun("controls") || !isElement(el)) return;
    addTempClass(el, "r143-menu-open", scaleDur(240));
    runAnimate(
      el,
      [
        { opacity: 0.01, transform: "scale(0.96) translateY(" + scalePx(-3) + "px)" },
        { opacity: 1, transform: "scale(1) translateY(0px)" }
      ],
      { duration: scaleDur(170), easing: EASE_SETTLE },
      "M29",
      "controls"
    );
  }

  // ---- M30: Tooltip / preview bubble ----
  function animateTooltipOpen(el) {
    if (!canRun("controls") || !isElement(el)) return;
    if (matches(el, ".r13-preview")) {
      runAnimate(el, [{opacity:0},{opacity:1}], {duration:scaleDur(120),easing:EASE_LOCAL}, "M30", "controls");
      return;
    }
    addTempClass(el, "r143-tooltip-open", scaleDur(200));
    runAnimate(
      el,
      [
        { opacity: 0.01, transform: "translateY(" + scalePx(3) + "px)" },
        { opacity: 1, transform: "translateY(0px)" }
      ],
      { duration: scaleDur(150), easing: EASE_LOCAL },
      "M30",
      "controls"
    );
  }

  // ---- M31: Dialog / Drawer open ----
  function animateDialogOpen(el) {
    if (!canRun("controls") || !isElement(el)) return;
    var isSheet = matches(el, '[data-slot="sheet-popup"]');
    addTempClass(el, isSheet ? "r143-sheet-open" : "r143-modal-open", scaleDur(320));
    runAnimate(
      el,
      isSheet
        ? [
            { opacity: 0.6, transform: "translateX(" + scalePx(18) + "px)" },
            { opacity: 1, transform: "translateX(0px)" }
          ]
        : [
            { opacity: 0.01, transform: "scale(0.96) translateY(" + scalePx(6) + "px)" },
            { opacity: 1, transform: "scale(1) translateY(0px)" }
          ],
      { duration: scaleDur(isSheet ? 260 : 220), easing: EASE_SETTLE },
      "M31",
      "controls"
    );
  }

  // ---- M32: Subagent running breathing (subtle, cancelled on done/hidden/minimal) ----
  function isRunningSubagentEl(el) {
    if (!isElement(el)) return false;
    if (el.getAttribute && el.getAttribute("data-r143-subagent") === "running") return true;
    if (matches(el, '.t3ws-signal[data-state="running"]')) return true;
    if (matches(el, ".r14-tree-node")) {
      var badge = qs(el, "[data-kind]");
      var txt = badge ? badge.textContent || "" : el.textContent || "";
      return /运行中|排队中|等待中/.test(txt) && !(badge && badge.getAttribute("data-kind") === "ok");
    }
    return false;
  }

  function startSubagentBreath(el) {
    if (!isElement(el)) return;
    var lv = effectiveLevel();
    var p = LEVEL_PARAMS[lv] || LEVEL_PARAMS.off;
    if (!canRun("status") || !p.ambient) {
      stopAmbient(el);
      if (el.classList) el.classList.remove("r143-breathing");
      return;
    }
    if (state.ambientAnims.has(el)) return;
    if (el.classList) el.classList.add("r143-breathing");
    var anim = runAnimate(
      el,
      [{ opacity: 1 }, { opacity: lv === "enhanced" ? 0.56 : 0.68 }, { opacity: 1 }],
      { duration: scaleDur(2200), easing: "ease-in-out", iterations: Infinity },
      "M32",
      "status"
    );
    if (anim) state.ambientAnims.set(el, anim);
  }

  // ---- M33: Subagent completion settle ----
  function completeSubagent(el) {
    if (!isElement(el)) return;
    stopAmbient(el);
    if (el.classList) el.classList.remove("r143-breathing");
    if (!canRun("status")) return;
    addTempClass(el, "r143-subagent-done", scaleDur(460));
    runAnimate(
      el,
      [
        { opacity: 0.72, transform: "scale(1.025)" },
        { opacity: 1, transform: "scale(1)" }
      ],
      { duration: scaleDur(260), easing: EASE_SETTLE },
      "M33",
      "status"
    );
  }

  // ---- M34: Error / alert feedback ----
  function animateError(el) {
    if (!canRun("status") || !isElement(el)) return;
    addTempClass(el, "r143-error-shake", scaleDur(320));
    if (effectiveLevel() === "minimal") {
      runAnimate(
        el,
        [{ opacity: 0.6 }, { opacity: 1 }],
        { duration: scaleDur(180), easing: EASE_LOCAL },
        "M34",
        "status"
      );
      return;
    }
    var x = scalePx(3);
    runAnimate(
      el,
      [
        { transform: "translateX(0px)" },
        { transform: "translateX(" + -x + "px)" },
        { transform: "translateX(" + x + "px)" },
        { transform: "translateX(" + -Math.round(x * 0.6) + "px)" },
        { transform: "translateX(0px)" }
      ],
      { duration: scaleDur(260), easing: EASE_LOCAL },
      "M34",
      "status"
    );
  }

  // ---- M35: Copy success feedback (width-preserving pop settle) ----
  function animateCopySuccess(el) {
    if (!canRun("feedback") || !isElement(el)) return;
    var now = Date.now();
    var last = state.lastCopyTs.get(el) || 0;
    if (now - last < 220) return;
    state.lastCopyTs.set(el, now);
    addTempClass(el, "r143-copy-ok", scaleDur(480));
    var target = qs(el, "svg") || el;
    runAnimate(
      target,
      [
        { transform: "scale(0.9)" },
        { transform: "scale(1.08)", offset: 0.55 },
        { transform: "scale(1)" }
      ],
      { duration: scaleDur(240), easing: EASE_SETTLE },
      "M35",
      "feedback"
    );
  }

  // ---- M36: Settings switch / panel transition ----
  function animateSettingsTransition(el) {
    if (!canRun("feedback") || !isElement(el)) return;
    addTempClass(el, "r143-settings-swap", scaleDur(280));
    runAnimate(
      el,
      [
        { opacity: 0.65, transform: "translateY(" + scalePx(4) + "px)" },
        { opacity: 1, transform: "translateY(0px)" }
      ],
      { duration: scaleDur(210), easing: EASE_SETTLE },
      "M36",
      "feedback"
    );
  }

  // ---- Scoped text observers (ONLY for quota numbers, resets, task counts, batch status) ----
  function observeScopedText(root, selector, cache, onChange) {
    if (typeof win.MutationObserver !== "function" || !isElement(root)) return;
    if (state.scopedObservers.has(root)) return;
    var initNodes = qsa(root, selector);
    for (var i = 0; i < initNodes.length; i++) {
      cache.set(initNodes[i], String(initNodes[i].textContent || "").trim());
    }
    var obs = new win.MutationObserver(function (records) {
      if (state.disposed) return;
      for (var r = 0; r < records.length; r++) {
        var rec = records[r];
        if (isInternal(rec.target)) continue;
        var el = rec.target.nodeType === 1 ? rec.target : rec.target.parentElement;
        var hit = el ? closest(el, selector) : null;
        if (!hit) continue;
        var next = String(hit.textContent || "").trim();
        var prev = cache.has(hit) ? cache.get(hit) : next;
        cache.set(hit, next);
        if (prev !== next) onChange(hit, prev, next);
      }
    });
    try {
      obs.observe(root, { characterData: true, childList: true, subtree: true });
      state.scopedObservers.set(root, obs);
    } catch (_) {}
  }

  function attachScopedObserversForRoot(root) {
    if (!isElement(root)) return;
    if (matches(root, ".t3cq-root")) {
      observeScopedText(root, QUOTA_NUM_SELECTOR + "," + QUOTA_RESET_SELECTOR, state.numTexts, function (hit, prev, next) {
        if (matches(hit, QUOTA_NUM_SELECTOR)) {
          animateNumericRoll(hit, prev, next, "M11", "quota");
        } else if (matches(hit, QUOTA_RESET_SELECTOR)) {
          animateQuotaReset(hit, prev, next);
        }
      });
    } else if (matches(root, ".r14-board")) {
      observeScopedText(root, TASK_COUNT_SELECTOR + ",footer [role=\"status\"]", state.countTexts, function (hit, prev, next) {
        if (matches(hit, 'footer [role="status"]')) {
          if (/已确认|已保存|跳过|停止/.test(next)) animateBatchStatus(hit);
        } else {
          animateCountChange(hit, prev, next);
        }
      });
    } else if (matches(root, ".t3ws-shelf")) {
      observeScopedText(root, ".t3ws-count", state.countTexts, function (hit, prev, next) {
        animateCountChange(hit, prev, next);
      });
    }
  }

  function detachDisconnectedScopedObservers() {
    var keys = Array.from(state.scopedObservers.keys());
    for (var i = 0; i < keys.length; i++) {
      var el = keys[i];
      if (el && el.isConnected === false) {
        try {
          state.scopedObservers.get(el).disconnect();
        } catch (_) {}
        state.scopedObservers.delete(el);
      }
    }
  }

  function seedExistingElements() {
    var fills = qsa(doc, ".t3cq-fill");
    for (var i = 0; i < fills.length; i++) {
      var pct = parsePercentWidth(fills[i]);
      if (!isNaN(pct)) state.fillRatios.set(fills[i], pct);
    }
    var signals = qsa(doc, ".t3ws-signal[data-state]");
    for (var j = 0; j < signals.length; j++) {
      state.signalStates.set(signals[j], signals[j].getAttribute("data-state") || "");
    }
    var scopes = qsa(doc, ".t3cq-root,.r14-board,.t3ws-shelf");
    for (var k = 0; k < scopes.length; k++) {
      attachScopedObserversForRoot(scopes[k]);
    }
    syncAllSubagents();
  }

  function syncAllSubagents() {
    for (var busy of qsa(doc,'.t3cq-refresh[aria-busy="true"]')) {
      if (!state.ambientAnims.has(qs(busy,"svg")||busy)) animateQuotaRefresh(busy,true);
    }
    var nodes = qsa(doc, '.r14-tree-node,.t3ws-signal[data-state="running"],[data-r143-subagent]');
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (isRunningSubagentEl(n)) {
        state.subagentStates.set(n, "running");
        startSubagentBreath(n);
      } else {
        stopAmbient(n);
        if (n.classList) n.classList.remove("r143-breathing");
      }
    }
  }

  function handleAddedNode(node, batchCounters) {
    if (!isElement(node) || isInternal(node) || isInStream(node)) return;

    if (matches(node, ".t3cq-root,.r14-board,.t3ws-shelf")) {
      attachScopedObserversForRoot(node);
    }
    var nestedScopes = qsa(node, ".t3cq-root,.r14-board,.t3ws-shelf");
    for (var s = 0; s < nestedScopes.length; s++) {
      attachScopedObserversForRoot(nestedScopes[s]);
    }

    // M05: New sidebar row added after hydration
    if (state.hydrated && matches(node, '[data-thread-item],.t3ws-items>li')) {
      if (batchCounters.sidebarAdded < MAX_ADD_BURST) {
        animateSidebarAdded(node, batchCounters.sidebarAdded++);
      }
    }
    // M10: Unread dot added inside done signal
    if (state.hydrated && matches(node, '.t3ws-signal[data-state="done"]>b')) {
      animateUnreadDot(node, true);
    }
    // M17: Quota detail or chart mounted
    if (matches(node, ".r13-detail,.r132-chart")) {
      animateQuotaDetail(node);
    }
    // M19: Task center dialog mounted open
    if (matches(node, "dialog.r14-board[open]")) {
      animateTaskDialogOpen(node);
    }
    // M23: Task expansion
    if (matches(node, ".r14-expansion")) {
      animateTaskExpansion(node);
    }
    // M24: Subtree node / execution facts
    if (matches(node, ".r14-tree-node,.r14-tree-facts")) {
      animateSubtreeNode(node, batchCounters.treeAdded++);
      if (isRunningSubagentEl(node)) {
        state.subagentStates.set(node, "running");
        startSubagentBreath(node);
      }
    }
    // M25: Multi-select batch bar
    if (matches(node, ".r14-batch")) {
      var board = closest(node, ".r14-board");
      if (board) animateMultiSelect(board, true);
    }
    // M29: Menu popup
    if (matches(node, MENU_SELECTOR)) {
      animateMenuOpen(node);
    }
    // M30: Tooltip / preview
    if (matches(node, TOOLTIP_SELECTOR)) {
      animateTooltipOpen(node);
    }
    // M31: Other dialog / alertdialog / sheet
    else if (matches(node, DIALOG_SELECTOR)) {
      animateDialogOpen(node);
    }
    // M32: Running subagent signal
    if (matches(node, '.t3ws-signal[data-state="running"],[data-r143-subagent="running"]')) {
      state.subagentStates.set(node, "running");
      startSubagentBreath(node);
    }
    // M34: Error / alert
    if (matches(node, '[role="alert"],[data-invalid="true"],[data-invalid=""],[aria-invalid="true"]')) {
      animateError(node);
    }
    // M35: Copy confirmation node/badge (or icon swap inside copy button confirming copied state)
    if (matches(node, '[data-copied="true"]')) {
      animateCopySuccess(node);
    } else if (state.hydrated && node.parentElement) {
      var copyHost = closest(node.parentElement, COPY_SELECTOR);
      if (copyHost && (
        copyHost.getAttribute("data-copied") === "true" ||
        /已复制|Copied/i.test((copyHost.getAttribute("aria-label") || "") + " " + (copyHost.textContent || ""))
      )) {
        animateCopySuccess(copyHost);
      }
    }
    // M36: Settings panel mount
    if (matches(node, "#r143-motion-settings,.r143-settings,.r12-center")) {
      if (state.hydrated) animateSettingsTransition(node);
    }
  }

  function handleRemovedNode(node) {
    if (!isElement(node) || isInternal(node)) return;
    if (state.pressedEl && !state.pressedEl.isConnected) {
      cancelAnim(state.pressAnim);
      state.pressAnim = state.pressedEl = null;
    }
    detachDisconnectedScopedObservers();
    if (state.tabBar && !state.tabBar.isConnected) state.tabBar=null;
    for (var a of state.activeAnims) {
      if (a.effect && a.effect.target && !a.effect.target.isConnected) cancelAnim(a);
    }
    stopAmbient(node);
  }

  function handleAttributeChange(el, name, oldVal) {
    if (!isElement(el) || isInternal(el) || isInStream(el)) return;
    var val = el.getAttribute ? el.getAttribute(name) : null;
    if (val === oldVal) return;

    // M02: Sidebar row selected
    if (name === "aria-current" && matches(el, SIDEBAR_ROW_SELECTOR)) {
      if (val === "page" || val === "true") animateRowSelected(el);
      return;
    }
    // M03/M04: Folder / shelf expand/collapse
    if (name === "aria-expanded") {
      if (matches(el, FOLDER_TRIGGER_SELECTOR)) {
        animateFolderToggle(el, val === "true");
        return;
      }
      if (matches(el, ".r14-row")) {
        var sec = el.parentElement && el.parentElement.parentElement;
        var exp = sec ? qs(sec, ".r14-expansion") : null;
        if (val === "true" && exp) animateTaskExpansion(exp);
        return;
      }
    }
    // M06 / M10 / M32 / M33 / M34: Sidebar signal state change
    if (name === "data-state" && matches(el, ".t3ws-signal")) {
      var prevState = oldVal || state.signalStates.get(el) || "";
      state.signalStates.set(el, val || "");
      if (val === "done" && ACTIVE_SIGNAL_STATES[prevState]) {
        animateHandoff(closest(el, "[data-sidebar-row],li") || el);
      }
      if (val === "running") {
        state.subagentStates.set(el, "running");
        startSubagentBreath(el);
      } else if (prevState === "running") {
        if (val === "done" || val === "completed") completeSubagent(el);
        else { stopAmbient(el); el.classList.remove("r143-breathing"); }
      }
      if (val === "failed") {
        animateError(el);
      }
      return;
    }
    // M09: Pin / unpin section change
    if (name === "data-sidebar-section" && matches(el, "[data-thread-item]")) {
      animatePinChange(el, val === "pinned");
      return;
    }
    // M12: Quota fill width change
    if (name === "style" && matches(el, ".t3cq-fill")) {
      animateQuotaFill(el);
      return;
    }
    // M13: Low quota
    if (name === "data-low" && val === "yes") {
      animateLowQuota(el);
      return;
    }
    if (name === "data-health") {
      if (val === "低额度" || val === "额度不足" || val === "登录失效") {
        animateLowQuota(el);
      } else if (oldVal && val && oldVal !== val) {
        animateQuotaReset(el, oldVal, val);
      }
      return;
    }
    // M14 comes from the confirmed transfer event, never selection.
    // M15: Quota refresh busy state
    if (name === "aria-busy" && matches(el, ".t3cq-refresh")) {
      animateQuotaRefresh(el, val === "true");
      return;
    }
    // M16 / M19 / M29 / M30 / M31: data-open / open attribute
    if (name === "data-open") {
      if (matches(el, ".t3cq-root")) {
        animateQuotaPanel(el, val === "yes" || val === "true");
      } else if (matches(el, MENU_SELECTOR)) {
        if (val !== null && val !== "false") animateMenuOpen(el);
      } else if (matches(el, TOOLTIP_SELECTOR)) {
        if (val !== null && val !== "false") animateTooltipOpen(el);
      } else if (matches(el, DIALOG_SELECTOR)) {
        if (val !== null && val !== "false") animateDialogOpen(el);
      }
      return;
    }
    if (name === "open" && matches(el, "dialog.r14-board")) {
      if (val !== null) {
        animateTaskDialogOpen(el);
        attachScopedObserversForRoot(el);
      }
      return;
    }
    // M18: data-reset attribute change
    if (name === "data-reset") {
      animateQuotaReset(el, oldVal || "", val || "");
      return;
    }
    // M20 / M25: aria-pressed
    if (name === "aria-pressed") {
      if (val === "true" && matches(el, ".r14-board nav button[data-tab]")) {
        animateTaskTabSwitch(el);
      } else if (matches(el, '.r14-board button[data-op="multi"]')) {
        var b = closest(el, ".r14-board");
        if (b) animateMultiSelect(b, val === "true");
      } else if (val === "true" && matches(el, ".r132-choice button")) {
        animateQuotaDetail(closest(el, ".r132-chart,.r13-detail") || el);
      } else if (matches(el, ".r143-settings button,#r143-motion-settings button")) {
        animateSettingsTransition(el);
      }
      return;
    }
    // M28: Switch toggle
    if (name === "aria-checked" && matches(el, '[data-slot="switch"],[role="switch"]')) {
      animateSwitch(el, val === "true");
      return;
    }
    // M33: Subagent data-kind or explicit data-r143-subagent
    if (name === "data-kind" && matches(el, ".r14-tree-node [data-kind]")) {
      var tNode = closest(el, ".r14-tree-node");
      if (tNode) {
        if (val === "ok") completeSubagent(tNode);
        else if (val === "wait") startSubagentBreath(tNode);
      }
      return;
    }
    if (name === "data-r143-subagent") {
      if (val === "running") {
        state.subagentStates.set(el, "running");
        startSubagentBreath(el);
      } else if (oldVal === "running" && (val === "done" || val === "completed")) {
        completeSubagent(el);
      }
      return;
    }
    // M34: Error / invalid
    if ((name === "aria-invalid" && val === "true") || (name === "data-invalid" && val !== null && val !== "false")) {
      animateError(el);
      return;
    }
    // M35: Copy confirmation
    if (name === "data-copied" && val === "true") {
      animateCopySuccess(el);
      return;
    }
    // M36: Settings sidebar/tab panel visibility
    if (name === "hidden" && val === null && matches(el, "#r143-motion-settings,.r143-settings,[role=\"tabpanel\"]")) {
      animateSettingsTransition(el);
    }
  }

  function startMainObserver() {
    if (typeof win.MutationObserver !== "function" || !doc.body) return;
    if (state.mainObserver) return;
    var obs = new win.MutationObserver(function (records) {
      if (state.disposed) return;
      var counters = { sidebarAdded: 0, treeAdded: 0 };
      for (var i = 0; i < records.length; i++) {
        var rec = records[i];
        if (rec.type === "attributes") {
          if (rec.attributeName === "style" && !matches(rec.target,".t3cq-fill,.t3qd-fill")) continue;
          handleAttributeChange(rec.target, rec.attributeName, rec.oldValue);
        } else if (rec.type === "childList") {
          if (isInStream(rec.target) || isInternal(rec.target)) continue;
          var added = rec.addedNodes || [];
          for (var a = 0; a < added.length; a++) {
            handleAddedNode(added[a], counters);
          }
          var removed = rec.removedNodes || [];
          for (var rm = 0; rm < removed.length; rm++) {
            handleRemovedNode(removed[rm]);
          }
        }
      }
    });
    try {
      obs.observe(doc.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeOldValue: true,
        // Intentionally NO characterData at document scope so streaming chat text is never observed.
        characterData: false,
        attributeFilter: [
          "aria-current",
          "aria-expanded",
          "aria-pressed",
          "aria-checked",
          "aria-busy",
          "aria-invalid",
          "data-invalid",
          "data-open",
          "data-active",
          "data-low",
          "data-health",
          "data-state",
          "data-sidebar-section",
          "data-sidebar-state",
          "data-kind",
          "data-copied",
          "data-reset",
          "data-r143-subagent",
          "open",
          "style",
          "hidden"
        ]
      });
      state.mainObserver = obs;
    } catch (_) {}
  }

  // ---- Event binding ----
  function onCustomMotion(e) {
    if (state.disposed || !e || !e.detail) return;
    var kind = e.detail.kind;
    var el = e.detail.element;
    if (!isElement(el)) return;
    if (kind === "transfer") animateAccountSwitch(el,e.detail.source);
    else if (kind === "handoff") animateHandoff(el);
    else if (kind === "settle") animateSettleNoScroll(el);
    else if (kind === "undo") animateUndo(el);
  }

  function onPointerDown(e) {
    if (state.disposed) return;
    if (e && typeof e.button === "number" && e.button !== 0) return;
    var btn = closest(e && e.target, BUTTON_SELECTOR);
    if (btn) pressDown(btn);
  }

  function onPointerUp() {
    if (state.disposed) return;
    if (state.pressedEl) pressUp();
  }

  function onDragStart() {
    state.dragging = true;
    pressUp();
  }

  function onDragEnd() {
    state.dragging = false;
  }

  function onInput(e) {
    if (state.disposed || (e && e.isComposing)) return;
    var t = e && e.target;
    if (matches(t, ".r14-query")) {
      var now = Date.now();
      if (now - state.lastQueryAt < 90) return;
      state.lastQueryAt = now;
      var board = closest(t, ".r14-board");
      if (board) {
        requestTrackedFrame(function () {
          animateSearchResults(board);
        });
      }
    }
  }

  function onClick(e) {
    if (state.disposed) return;
    var t = e && e.target;
    if (!isElement(t)) return;
    var copyBtn = closest(t, COPY_SELECTOR);
    if (copyBtn) {
      // Only confirm copy feedback if already marked copied or label explicitly indicates copy action.
      if (copyBtn.getAttribute("data-copied") === "true" || /已复制|Copied/i.test(copyBtn.textContent || "")) {
        animateCopySuccess(copyBtn);
      }
    }
    var undoBtn = closest(t, '[data-slot="toast-action"]');
    if (undoBtn && /撤销|Undo/i.test(undoBtn.textContent || "")) {
      var toast = closest(undoBtn, '[data-slot="toast-popup"]') || undoBtn;
      animateUndo(toast);
    }
  }

  function onKeyDown(e) {
    if (state.disposed || !e || e.isComposing) return;
    if (e.key === "Enter" || e.key === " ") {
      var btn = closest(e.target, BUTTON_SELECTOR);
      if (btn && !matches(btn, "input,textarea,select")) {
        pressDown(btn);
        var held = state.pressAnim;
        setTrackedTimer(function(){ if (held === state.pressAnim) pressUp(); }, scaleDur(90) || 60);
      }
    }
  }

  function onVisibilityChange() {
    state.hidden = !!doc.hidden;
    syncRootAttributes();
    if (isPaused()) {
      cancelAllAnims();
    } else {
      syncAllSubagents();
    }
  }

  function onReducedMotionChange(e) {
    state.systemReduced = !!(e && e.matches);
    syncRootAttributes();
    if (isReducedActive()) {
      cancelAllAnims();
      removeTabBar();
    } else {
      syncAllSubagents();
    }
  }

  function applyPrefs(next, persist) {
    var normalized = normalizePrefs(next);
    var changed = JSON.stringify(normalized) !== JSON.stringify(state.prefs);
    if (changed) cancelAllAnims();
    state.prefs = normalized;
    if (persist) writeStoredPrefs(state.prefs);
    syncRootAttributes();
    if (effectiveLevel() === "off") {
      cancelAllAnims();
      removeTabBar();
    } else {
      syncAllSubagents();
    }
    var badge = qs(doc, "#r143-motion-settings .r143-status-badge");
    if (changed && badge && state.prefs.enabled && state.prefs.level !== "off") {
      animateSettingsTransition(badge);
    }
    return getPrefs();
  }

  function getPrefs() {
    var p = state.prefs;
    return {
      enabled: p.enabled,
      level: p.level,
      speed: p.speed,
      categories: {
        sidebar: p.categories.sidebar,
        quota: p.categories.quota,
        tasks: p.categories.tasks,
        controls: p.categories.controls,
        status: p.categories.status,
        feedback: p.categories.feedback,
        handoff: p.categories.handoff
      },
      respectReducedMotion: p.respectReducedMotion,
      pauseWhenHidden: p.pauseWhenHidden
    };
  }

  function onPrefsEvent(e) {
    if (state.disposed || !e || !e.detail) return;
    applyPrefs(e.detail, false);
  }

  function onStorage(e) {
    if (state.disposed) return;
    if (e && e.key && e.key !== STORAGE_KEY) return;
    applyPrefs(readStoredPrefs(), false);
  }

  function dispose() {
    if (state.disposed) return;
    state.disposed = true;
    cancelAllAnims();
    removeTabBar();
    var timerList = Array.from(state.timers);
    state.timers.clear();
    for (var i = 0; i < timerList.length; i++) win.clearTimeout(timerList[i]);
    var rafList = Array.from(state.rafs);
    state.rafs.clear();
    for (var j = 0; j < rafList.length; j++) {
      if (typeof win.cancelAnimationFrame === "function") win.cancelAnimationFrame(rafList[j]);
    }
    if (state.mainObserver) {
      try {
        state.mainObserver.disconnect();
      } catch (_) {}
      state.mainObserver = null;
    }
    var obsKeys = Array.from(state.scopedObservers.keys());
    for (var k = 0; k < obsKeys.length; k++) {
      try {
        state.scopedObservers.get(obsKeys[k]).disconnect();
      } catch (_) {}
    }
    state.scopedObservers.clear();
    for (var l = 0; l < state.listeners.length; l++) {
      var rec = state.listeners[l];
      try {
        rec[0].removeEventListener(rec[1], rec[2], rec[3]);
      } catch (_) {}
    }
    state.listeners.length = 0;
    if (state.mql) {
      try {
        if (typeof state.mql.removeEventListener === "function") {
          state.mql.removeEventListener("change", onReducedMotionChange);
        } else if (typeof state.mql.removeListener === "function") {
          state.mql.removeListener(onReducedMotionChange);
        }
      } catch (_) {}
      state.mql = null;
    }
    removeRootAttributes();
    if (g[SLOT] === api) delete g[SLOT];
    if (win.__t3R143Motion === api) delete win.__t3R143Motion;
  }

  // Initialize matchMedia
  if (typeof win.matchMedia === "function") {
    try {
      state.mql = win.matchMedia("(prefers-reduced-motion: reduce)");
      state.systemReduced = !!state.mql.matches;
      if (typeof state.mql.addEventListener === "function") {
        state.mql.addEventListener("change", onReducedMotionChange);
      } else if (typeof state.mql.addListener === "function") {
        state.mql.addListener(onReducedMotionChange);
      }
    } catch (_) {}
  }

  syncRootAttributes();
  addListener(win, EVENT_MOTION, onCustomMotion);
  addListener(win, EVENT_PREFS, onPrefsEvent);
  addListener(win, "storage", onStorage);
  addListener(doc, "pointerdown", onPointerDown, { passive: true });
  addListener(doc, "pointerup", onPointerUp, { passive: true });
  addListener(doc, "pointercancel", onPointerUp, { passive: true });
  addListener(win, "blur", onPointerUp);
  addListener(doc, "dragstart", onDragStart, { passive: true });
  addListener(doc, "dragend", onDragEnd, { passive: true });
  addListener(doc, "drop", onDragEnd, { passive: true });
  addListener(doc, "input", onInput, { passive: true });
  addListener(doc, "click", onClick, { passive: true });
  addListener(doc, "keydown", onKeyDown, { passive: true });
  addListener(doc, "visibilitychange", onVisibilityChange);

  seedExistingElements();
  startMainObserver();
  setTrackedTimer(function () {
    state.hydrated = true;
  }, 60);

  var api = {
    __r143Active: true,
    version: "14.3.0",
    storageKey: STORAGE_KEY,
    defaults: cloneDefaults,
    getPrefs: getPrefs,
    setPrefs: function (patch) {
      var merged = getPrefs();
      if (patch && typeof patch === "object") {
        if (typeof patch.enabled === "boolean") merged.enabled = patch.enabled;
        if (LEVELS.indexOf(patch.level) !== -1) merged.level = patch.level;
        if (SPEEDS.indexOf(Number(patch.speed)) !== -1) merged.speed = Number(patch.speed);
        if (typeof patch.respectReducedMotion === "boolean") {
          merged.respectReducedMotion = patch.respectReducedMotion;
        }
        if (typeof patch.pauseWhenHidden === "boolean") {
          merged.pauseWhenHidden = patch.pauseWhenHidden;
        }
        if (patch.categories && typeof patch.categories === "object") {
          for (var i = 0; i < CATEGORY_KEYS.length; i++) {
            var ck = CATEGORY_KEYS[i];
            if (typeof patch.categories[ck] === "boolean") {
              merged.categories[ck] = patch.categories[ck];
            }
          }
        }
      }
      return applyPrefs(merged, true);
    },
    resetPrefs: function () {
      return applyPrefs(cloneDefaults(), true);
    },
    effectiveLevel: effectiveLevel,
    trigger: function (kind, el) {
      if (kind === "transfer") animateAccountSwitch(el);
    else if (kind === "handoff") animateHandoff(el);
      else if (kind === "settle") animateSettleNoScroll(el);
      else if (kind === "undo") animateUndo(el);
      else if (kind === "copy") animateCopySuccess(el);
      else if (kind === "error") animateError(el);
      else if (kind === "settings") animateSettingsTransition(el);
    },
    flushHydration: function () {
      state.hydrated = true;
    },
    activeCount: function () {
      return state.activeAnims.size;
    },
    stats: function () {
      return {
        disposed: state.disposed,
        hydrated: state.hydrated,
        effectiveLevel: effectiveLevel(),
        activeAnims: state.activeAnims.size,
        scopedObservers: state.scopedObservers.size,
        hasMainObserver: !!state.mainObserver,
        listeners: state.listeners.length,
        timers: state.timers.size,
        events: Object.assign({}, state.eventCounts),
        log: state.motionLog.slice()
      };
    },
    dispose: dispose
  };

  g[SLOT] = api;
  win.__t3R143Motion = api;
  return api;
})();
/*R143_MOTION_END*/
