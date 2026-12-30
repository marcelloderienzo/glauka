'use strict';
require('../../../apps/desktop-shared/editor/stack-safe-json.js');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const Learning = require('../../../apps/desktop-shared/editor/learn-core.js');
const Adaptive = require('../../../apps/desktop-shared/editor/learn-adaptive-core.js');
const Atlas = require('../../../apps/desktop-shared/editor/atlas-library-core.js');
const Knowledge = require('../../../apps/desktop-shared/editor/knowledge-core.js');
const composeAppSource = require('./helpers/compose-app-source.cjs');

const ROOT = path.resolve(__dirname, '../../..');
const EDITOR = path.join(ROOT, 'apps/desktop-shared/editor');

function createBatchHarness({ askQueue = [], emptyPlaceholder = true } = {}) {
  const saveRequests = [];
  const prompts = [];
  const storage = new Map();
  let nextId = 0;
  const copy = x => JSON.parse(JSON.stringify(x));

  const makeElement = tag => ({
    tagName: tag.toUpperCase(),
    className: '',
    title: '',
    textContent: '',
    type: '',
    draggable: false,
    dataset: {},
    style: {},
    children: [],
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    setAttribute() {},
    getAttribute() { return ''; },
    append(...els) { this.children.push(...els); },
    appendChild(el) { this.children.push(el); return el; },
    replaceChildren(...els) { this.children = [...els]; },
    addEventListener() {},
  });
  const tabsHost = makeElement('div');
  const document = {
    readyState: 'complete',
    documentElement: { lang: 'it' },
    createElement: makeElement,
    getElementById(id) {
      if (id === 'tabs-list') return tabsHost;
      if (id === 'inline-editor-input') return { value: '' };
      return null;
    },
    querySelectorAll() { return []; },
    addEventListener() {},
  };

  const window = {
    neuromapDesktop: {
      async saveProject(req) {
        saveRequests.push(req);
        const dest = (!req.saveAs && req.filePath)
          ? req.filePath
          : ('/Users/test/' + (req.filename || 'Glauka-mappe.gk'));
        return {
          cancelled: false,
          path: dest,
          name: path.posix.basename(dest.replace(/\\/g, '/')),
        };
      },
    },
    addEventListener() {},
  };

  const context = {
    window,
    globalThis: null,
    document,
    localStorage: {
      getItem(k) { return storage.has(k) ? storage.get(k) : null; },
      setItem(k, v) { storage.set(k, String(v)); },
      removeItem(k) { storage.delete(k); },
    },
    console,
    setTimeout,
    clearTimeout,
    TextDecoder,
    TextEncoder,
    File: globalThis.File,
    Blob: globalThis.Blob,
    NeuroMapSafeJSON: globalThis.NeuroMapSafeJSON,
    NeuroMapLearningCore: Learning,
    NeuroMapAdaptiveCore: Adaptive,
    NeuroMapAtlasLibrary: Atlas,
    NeuroMapCore: {
      validateWorkspaceTabs(tabs) { return tabs.length; },
      sanitizeTextStyles() { return []; },
      continuationSettings(x) { return x; },
      decodeMarkdownLabel(x) { return x; },
    },
    NeuroMapKnowledgeCore: Knowledge,
    NeuroMapKnowledgeDB: {
      normalize(k) { return k || { tags: [], fields: {}, dailyKey: '' }; },
    },
    NeuroMapSourceCore: {
      normalizeAll(s) { return Array.isArray(s) ? s : []; },
    },
    GlaukaI18n: {
      pair(it) { return it; },
      translate(t) { return t; },
    },
    HARMONIC_PALETTE: ['#6366f1', '#10b981', '#f59e0b', '#ec4899'],
    NM66_ACTIONS: [],
    nm66ExecuteShortcut() {},
    nm68ClampGap(v) { return Number(v) || 150; },
    nm64PreferredWrap() { return 48; },
    nm64WasCustom() { return false; },
    nm64ApplyWrapPreference() {},
    nmClampRootBranchGap(v) { return Number(v) || 14; },
  };
  context.globalThis = context;
  vm.createContext(context);

  const viewMetaSrc = fs.readFileSync(path.join(EDITOR, 'workspace-view-metadata.js'), 'utf8');
  const appSrc = composeAppSource('desktop-shared')
    .replace('/* @neuromap-app-hit-testing */\n', '')
    .replace('/* @neuromap-app-image-drag */\n', '')
    .replace('/* @neuromap-app-node-mutations */\n', '');
  const stateSrc = `
    class MindMapStateMachine {
      constructor() {
        this.root = null; this.images = []; this.relationships = [];
        this.thresholdY = 500; this.balanceBias = 50; this.compactness = 100;
        this.branchGapX = 150; this.rootBranchGap = 14; this.strokeScale = 1;
        this.activeThemeId = null; this.typographyPreset = 'uniform'; this.typographyScale = 1;
        this.branchStyle = 'neon'; this.defaultLabelWrapChars = 48; this.wrapCustom = false;
        this.undoStack = []; this.redoStack = []; this.isDirty = false;
        this.selectedNodeId = null; this.selectedNodeIds = [];
      }
      generateId(prefix = 'id') { return prefix + '_' + (++${'__genId'} ); }
      initStarterTree(title = 'Nuova Mappa') {
        const id = this.generateId('root');
        this.root = { id, text: title, side: 'root', children: [] };
        this.selectedNodeId = id; this.selectedNodeIds = [id];
      }
      findNode(id, node = this.root) {
        if (!node) return null;
        if (node.id === id) return node;
        for (const c of node.children || []) { const f = this.findNode(id, c); if (f) return f; }
        return null;
      }
      getAllNodes() {
        const out = [];
        const walk = n => { if (!n) return; out.push(n); for (const c of n.children || []) walk(c); };
        walk(this.root);
        return out;
      }
      static cloneTree(x) { return JSON.parse(JSON.stringify(x)); }
      static cloneImages(x) { return JSON.parse(JSON.stringify(x || [])); }
      static cloneRelationships(x) { return JSON.parse(JSON.stringify(x || [])); }
      static linkedMetadata() { return {}; }
    }
  `;
  const savingSrc = fs.readFileSync(path.join(EDITOR, 'saving.js'), 'utf8');
  const tabOrderSrc = fs.readFileSync(path.join(EDITOR, 'layout-tab-order.js'), 'utf8');
  const controlsNativeSrc = fs.readFileSync(path.join(EDITOR, 'desktop-controls-native.js'), 'utf8');

  // Extract only class methods needed without running NeuroMapApp constructor DOM calls
  vm.runInContext(`let __genId = 0;\n` + stateSrc + `\nthis.MindMapStateMachine = MindMapStateMachine;`, context);
  vm.runInContext(viewMetaSrc, context);
  vm.runInContext(`
    class OrganicLayoutEngine {}
    class OrganicCanvasRenderer {
      constructor(c, l, s) { this.state = s; this.camera = { x: 0, y: 0, zoom: 1 }; }
      resize() {}
    }
    class MindMapIOManager {
      constructor(app) { this.app = app; }
      sanitizeFilename(n) { return String(n || 'glauka').toLowerCase().replace(/[^a-z0-9-_]+/gi, '_') || 'glauka'; }
    }
    this.OrganicLayoutEngine = OrganicLayoutEngine;
    this.OrganicCanvasRenderer = OrganicCanvasRenderer;
    this.MindMapIOManager = MindMapIOManager;
  `, context);

  // Stub DOM-heavy methods on NeuroMapApp before running saving/tabOrder/controls slices
  const appClassBodyStart = appSrc.indexOf('class NeuroMapApp');
  assert.ok(appClassBodyStart >= 0);
  vm.runInContext(appSrc.slice(appClassBodyStart) + '\nthis.NeuroMapApp = NeuroMapApp;', context);

  const App = context.NeuroMapApp;
  App.prototype.closeEditor = function () {};
  App.prototype.recalculateAndRender = function () {};
  App.prototype.fitToScreen = function () {};
  App.prototype.scheduleSave = function () {};
  App.prototype.showToast = function () {};
  App.prototype.v5Signature = function (n) { return n?.id || ''; };
  App.prototype.getStudyCardsForTab = function (id) { return copy((this.studyCards || []).filter(c => c.sourceTabId === id)); };
  App.prototype.nmAsk = async function (dialog) {
    prompts.push(dialog);
    return askQueue.length ? askQueue.shift() : 'cancel';
  };

  vm.runInContext(savingSrc + '\nthis.NM614 = NM614;', context);
  vm.runInContext(controlsNativeSrc, context);
  vm.runInContext(tabOrderSrc, context);

  // Construct an app instance without triggering constructor's async readWorkspace
  const app = Object.create(App.prototype);
  app.canvas = { tabIndex: 0 };
  app.state = new context.MindMapStateMachine();
  app.state.initStarterTree('Nuova Mappa');
  app.layout = new context.OrganicLayoutEngine();
  app.renderer = new context.OrganicCanvasRenderer(app.canvas, app.layout, app.state);
  app.io = new context.MindMapIOManager(app);
  app.tabs = [];
  app.activeTabId = null;
  app.studyCards = [];
  app.learningAttempts = [];
  app.learningPlans = [];
  app._workspaceBundle = null;
  app._workspaceBundleDirty = false;
  app._nmAtlasArchive = [];
  app._nmViewWorkspaceArchive = [];
  app.addTab(app.state, app.state.root.text, true);
  app._nmHomePlaceholder = emptyPlaceholder;

  return { app, context, saveRequests, prompts, NM614: context.NM614 };
}

function makeBatchBytes(titles) {
  const tabs = titles.map((text, idx) => ({
    id: 'src_tab_' + (idx + 1),
    title: text,
    schema: 'NeuroMapArchitect-SingleTab-v6',
    root: { id: 'root_' + (idx + 1), text, side: 'root', children: [] },
    images: [],
    relationships: [],
  }));
  const json = JSON.stringify({
    schema: 'NeuroMapArchitect-WorkspaceBatch-v6',
    savedAt: '2026-12-17T10:00:00.000Z',
    activeTabId: tabs[0].id,
    tabs,
  });
  return new TextEncoder().encode(json);
}

test('opening schede mix.glk, adding SCHEDA 6, and pressing Save updates the .glk bundle with all 6 tabs', async () => {
  const h = createBatchHarness();
  const opened = await h.app.v6ImportNative({
    path: '/Users/test/schede mix.glk',
    filename: 'schede mix.glk',
    bytes: makeBatchBytes(['SCHEDA 1', 'SCHEDA 2', 'SCHEDA 3', 'SCHEDA 4', 'SCHEDA 5']),
  }, true);
  assert.equal(opened, true);
  assert.equal(h.app.tabs.length, 5);
  assert.deepEqual({ ...h.app._workspaceBundle }, {
    filePath: '/Users/test/schede mix.glk',
    fileName: 'schede mix.glk',
  });
  assert.equal(h.app._workspaceBundleDirty, false);
  assert.ok(h.app.tabs.every(t => t.batchFile === true && t.filePath === '/Users/test/schede mix.glk'));

  const tab6 = h.app.createNewTab('SCHEDA 6');
  assert.equal(h.app.tabs.length, 6);
  assert.equal(tab6.batchFile, true);
  assert.equal(tab6.filePath, '/Users/test/schede mix.glk');
  assert.equal(h.app._workspaceBundleDirty, true);

  const ok = await h.app.saveActiveTabSafe(false);
  assert.equal(ok, true);
  assert.equal(h.saveRequests.length, 1);
  assert.equal(h.saveRequests[0].filePath, '/Users/test/schede mix.glk');
  assert.equal(h.saveRequests[0].saveAs, false);

  const written = JSON.parse(h.saveRequests[0].json);
  assert.equal(written.schema, 'NeuroMapArchitect-WorkspaceBatch-v6');
  assert.deepEqual(written.tabs.map(t => t.title), [
    'SCHEDA 1', 'SCHEDA 2', 'SCHEDA 3', 'SCHEDA 4', 'SCHEDA 5', 'SCHEDA 6',
  ]);
  assert.equal(h.app._workspaceBundleDirty, false);
  assert.ok(h.app.tabs.every(t => t.state.isDirty === false));
});

test('duplicating, reordering, and removing bundle tabs marks _workspaceBundleDirty and resets when last tab closes', async () => {
  const h = createBatchHarness();
  await h.app.v6ImportNative({
    path: '/Users/test/mix.glk',
    filename: 'mix.glk',
    bytes: makeBatchBytes(['A', 'B']),
  }, true);
  assert.equal(h.app._workspaceBundleDirty, false);

  h.app.duplicateTab();
  assert.equal(h.app.tabs.length, 3);
  assert.equal(h.app._workspaceBundleDirty, true);
  await h.app.saveActiveTabSafe(false);
  assert.equal(h.app._workspaceBundleDirty, false);

  h.app.nm69MoveTab(h.app.tabs[2].id, h.app.tabs[0].id, false);
  assert.equal(h.app._workspaceBundleDirty, true);
  await h.app.saveActiveTabSafe(false);
  assert.equal(h.app._workspaceBundleDirty, false);

  h.app.closeTab(h.app.tabs[2].id);
  assert.equal(h.app.tabs.length, 2);
  assert.equal(h.app._workspaceBundleDirty, true);
  assert.ok(h.app._workspaceBundle);

  h.app.closeTab(h.app.tabs[1].id);
  h.app.closeTab(h.app.tabs[0].id);
  assert.equal(h.app.tabs.length, 1);
  assert.equal(h.app._workspaceBundle, null);
  assert.equal(h.app._workspaceBundleDirty, false);
});

test('saveOne(true) detaches only the active tab as SingleTab-v6 without breaking the .glk bundle', async () => {
  const h = createBatchHarness();
  await h.app.v6ImportNative({
    path: '/Users/test/schede.glk',
    filename: 'schede.glk',
    bytes: makeBatchBytes(['Uno', 'Due', 'Tre']),
  }, true);

  const detachedTab = h.app.tabs[1];
  h.app.activateTab(detachedTab.id);
  const ok = await h.app.saveActiveTabSafe(true);
  assert.equal(ok, true);
  assert.equal(h.saveRequests.length, 1);
  assert.equal(h.saveRequests[0].saveAs, true);

  const single = JSON.parse(h.saveRequests[0].json);
  assert.equal(single.schema, 'NeuroMapArchitect-SingleTab-v6');
  assert.equal(detachedTab.batchFile, false);
  assert.notEqual(detachedTab.filePath, '/Users/test/schede.glk');
  assert.deepEqual({ ...h.app._workspaceBundle }, {
    filePath: '/Users/test/schede.glk',
    fileName: 'schede.glk',
  });
  assert.equal(h.app._workspaceBundleDirty, true);

  // Save remaining bundle tabs: detachedTab is not included
  h.app.activateTab(h.app.tabs[0].id);
  await h.app.saveActiveTabSafe(false);
  const bundleWrite = JSON.parse(h.saveRequests[1].json);
  assert.equal(bundleWrite.schema, 'NeuroMapArchitect-WorkspaceBatch-v6');
  assert.deepEqual(bundleWrite.tabs.map(t => t.title), ['Uno', 'Tre']);
  assert.equal(h.app._workspaceBundleDirty, false);
});

test('saveAllTabs deduplicates a .gk/.glk bundle into one atomic write alongside independent files', async () => {
  const h = createBatchHarness();
  await h.app.v6ImportNative({
    path: '/Users/test/gruppo.glk',
    filename: 'gruppo.glk',
    bytes: makeBatchBytes(['M1', 'M2', 'M3']),
  }, true);

  // Open an independent single .gk file on the side (choose 'append' if prompted? single file doesn't prompt)
  await h.app.v6ImportNative({
    path: '/Users/test/singola.gk',
    filename: 'singola.gk',
    bytes: new TextEncoder().encode(JSON.stringify({
      schema: 'NeuroMapArchitect-SingleTab-v6',
      root: { id: 'solo', text: 'Solo', children: [] },
    })),
  }, true);

  assert.equal(h.app.tabs.length, 4);
  const ok = await h.app.saveAllTabs();
  assert.equal(ok, true);
  assert.equal(h.saveRequests.length, 2);
  const bundleCall = h.saveRequests.find(r => r.filePath === '/Users/test/gruppo.glk');
  const soloCall = h.saveRequests.find(r => r.filePath === '/Users/test/singola.gk');
  assert.ok(bundleCall);
  assert.ok(soloCall);
  assert.equal(JSON.parse(bundleCall.json).schema, 'NeuroMapArchitect-WorkspaceBatch-v6');
  assert.equal(JSON.parse(bundleCall.json).tabs.length, 3);
  assert.equal(JSON.parse(soloCall.json).schema, 'NeuroMapArchitect-SingleTab-v6');
});

test('opening a .glk batch on a populated window prompts and respects append vs replace vs cancel', async () => {
  // Append without linking
  const hAppend = createBatchHarness({ askQueue: ['append'] });
  hAppend.app.tabs[0].filePath = '/Users/test/altro.gk';
  hAppend.app.tabs[0].fileName = 'altro.gk';
  hAppend.app._nmHomePlaceholder = false;
  const okAppend = await hAppend.app.v6ImportNative({
    path: '/Users/test/mix.glk',
    filename: 'mix.glk',
    bytes: makeBatchBytes(['B1', 'B2']),
  }, true);
  assert.equal(okAppend, true);
  assert.equal(hAppend.prompts.length, 1);
  assert.equal(hAppend.app.tabs.length, 3);
  assert.equal(hAppend.app._workspaceBundle, null);

  // Cancel
  const hCancel = createBatchHarness({ askQueue: ['cancel'] });
  hCancel.app.tabs[0].filePath = '/Users/test/altro.gk';
  hCancel.app._nmHomePlaceholder = false;
  const okCancel = await hCancel.app.v6ImportNative({
    path: '/Users/test/mix.glk',
    filename: 'mix.glk',
    bytes: makeBatchBytes(['B1', 'B2']),
  }, true);
  assert.equal(okCancel, false);
  assert.equal(hCancel.app.tabs.length, 1);

  // Replace workspace
  const hReplace = createBatchHarness({ askQueue: ['replace'] });
  hReplace.app.tabs[0].filePath = '/Users/test/altro.gk';
  hReplace.app.tabs[0].state.isDirty = false;
  hReplace.app._nmHomePlaceholder = false;
  const okReplace = await hReplace.app.v6ImportNative({
    path: '/Users/test/mix.glk',
    filename: 'mix.glk',
    bytes: makeBatchBytes(['B1', 'B2']),
  }, true);
  assert.equal(okReplace, true);
  assert.equal(hReplace.app.tabs.length, 2);
  assert.deepEqual({ ...hReplace.app._workspaceBundle }, {
    filePath: '/Users/test/mix.glk',
    fileName: 'mix.glk',
  });
});

test('persistWorkspace and loadAutosave preserve batchFile and _workspaceBundle for both .gk and .glk', async () => {
  const h = createBatchHarness();
  for (const ext of ['glk', 'gk']) {
    const filePath = `/Users/test/archivio.${ext}`;
    const fileName = `archivio.${ext}`;
    const persisted = {
      version: 3,
      activeTabId: 't1',
      workspaceBundle: { filePath, fileName, dirty: true },
      tabs: [
        { id: 't1', title: 'Uno', filePath, fileName, batchFile: true, isDirty: false, root: { id: 'r1', text: 'Uno', children: [] }, images: [], relationships: [] },
        { id: 't2', title: 'Due', filePath, fileName, batchFile: true, isDirty: false, root: { id: 'r2', text: 'Due', children: [] }, images: [], relationships: [] },
      ],
    };
    const loaded = h.app.loadAutosave(JSON.stringify(persisted));
    assert.equal(loaded, true);
    assert.ok(h.app.tabs.every(t => t.batchFile === true && t.filePath === filePath));
    assert.deepEqual({ ...h.app._workspaceBundle }, { filePath, fileName });
    assert.equal(h.app._workspaceBundleDirty, true);
  }
});
