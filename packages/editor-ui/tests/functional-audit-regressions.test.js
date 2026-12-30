"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const composeStateSource = require("./helpers/compose-state-source.cjs");
const composeAppSource = require("./helpers/compose-app-source.cjs");
const MapCore = require("../../map-core");

const ROOT = path.resolve(__dirname, "../../..");

function createTinyElement(tag = "div") {
  const listeners = new Map();
  const children = [];
  const el = {
    tagName: String(tag).toUpperCase(),
    className: "",
    id: "",
    style: {},
    dataset: {},
    attributes: {},
    children,
    value: "",
    textContent: "",
    innerHTML: "",
    checked: false,
    disabled: false,
    hidden: false,
    files: [],
    classList: {
      add() {},
      remove() {},
      toggle() {},
      contains() {
        return false;
      },
    },
    setAttribute(k, v) {
      el.attributes[k] = String(v);
    },
    getAttribute(k) {
      return el.attributes[k] ?? null;
    },
    append(...items) {
      children.push(...items);
    },
    appendChild(item) {
      children.push(item);
      return item;
    },
    replaceChildren(...items) {
      children.length = 0;
      children.push(...items);
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatchEvent(event) {
      for (const fn of listeners.get(event.type) || []) fn(event);
    },
    querySelectorAll() {
      return [];
    },
    querySelector() {
      return createTinyElement("div");
    },
    closest() {
      return null;
    },
    focus() {},
    setPointerCapture() {},
    hasPointerCapture() {
      return false;
    },
    releasePointerCapture() {},
    getClientRects() {
      return [{ width: 10, height: 10 }];
    },
    _listeners: listeners,
  };
  return el;
}

test("Android state machine matches desktop continuation insertion order on left branches", () => {
  const source = composeStateSource("android");
  const WorkCore = require("../work-core.js");
  const SourceCore = require("../../../apps/desktop-shared/editor/source-lens-core.js");
  const colors = ["#6366f1", "#38bdf8", "#f43f5e", "#10b981"];
  const State = new Function(
    "NeuroMapCore",
    "NeuroMapSourceCore",
    "NeuroMapWorkCore",
    "ColorUtils",
    "HARMONIC_PALETTE",
    source + "\nreturn MindMapStateMachine;",
  )(MapCore, SourceCore, WorkCore, { lighten: (hex) => hex }, colors);

  // Continuation enabled: left children append and left siblings insert after refNode.
  const cont = new State();
  cont.root = {
    id: "r",
    text: "Root",
    side: "root",
    layoutDistribution: { enabled: true },
    children: [
      {
        id: "p",
        text: "Left Primary",
        parentId: "r",
        side: "left",
        children: [{ id: "c1", text: "First", parentId: "p", side: "left", children: [] }],
      },
    ],
  };
  const addedChild = cont.addChildNode("p", null, "Second");
  assert.deepEqual(
    cont.root.children[0].children.map((n) => n.id),
    ["c1", addedChild.id],
  );
  const addedSibling = cont.addSiblingNode("c1", null, false);
  assert.deepEqual(
    cont.root.children[0].children.map((n) => n.id),
    ["c1", addedSibling.id, addedChild.id],
  );

  // Legacy continuation disabled: keeps historical unshift/before behavior on left branches.
  const legacy = new State();
  legacy.root = {
    id: "r",
    text: "Root",
    side: "root",
    children: [
      {
        id: "p",
        text: "Left Primary",
        parentId: "r",
        side: "left",
        children: [{ id: "c1", text: "First", parentId: "p", side: "left", children: [] }],
      },
    ],
  };
  const legacyChild = legacy.addChildNode("p", null, "Second");
  assert.deepEqual(
    legacy.root.children[0].children.map((n) => n.id),
    [legacyChild.id, "c1"],
  );
});

test("Android persistWorkspace clears any pending debounced autosave timer", () => {
  const persistSrc = fs.readFileSync(
    path.join(ROOT, "apps/android/editor/app-persist.js"),
    "utf8",
  );
  let clearedTimerId = null;
  let wrote = false;
  const ctx = {
    saveTimer: 777,
    tabs: [
      {
        id: "t1",
        title: "Mappa",
        state: {
          root: { id: "r", text: "Mappa", side: "root", children: [] },
          images: [],
          relationships: [],
          thresholdY: 50,
          balanceBias: 50,
          compactness: 100,
          branchGapX: 150,
          rootBranchGap: 14,
          strokeScale: 1,
          typographyPreset: "uniform",
          typographyScale: 1,
          branchStyle: "neon",
          defaultLabelWrapChars: 18,
          isDirty: false,
        },
        camera: null,
      },
    ],
    activeTabId: "t1",
    studyCards: [],
    learningAttempts: [],
    learningPlans: [],
    saveActiveTabSnapshot() {},
    showToast() {},
  };
  const fn = new Function(
    "clearTimeout",
    "localStorage",
    "window",
    "document",
    "globalThis",
    "nmClampRootBranchGap",
    "class PersistHost {\n" + persistSrc + "\n}\nreturn PersistHost.prototype.persistWorkspace;",
  )(
    (id) => {
      clearedTimerId = id;
    },
    {
      setItem() {
        wrote = true;
      },
    },
    {},
    { getElementById: () => ({ value: "" }) },
    {},
    (v) => v ?? 14,
  );
  const ok = fn.call(ctx);
  assert.equal(ok, true);
  assert.equal(wrote, true);
  assert.equal(clearedTimerId, 777);
  assert.equal(ctx.saveTimer, null);
});

test("Android exportSVG guards missing rootMetrics instead of throwing", () => {
  const ioSrc = fs.readFileSync(path.join(ROOT, "apps/android/editor/io.js"), "utf8");
  const MindMapIOManager = new Function(
    "NeuroMapGraphics",
    "NeuroMapCore",
    "Blob",
    "TextEncoder",
    "globalThis",
    "window",
    "document",
    ioSrc + "\nreturn MindMapIOManager;",
  )(
    {
      bounds: () => ({ minX: 0, minY: 0, width: 100, height: 80 }),
      background: () => "#ffffff",
      light: () => true,
      ribbonPath: () => "",
      svgLayers: () => ({ boundaries: "", summaries: "", relationships: "", markers: "" }),
    },
    MapCore,
    Blob,
    TextEncoder,
    {},
    {},
    {},
  );
  const io = new MindMapIOManager({
    state: {
      root: { id: "r", text: "Root", side: "root", children: [] },
      images: [],
      relationships: [],
      branchStyle: "neon",
      strokeScale: 1,
    },
    layout: {
      getLayout: () => null,
    },
    renderer: {
      resolveImageWorldRect: () => null,
    },
  });
  const result = io.exportSVG({ captureOnly: true });
  const svg = new TextDecoder().decode(result.data);
  assert.match(svg, /<linearGradient id="nodeRootGradient" x1="0%" y1="0%" x2="100%" y2="100%">/);
});

test("Desktop OCR per-page import pre-sets balanced layout before importHierarchy and enforces MAX_TABS", () => {
  const ocrSrc = fs.readFileSync(
    path.join(ROOT, "apps/desktop-shared/editor/ocr-ui.js"),
    "utf8",
  );
  const head = createTinyElement("head");
  const body = createTinyElement("body");
  const byId = new Map();
  const createEl = (tag) => {
    const el = createTinyElement(tag);
    el.querySelectorAll = () => [];
    el.querySelector = () => createEl("div");
    return el;
  };
  const doc = {
    head,
    body,
    documentElement: { lang: "it" },
    readyState: "loading",
    createElement: createEl,
    createElementNS: (_ns, tag) => createEl(tag),
    getElementById: (id) => {
      if (!byId.has(id)) byId.set(id, createEl("div"));
      return byId.get(id);
    },
    addEventListener() {},
  };
  const menu = createEl("div");
  menu.id = "dropdown-file";
  byId.set("dropdown-file", menu);
  const importBeforeCommit = [];
  const sandbox = {
    document: doc,
    window: null,
    GlaukaMobile: false,
    GlaukaNativeOpen: { MAX_TABS: 3 },
    NeuroMapOCRCore: {
      suggestedTitle: (_t, page) => "Page " + page,
      outline: (rows, src) => ({
        text: src?.fileName || "Map",
        children: rows.map((r) => ({ text: r.title || "Page", children: [] })),
      }),
    },
    NeuroMapOCRQuality: { evaluate: () => ({ score: 100 }) },
    NeuroMapOCRStructure: { children: () => [] },
    addEventListener() {},
    removeEventListener() {},
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.runInNewContext(ocrSrc, sandbox);

  const importedSnapshots = [];
  const app = {
    tabs: [{ id: "t0" }, { id: "t1" }],
    activeTabId: "t0",
    state: { root: { id: "r0", text: "Current", children: [] } },
    importHierarchy(rootNode) {
      importedSnapshots.push({
        layoutMode: rootNode.layoutMode,
        layoutBalanceMode: rootNode.layoutBalanceMode,
        enabled: rootNode.layoutDistribution?.enabled,
      });
      if (this.tabs.length >= sandbox.GlaukaNativeOpen.MAX_TABS) {
        throw new Error("Troppe schede aperte");
      }
      const id = "t" + this.tabs.length;
      this.tabs.push({ id, title: rootNode.text, state: { root: rootNode } });
      this.activeTabId = id;
    },
  };
  sandbox.neuroMapApp = app;
  sandbox.NeuroMapOCRUI.mount(app);

  // Verify the source contains pre-set layoutMode before importHierarchy and MAX_TABS guard before loop.
  const fnIdx = ocrSrc.indexOf("function createBalancedTab(rootNode)");
  const fnSlice = ocrSrc.slice(fnIdx, fnIdx + 420);
  assert.ok(
    fnSlice.indexOf("rootNode.layoutMode='balanced'") <
      fnSlice.indexOf("app.importHierarchy(rootNode"),
    "createBalancedTab must set balanced layout before importHierarchy so every tab in per-page starts balanced",
  );
  const perPageSlice = ocrSrc.slice(
    ocrSrc.indexOf("if(destMode==='per-page')"),
    ocrSrc.indexOf("for(const pr of pageRoots)createBalancedTab"),
  );
  assert.match(perPageSlice, /GlaukaNativeOpen\?\.MAX_TABS/);
  assert.equal(typeof app._nmOCR.open, "function");
  assert.equal(importBeforeCommit.length, 0);
});

test("Desktop & Android stationary dwell reset hoverSince when pointer moves >6px within same node", async () => {
  for (const platform of ["desktop-shared", "android"]) {
    const file = path.join(ROOT, "apps", platform, "editor/study-interactions.js");
    const src = fs.readFileSync(file, "utf8");
    const start = src.indexOf("const canvas=this.canvas;");
    const end = src.indexOf("$v5('flash-filter').replaceChildren");
    assert.ok(start >= 0 && end > start, `Expected drag listener slice in ${platform}/study-interactions.js`);
    const slice = src.slice(start, end);
    const canvas = createTinyElement("canvas");
    const doc = { addEventListener() {} };
    const app = {
      canvas,
      tabs: [],
      activeTabId: "t1",
      renderer: {},
      state: { root: { id: "root", side: "root", children: [] }, selectedNodeIds: ["n1"] },
      relationshipSourceId: null,
      findHit: () => ({ type: "node", item: { id: "n2", side: "right" } }),
      v5RelationHit: () => null,
      nm612ResolveDrop: (_id, _x, _y, opts) => ({ kind: opts.childIntent ? "child" : "place", childIntent: opts.childIntent }),
      nm612DropIndicator() {},
      v5DragVisual() {},
      v5DragVisualClear() {},
      nmDragCommit: () => false,
      hideMenus() {},
      closeEditor() {},
      selectNode() {},
      requestRender() {},
    };
    const installer = new Function(
      "document",
      "$v5",
      "NeuroMapDrag",
      "return function() {\nconst recall = null;\n" + slice + "\n};",
    )(
      doc,
      () => createTinyElement("div"),
      { dragIds: () => ["n1"], dragAnchor: () => "n1" },
    );
    installer.call(app);

    const noop = () => {};
    canvas.dispatchEvent({ type: "pointerdown", pointerId: 1, button: 0, clientX: 100, clientY: 100, preventDefault: noop, stopImmediatePropagation: noop });
    canvas.dispatchEvent({ type: "pointermove", pointerId: 1, clientX: 120, clientY: 100, preventDefault: noop, stopImmediatePropagation: noop });
    const firstHoverSince = app._v5Candidate.hoverSince;
    await new Promise((r) => setTimeout(r, 15));
    // Sub-threshold wiggle (<=6px) preserves hoverSince so stationary dwell completes.
    canvas.dispatchEvent({ type: "pointermove", pointerId: 1, clientX: 123, clientY: 102, preventDefault: noop, stopImmediatePropagation: noop });
    assert.equal(app._v5Candidate.hoverSince, firstHoverSince, `${platform}: jitter <=6px should keep hoverSince`);
    // Active motion (>6px) across the same node must reset hoverSince.
    canvas.dispatchEvent({ type: "pointermove", pointerId: 1, clientX: 135, clientY: 100, preventDefault: noop, stopImmediatePropagation: noop });
    assert.ok(app._v5Candidate.hoverSince > firstHoverSince, `${platform}: >6px motion must reset hoverSince`);
  }
});

test("Android mobile-next keeps filename container for single Markdown, splits batch Markdown, and keeps batch TXT direct", async () => {
  const mobileNextSrc = fs.readFileSync(
    path.join(ROOT, "apps/android/native/app/src/main/assets/assets/mobile-next.js"),
    "utf8",
  );
  let loadHandler = null;
  let originalCalls = [];
  let previewCalls = [];
  let modalOpened = false;
  const app = {
    showToast() {},
    closeEditor() {},
    importHierarchy(root) {
      return root ? 1 : 0;
    },
    importHierarchyPreview(root) {
      previewCalls.push(root.text);
      return Promise.resolve(1);
    },
    renderTabBar() {},
    scheduleSave() {},
    hideMenus() {},
    async importFile(file) {
      originalCalls.push(file.name);
      return 2;
    },
  };
  const win = {
    neuroMapApp: app,
    GlaukaAppReady: Promise.resolve(),
    NeuroMapSmartImport: {
      RANGES: [60, 125],
      parse: (text, title) => ({ text: title, children: [{ text: text.slice(0, 20), children: [] }] }),
      paginate: (root) => ({ pages: [{ root }], originalSources: 1 }),
    },
    NeuroMapCore: MapCore,
    NeuroMapExportCore: {
      parseTxtBatch: (text) => (text.includes("NEUROMAP-TXT-MULTI") ? [{ text: "A", children: [] }] : null),
    },
    NeuroMapAndroidEditor: {
      preview: async () => {
        modalOpened = true;
        return null;
      },
      renderPreview() {},
    },
    addEventListener(type, fn) {
      if (type === "DOMContentLoaded") loadHandler = fn;
    },
  };
  win.window = win;
  const doc = {
    body: createTinyElement("body"),
    createElement: (tag) => createTinyElement(tag),
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
  };
  vm.runInNewContext(mobileNextSrc, {
    window: win,
    document: doc,
    localStorage: { getItem: () => null, setItem() {} },
    requestAnimationFrame: (cb) => cb(),
    setTimeout,
    clearTimeout,
    console,
    innerWidth: 390,
    innerHeight: 844,
  });
  await loadHandler();

  const makeFile = (content, name) => ({
    name,
    size: content.length,
    async text() {
      return content;
    },
  });

  // 1) Single Markdown document -> falls through to importText preview flow (preserves filename container).
  await app.importFile(makeFile("# QA Title\n\n## Branch A\n\n- Leaf 1\n", "roundtrip.md"));
  // 2) Clean Markdown batch (<=125 nodes per map) -> imports each document directly without modal wrap.
  await app.importFile(makeFile("# One\n- A\n\n---\n\n# Two\n- B\n", "batch.md"));
  // 3) Batch TXT separated by --- -> delegates to originalImport directly.
  await app.importFile(makeFile("One\n  Child\n\n---\n\nTwo\n", "qa-multiple.txt"));
  // 4) Unstructured prose TXT -> falls through to importText preview flow.
  await app.importFile(makeFile("Freeform plain paragraph notes without headers", "notes.txt"));

  assert.deepEqual(originalCalls, ["qa-multiple.txt"]);
  assert.equal(modalOpened, true);
  assert.deepEqual(previewCalls, []);

  // 5) Oversized batch Markdown (>125 nodes) -> keeps Android safe pagination preview.
  const manyBullets = "# Big Map\n" + Array.from({ length: 130 }, (_, i) => `- Topic ${i}`).join("\n") + "\n\n---\n\n# Small\n- X\n";
  await app.importFile(makeFile(manyBullets, "huge.md"));
  assert.deepEqual(previewCalls, ["Big Map"]);
});

test("Settings Center wrap preset options all stay within core <=60 char validation limit", () => {
  const src = fs.readFileSync(path.join(ROOT, "packages/editor-ui/settings-center.js"), "utf8");
  const blockStart = src.indexOf('choice("gl-settings-wrap-chars"');
  assert.ok(blockStart >= 0, "Expected gl-settings-wrap-chars control in settings-center.js");
  const slice = src.slice(blockStart, blockStart + 500);
  assert.equal(slice.includes('"64"'), false, 'Invalid "64" wrap option must not be offered');
  assert.match(slice, /\["60",\s*"Esteso \(60 caratteri\)"/);
  const values = Array.from(slice.matchAll(/\["(\d+)"/g), (m) => Number(m[1]));
  assert.ok(values.length >= 4);
  for (const v of values) {
    assert.ok(v === 0 || (v >= 8 && v <= 60), `Wrap option ${v} must satisfy 0 or 8..60`);
  }
});

test("Prisma and Minimal light skins define semantic contrast variables and replace dark-only inline colors", () => {
  const skinsSrc = fs.readFileSync(path.join(ROOT, "packages/editor-ui/workspace-skins.js"), "utf8");
  for (const skin of ["prisma", "minimal"]) {
    const start = skinsSrc.indexOf(`[data-nm-skin="${skin}"]`);
    assert.ok(start >= 0, `Missing ${skin} block`);
    const block = skinsSrc.slice(start, skinsSrc.indexOf("}", start));
    assert.match(block, /--nm-skin-danger:#[0-9a-f]{6}/i);
    assert.match(block, /--nm-skin-accent-text:#[0-9a-f]{6}/i);
    assert.match(block, /--nm-skin-warn:#[0-9a-f]{6}/i);
    assert.match(block, /--nm-skin-success:#[0-9a-f]{6}/i);
  }
  const htmlSrc = fs.readFileSync(path.join(ROOT, "apps/desktop-shared/src/resources/index.html"), "utf8");
  assert.equal(htmlSrc.includes('id="status-selected-node" style="color:#fff;"'), false);
  assert.equal(htmlSrc.includes('fill="#172139"'), false);
  assert.equal(htmlSrc.includes('id="menu-close-tab" class="dropdown-item" style="color:#fda4af;"'), false);
  assert.equal(htmlSrc.includes('id="menu-close-all-tabs" class="dropdown-item" style="color:#fda4af;"'), false);
  assert.equal(htmlSrc.includes('id="menu-delete-node" class="dropdown-item" style="color:#fda4af;"'), false);
});
