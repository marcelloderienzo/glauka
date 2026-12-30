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

function createCloseAllHarness({ askQueue = [], saveCancelled = false } = {}) {
  const saveRequests = [];
  const prompts = [];
  const releasedImages = [];
  const persistedSnapshots = [];
  let homeOpened = 0;
  const storage = new Map();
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
    documentElement: { lang: 'it', style: {} },
    hidden: false,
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
        if (saveCancelled) return { cancelled: true };
        const dest = (!req.saveAs && req.filePath)
          ? req.filePath
          : ('/Users/test/' + (req.filename || 'Glauka-mappe.glk'));
        return {
          cancelled: false,
          path: dest,
          name: path.posix.basename(dest.replace(/\\/g, '/')),
        };
      },
      async writeWorkspace(json) {
        persistedSnapshots.push(JSON.parse(json));
        return { saved: true };
      },
      async readWorkspace() { return null; },
    },
    NeuroMapHome: {
      open() { homeOpened++; },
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
    NeuroMapKnowledgeCore: Knowledge,
    NeuroMapCore: {
      validateWorkspaceTabs(tabs) { return tabs.length; },
      sanitizeTextStyles() { return []; },
      continuationSettings(x) { return x; },
      decodeMarkdownLabel(x) { return x; },
    },
    NeuroMapKnowledgeDB: {
      normalize(k) { return k || { tags: [], fields: {}, dailyKey: '' }; },
    },
    NeuroMapSourceCore: {
      normalizeAll(s) { return Array.isArray(s) ? s : []; },
    },
    NeuroMapRecovery: {
      validate(doc) {
        if (!doc || !Array.isArray(doc.tabs) || !doc.tabs.length) {
          throw Error('Copia di recupero non valida.');
        }
        return doc;
      },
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
  const writeQueueSrc = fs.readFileSync(path.join(EDITOR, 'workspace-save-queue.js'), 'utf8');
  const lifecycleSrc = fs.readFileSync(path.join(ROOT, 'packages/editor-ui/lifecycle.js'), 'utf8');
  const appSrc = composeAppSource('desktop-shared')
    .replace('/* @neuromap-app-hit-testing */\n', '')
    .replace('/* @neuromap-app-image-drag */\n', '')
    .replace('/* @neuromap-app-node-mutations */\n', '');
  const stateSrc = `
    let __genId = 0;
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
      generateId(prefix = 'id') { return prefix + '_' + (++__genId); }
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
    this.MindMapStateMachine = MindMapStateMachine;
  `;
  const savingSrc = fs.readFileSync(path.join(EDITOR, 'saving.js'), 'utf8');
  const desktopControlsSrc = composeAppSource.composeDesktopControls('desktop-shared');

  vm.runInContext(stateSrc, context);
  vm.runInContext(viewMetaSrc, context);
  vm.runInContext(writeQueueSrc + '\nthis.NeuroMapWorkspaceWriteQueue = NeuroMapWorkspaceWriteQueue;', context);
  vm.runInContext(lifecycleSrc, context);
  vm.runInContext(`
    class OrganicLayoutEngine {}
    class OrganicCanvasRenderer {
      constructor(c, l, s) { this.state = s; this.camera = { x: 0, y: 0, zoom: 1 }; }
      resize() {}
      releaseClosedRasterImages(candidates, retained) {
        this._lastReleased = { candidates: [...candidates], retained: [...retained] };
      }
    }
    class MindMapIOManager {
      constructor(app) { this.app = app; }
      sanitizeFilename(n) { return String(n || 'glauka').toLowerCase().replace(/[^a-z0-9-_]+/gi, '_') || 'glauka'; }
    }
    this.OrganicLayoutEngine = OrganicLayoutEngine;
    this.OrganicCanvasRenderer = OrganicCanvasRenderer;
    this.MindMapIOManager = MindMapIOManager;
  `, context);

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

  vm.runInContext(savingSrc + '\nthis.NM614 = NM614;', context);
  vm.runInContext(desktopControlsSrc, context);
  App.prototype.nmAsk = async function (dialog) {
    prompts.push(dialog);
    return askQueue.length ? askQueue.shift() : 'cancel';
  };
  context.NeuroMapLifecycle.install(App, context.MindMapIOManager);

  const app = Object.create(App.prototype);
  app.canvas = { tabIndex: 0 };
  app.state = new context.MindMapStateMachine();
  app.state.initStarterTree('Nuova Mappa');
  app.layout = new context.OrganicLayoutEngine();
  app.renderer = new context.OrganicCanvasRenderer(app.canvas, app.layout, app.state);
  app.renderer.releaseClosedRasterImages = (candidates, retained) => {
    releasedImages.push({ candidates: [...candidates], retained: [...retained] });
  };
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
  app._nmHomePlaceholder = true;
  context.neuroMapApp = app;

  return {
    app,
    context,
    saveRequests,
    prompts,
    releasedImages,
    persistedSnapshots,
    get homeOpened() { return homeOpened; },
  };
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
  return new TextEncoder().encode(JSON.stringify({
    schema: 'NeuroMapArchitect-WorkspaceBatch-v6',
    savedAt: '2026-12-18T10:00:00.000Z',
    activeTabId: tabs[0].id,
    tabs,
  }));
}

test('closeAllTabs closes clean multi-tab bundle, cleans session data, releases images, and persists 1 clean placeholder', async () => {
  const h = createCloseAllHarness();
  await h.app.v6ImportNative({
    path: '/Users/test/mix.glk',
    filename: 'mix.glk',
    bytes: makeBatchBytes(['Uno', 'Due', 'Tre']),
  }, true);
  assert.equal(h.app.tabs.length, 3);

  h.app.tabs[0].state.images.push({ id: 'img1', src: 'data:image/png;base64,AAA=' });
  h.app.tabs[1].state.undoStack.push({ images: [{ id: 'img2', src: 'data:image/png;base64,BBB=' }] });
  const closedIds = new Set(h.app.tabs.map(t => t.id));
  h.app.studyCards.push(
    { id: 'c1', sourceTabId: h.app.tabs[0].id, question: 'Q', answer: 'A' },
    { id: 'cKeep', sourceTabId: 'external_other_tab', question: 'Keep', answer: 'K' },
  );
  h.app.learningAttempts.push(
    { tabId: h.app.tabs[1].id, nodeId: h.app.tabs[1].state.root.id, itemId: 'i1', format: 'open', correct: true, sourceSignature: 'sig', at: 1730000000000 },
    { tabId: 'external_other_tab', nodeId: 'n', itemId: 'i2', format: 'open', correct: true, sourceSignature: 'sig', at: 1730000000001 },
  );
  h.app.learningPlans.push(
    { tabId: h.app.tabs[2].id, examDate: '2027-01-01', minutesPerDay: 20 },
    { tabId: 'external_other_tab', examDate: '2027-02-01', minutesPerDay: 25 },
  );
  h.app.tabs.forEach(t => { t.state.isDirty = false; });
  h.app._workspaceBundleDirty = false;

  const ok = await h.app.closeAllTabs();
  assert.equal(ok, true);
  assert.equal(h.prompts.length, 0);
  assert.equal(h.app.tabs.length, 1);
  assert.equal(h.app._nmHomePlaceholder, true);
  assert.equal(h.app.tabs[0].state.isDirty, false);
  assert.equal(h.app.tabs[0].filePath, undefined);
  assert.equal(h.app.tabs[0].fileName, undefined);
  assert.equal(h.app._workspaceBundle, null);
  assert.equal(h.app._workspaceBundleDirty, false);
  assert.equal(h.app.studyCards.every(c => !closedIds.has(c.sourceTabId)), true);
  assert.equal(h.app.studyCards.length, 1);
  assert.equal(h.app.learningAttempts.every(a => !closedIds.has(a.tabId)), true);
  assert.equal(h.app.learningAttempts.length, 1);
  assert.equal(h.app.learningPlans.every(p => !closedIds.has(p.tabId)), true);
  assert.equal(h.app.learningPlans.length, 1);
  assert.equal(h.releasedImages.length, 1);
  assert.deepEqual(h.releasedImages[0].candidates, ['data:image/png;base64,AAA=', 'data:image/png;base64,BBB=']);
  assert.deepEqual(h.releasedImages[0].retained, []);
  assert.equal(h.app._nmAtlasArchive.length, 3);
  assert.equal(h.app._nmViewWorkspaceArchive.length, 3);
  assert.equal(h.homeOpened, 1);
  assert.equal(h.persistedSnapshots.length, 1);
  assert.equal(h.persistedSnapshots[0].tabs.length, 1);
  assert.equal(h.persistedSnapshots[0].workspaceBundle, null);
});

test('closeAllTabs shows a single confirmation dialog for multiple dirty tabs and supports Cancel / Discard / Save', async () => {
  // Cancel preserves everything
  const hCancel = createCloseAllHarness({ askQueue: ['cancel'] });
  await hCancel.app.v6ImportNative({
    path: '/Users/test/dirty.glk',
    filename: 'dirty.glk',
    bytes: makeBatchBytes(['D1', 'D2', 'D3']),
  }, true);
  hCancel.app.tabs.forEach(t => { t.state.isDirty = true; });
  assert.equal(await hCancel.app.closeAllTabs(), false);
  assert.equal(hCancel.prompts.length, 1);
  assert.equal(hCancel.app.tabs.length, 3);
  assert.ok(hCancel.app._workspaceBundle);

  // Close without saving discards in-memory edits without calling saveAllTabs
  const hDiscard = createCloseAllHarness({ askQueue: ['discard'] });
  await hDiscard.app.v6ImportNative({
    path: '/Users/test/dirty.glk',
    filename: 'dirty.glk',
    bytes: makeBatchBytes(['D1', 'D2']),
  }, true);
  hDiscard.app.tabs.forEach(t => { t.state.isDirty = true; });
  assert.equal(await hDiscard.app.closeAllTabs(), true);
  assert.equal(hDiscard.prompts.length, 1);
  assert.equal(hDiscard.saveRequests.length, 0);
  assert.equal(hDiscard.app.tabs.length, 1);
  assert.equal(hDiscard.app._nmHomePlaceholder, true);

  // Save all and close saves bundle atomically and then closes
  const hSave = createCloseAllHarness({ askQueue: ['save'] });
  await hSave.app.v6ImportNative({
    path: '/Users/test/dirty.glk',
    filename: 'dirty.glk',
    bytes: makeBatchBytes(['D1', 'D2']),
  }, true);
  hSave.app.createNewTab('D3');
  hSave.app.tabs.forEach(t => { t.state.isDirty = true; });
  assert.equal(await hSave.app.closeAllTabs(), true);
  assert.equal(hSave.prompts.length, 1);
  assert.equal(hSave.saveRequests.length, 1);
  assert.equal(JSON.parse(hSave.saveRequests[0].json).tabs.length, 3);
  assert.equal(hSave.app.tabs.length, 1);
  assert.equal(hSave.app._workspaceBundle, null);

  // Cancelled save aborts closeAllTabs without losing tabs
  const hSaveAbort = createCloseAllHarness({ askQueue: ['save'], saveCancelled: true });
  await hSaveAbort.app.v6ImportNative({
    path: '/Users/test/dirty.glk',
    filename: 'dirty.glk',
    bytes: makeBatchBytes(['D1', 'D2']),
  }, true);
  hSaveAbort.app.tabs[0].state.isDirty = true;
  assert.equal(await hSaveAbort.app.closeAllTabs(), false);
  assert.equal(hSaveAbort.app.tabs.length, 2);
  assert.ok(hSaveAbort.app._workspaceBundle);

  // _workspaceBundleDirty alone triggers the single confirmation dialog
  const hBundleDirty = createCloseAllHarness({ askQueue: ['cancel'] });
  await hBundleDirty.app.v6ImportNative({
    path: '/Users/test/dirty.glk',
    filename: 'dirty.glk',
    bytes: makeBatchBytes(['D1', 'D2']),
  }, true);
  hBundleDirty.app.tabs.forEach(t => { t.state.isDirty = false; });
  hBundleDirty.app._workspaceBundleDirty = true;
  assert.equal(await hBundleDirty.app.closeAllTabs(), false);
  assert.equal(hBundleDirty.prompts.length, 1);
});

test('closeAllTabs respects in-flight save, AI Studio pending work, and lifecycle draft guards', async () => {
  const h = createCloseAllHarness();
  await h.app.v6ImportNative({
    path: '/Users/test/mix.glk',
    filename: 'mix.glk',
    bytes: makeBatchBytes(['A', 'B']),
  }, true);

  // In-flight save blocks closeAllTabs; completed save (count === 0) allows it
  h.app._nm614SavingCount = 1;
  assert.equal(await h.app.closeAllTabs(), false);
  h.app._nm614SavingCount = 0;

  // AI Studio guard blocks when confirmLeave() returns false
  let cancelledAI = 0;
  let allowLeave = false;
  h.app.aiStudio = {
    epoch: 7,
    hasPendingWork() { return true; },
    async confirmLeave() { return allowLeave; },
    cancel() { cancelledAI++; },
  };
  assert.equal(await h.app.closeAllTabs(), false);
  assert.equal(cancelledAI, 0);

  // Lifecycle draft guard blocks when confirmClose() returns false
  allowLeave = true;
  let allowDraft = false;
  const unregister = h.context.NeuroMapLifecycle.registerDraft({
    hasPending() { return true; },
    async confirmClose() { return allowDraft; },
  });
  assert.equal(await h.app.closeAllTabs(), false);
  assert.equal(h.app.tabs.length, 2);

  // Once both guards allow, AI Studio is cancelled and tabs close
  allowDraft = true;
  assert.equal(await h.app.closeAllTabs(), true);
  assert.equal(cancelledAI, 1);
  assert.equal(h.app.tabs.length, 1);
  unregister();
});
