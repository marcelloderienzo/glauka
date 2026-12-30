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
const Queue = require('../../../apps/desktop-shared/editor/workspace-save-queue.js');
const composeAppSource = require('./helpers/compose-app-source.cjs');

const ROOT = path.resolve(__dirname, '../../..');
const SRC = path.join(ROOT, 'apps/desktop-shared/src');
const EDITOR = path.join(ROOT, 'apps/desktop-shared/editor');

function loadBridge(search = '') {
  const fetchCalls = [];
  const intervalCallbacks = [];
  const windowListeners = new Map();
  const window = {
    location: { search },
    addEventListener(type, fn) {
      if (!windowListeners.has(type)) windowListeners.set(type, []);
      windowListeners.get(type).push(fn);
    },
    sessionStorage: { getItem() { return null; }, setItem() {} },
    NeuroMapRecovery: { lastReadUsedPrevious: false },
  };
  const context = {
    window,
    globalThis: null,
    document: { hidden: false, addEventListener() {} },
    crypto: { randomUUID: () => '11111111-1111-4111-8111-111111111111' },
    TextEncoder,
    TextDecoder,
    URLSearchParams,
    setInterval(fn) { intervalCallbacks.push(fn); return intervalCallbacks.length; },
    clearInterval() {},
    setTimeout,
    clearTimeout,
    console,
    async fetch(url, opts) {
      fetchCalls.push({ url, body: opts?.body ? JSON.parse(opts.body) : {} });
      if (url === '/__desktop/window/live') return { ok: false };
      if (url === '/__desktop/external/pending') return { status: 204, ok: true, headers: { get() { return ''; } } };
      return {
        ok: true,
        status: 200,
        async json() { return { ok: true, saved: true, json: null }; },
      };
    },
  };
  context.globalThis = context;
  vm.createContext(context);
  const bridgeSrc = fs.readFileSync(path.join(SRC, 'bridge.js'), 'utf8')
    .replace('{{TOKEN}}', 'test-token')
    .replace('{{DEV_EDITION}}', 'true');
  vm.runInContext(bridgeSrc, context);
  return { desktop: window.neuromapDesktop, fetchCalls, intervalCallbacks, windowListeners, window };
}

test('bridge.js exposes slot identity, isolates workspace calls, and disables external polling on secondary windows', async () => {
  const primary = loadBridge('');
  assert.equal(primary.desktop.workspaceSlot, 'primary');
  assert.equal(primary.desktop.isPrimaryWindow, true);
  assert.equal(primary.desktop.startsBlank, false);
  primary.desktop.onExternalFile(async () => true);
  await Promise.resolve();
  assert.equal(primary.fetchCalls.some(c => c.url === '/__desktop/external/pending'), true);
  await primary.desktop.readWorkspace();
  await primary.desktop.writeWorkspace('{"tabs":[]}');
  await primary.desktop.discardWorkspace();
  assert.deepEqual(primary.fetchCalls.find(c => c.url === '/__desktop/workspace/read').body, {});
  assert.deepEqual(primary.fetchCalls.find(c => c.url === '/__desktop/workspace/write').body, { json: '{"tabs":[]}' });
  assert.deepEqual(primary.fetchCalls.find(c => c.url === '/__desktop/workspace/discard').body, {});

  const secondary = loadBridge('?slot=win_sec42&blank=1');
  assert.equal(secondary.desktop.workspaceSlot, 'win_sec42');
  assert.equal(secondary.desktop.isPrimaryWindow, false);
  assert.equal(secondary.desktop.startsBlank, true);
  assert.equal(Object.isFrozen(secondary.desktop), true);
  const externalStop = secondary.desktop.onExternalFile(async () => true);
  assert.equal(typeof externalStop, 'function');
  assert.equal(secondary.fetchCalls.some(c => c.url === '/__desktop/external/pending'), false);
  await secondary.desktop.readWorkspace();
  await secondary.desktop.writeWorkspace('{"tabs":[]}');
  await secondary.desktop.discardWorkspace();
  assert.deepEqual(secondary.fetchCalls.find(c => c.url === '/__desktop/workspace/read').body, { slot: 'win_sec42' });
  assert.deepEqual(secondary.fetchCalls.find(c => c.url === '/__desktop/workspace/write').body, { json: '{"tabs":[]}', slot: 'win_sec42' });
  assert.deepEqual(secondary.fetchCalls.find(c => c.url === '/__desktop/workspace/discard').body, { slot: 'win_sec42' });

  // Pagehide on clean empty secondary window reports cleanEmpty + slot
  secondary.window.neuroMapApp = { _nmHomePlaceholder: true };
  secondary.window.NeuroMapLifecycle = { dirty: () => false };
  for (const fn of secondary.windowListeners.get('pagehide') || []) fn({ persisted: false });
  const closedCall = secondary.fetchCalls.find(c => c.url === '/__desktop/window/closed');
  assert.ok(closedCall);
  assert.equal(closedCall.body.slot, 'win_sec42');
  assert.equal(closedCall.body.cleanEmpty, true);

  // Malicious slot falls back cleanly to primary
  const evil = loadBridge('?slot=../evil&blank=1');
  assert.equal(evil.desktop.workspaceSlot, 'primary');
  assert.equal(evil.desktop.isPrimaryWindow, true);
  assert.equal(evil.desktop.startsBlank, false);
});

test('app-persist.js isolates localStorage keys per workspaceSlot', () => {
  const viewMetaSrc = fs.readFileSync(path.join(EDITOR, 'workspace-view-metadata.js'), 'utf8');
  const appSrc = composeAppSource('desktop-shared');
  for (const [slot, expectedKey] of [
    ['primary', 'neuromap.workspace.v2'],
    ['win_99', 'neuromap.workspace.v2:win_99'],
  ]) {
    const store = new Map();
    const factory = new Function(
      'window', 'NeuroMapWorkspaceWriteQueue', 'localStorage',
      'nm68ClampGap', 'nm64PreferredWrap', 'nm64WasCustom', 'nm64ApplyWrapPreference',
      'nmClampRootBranchGap', 'nmCleanCanvasCamera',
      'document', 'console', 'MindMapStateMachine',
      'NeuroMapLearningCore', 'NeuroMapAdaptiveCore', 'NeuroMapAtlasLibrary', 'NeuroMapKnowledgeCore',
      viewMetaSrc + '\n' + appSrc + '\nreturn { persist: NeuroMapApp.prototype.persistWorkspace, load: NeuroMapApp.prototype.loadAutosave };',
    );
    const copy = x => JSON.parse(JSON.stringify(x || []));
    const methods = factory(
      { neuromapDesktop: slot === 'primary' ? null : { workspaceSlot: slot } },
      Queue,
      {
        getItem: k => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => store.set(k, String(v)),
      },
      x => x, () => 48, () => false, () => {}, () => 14, c => c || null,
      { getElementById() { return { value: '' }; } },
      console,
      { cloneTree: copy, cloneImages: copy, cloneRelationships: copy },
      Learning, Adaptive, Atlas, Knowledge,
    );
    const root = { id: 'r1', text: 'Slot ' + slot, children: [] };
    const state = { root, images: [], relationships: [], isDirty: false };
    const app = {
      tabs: [{ id: 't1', title: root.text, state }],
      activeTabId: 't1',
      state,
      renderer: { state, camera: {} },
      studyCards: [], learningAttempts: [], learningPlans: [],
      _nmAtlasArchive: [], _nmAtlasEdges: [], _nmJourneyProgress: {},
      saveActiveTabSnapshot() {}, showToast() {},
      newState(text) { return { root: { id: 'new', text, children: [] }, images: [], relationships: [], generateId: () => 'g1', isDirty: false }; },
    };
    assert.equal(methods.persist.call(app), true);
    assert.equal(store.has(expectedKey), true);
    if (slot !== 'primary') assert.equal(store.has('neuromap.workspace.v2'), false);
    const loaded = methods.load.call(app);
    assert.equal(loaded, true);
    assert.equal(app.tabs[0].state.root.text, 'Slot ' + slot);
  }
});

test('app.js with startsBlank=true skips readWorkspace and external polling and creates 1 clean blank map', () => {
  let readCalls = 0;
  let externalCalls = 0;
  const viewMetaSrc = fs.readFileSync(path.join(EDITOR, 'workspace-view-metadata.js'), 'utf8');
  const appSrc = composeAppSource('desktop-shared')
    .replace('/* @neuromap-app-hit-testing */\n', '')
    .replace('/* @neuromap-app-image-drag */\n', '')
    .replace('/* @neuromap-app-node-mutations */\n', '');
  const context = {
    window: {
      neuromapDesktop: {
        workspaceSlot: 'win_blank1',
        isPrimaryWindow: false,
        startsBlank: true,
        async readWorkspace() { readCalls++; return null; },
        onExternalFile() { externalCalls++; return () => {}; },
      },
      addEventListener() {},
      matchMedia() { return { addEventListener() {} }; },
    },
    globalThis: null,
    document: {
      getElementById() { return { tabIndex: 0, replaceChildren() {}, append() {} }; },
      addEventListener() {},
      querySelectorAll() { return []; },
    },
    localStorage: { getItem() { throw Error('must not read localStorage on blank secondary window'); }, setItem() {} },
    console,
    setTimeout,
    clearTimeout,
    TextDecoder,
    TextEncoder,
    NeuroMapSafeJSON: globalThis.NeuroMapSafeJSON,
    NeuroMapLearningCore: Learning,
    NeuroMapAdaptiveCore: Adaptive,
    NeuroMapAtlasLibrary: Atlas,
    NeuroMapKnowledgeCore: Knowledge,
    GlaukaI18n: { pair: it => it, translate: t => t },
    HARMONIC_PALETTE: ['#6366f1'],
    nm68ClampGap: v => v || 150,
    nm64PreferredWrap: () => 48,
    nm64WasCustom: () => false,
    nm64ApplyWrapPreference() {},
    nmClampRootBranchGap: v => v || 14,
  };
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(viewMetaSrc, context);
  vm.runInContext(`
    class MindMapStateMachine {
      constructor() { this.root = null; this.images = []; this.relationships = []; this.undoStack = []; this.redoStack = []; this.isDirty = false; }
      generateId(p = 'id') { return p + '_1'; }
      initStarterTree(title = 'Nuova Mappa') { this.root = { id: 'root_1', text: title, side: 'root', children: [{ id: 'c1', text: 'Sample', children: [] }] }; }
      static cloneTree(x) { return JSON.parse(JSON.stringify(x)); }
      static cloneImages(x) { return JSON.parse(JSON.stringify(x || [])); }
      static cloneRelationships(x) { return JSON.parse(JSON.stringify(x || [])); }
    }
    class OrganicLayoutEngine {}
    class OrganicCanvasRenderer { constructor(c, l, s) { this.state = s; this.camera = { x: 0, y: 0, zoom: 1 }; } resize() {} }
    class MindMapIOManager {}
    this.MindMapStateMachine = MindMapStateMachine;
    this.OrganicLayoutEngine = OrganicLayoutEngine;
    this.OrganicCanvasRenderer = OrganicCanvasRenderer;
    this.MindMapIOManager = MindMapIOManager;
  `, context);
  vm.runInContext(appSrc + '\nthis.NeuroMapApp = NeuroMapApp;', context);
  const App = context.NeuroMapApp;
  App.prototype.bindUI = function () {};
  App.prototype.recalculateAndRender = function () {};
  App.prototype.fitToScreen = function () {};
  App.prototype.renderTabBar = function () {};
  const app = new App();
  assert.equal(readCalls, 0);
  assert.equal(externalCalls, 0);
  assert.equal(app.tabs.length, 1);
  assert.equal(app.state.root.children.length, 0);
  assert.equal(app.state.isDirty, false);
  assert.equal(app._nmHomePlaceholder, true);
  assert.equal(app._workspaceBundle, null);
  assert.equal(app._desktopRecoveryPending, false);
});

test('cloud_sync_ui.js disables Cloud Sync actions on secondary windows without touching localStorage or network', async () => {
  const storageWrites = [];
  const cloudCalls = [];
  const timers = [];
  const context = {
    globalThis: null,
    document: { documentElement: { lang: 'it' } },
    navigator: { onLine: true },
    localStorage: {
      getItem(k) { return k === 'glauka.cloud.optin.google' ? '1' : null; },
      setItem(k, v) { storageWrites.push({ k, v }); },
      removeItem(k) { storageWrites.push({ k, v: null }); },
    },
    neuromapDesktop: {
      workspaceSlot: 'win_sec1',
      isPrimaryWindow: false,
      cloudAuth: { async status() { cloudCalls.push('auth'); return {}; } },
      cloudLocal: { async readIndex() { cloudCalls.push('readIndex'); return null; } },
      cloudTransport: { async send() { cloudCalls.push('send'); return {}; } },
    },
    GlaukaCloudCore: { createManager() { cloudCalls.push('createManager'); }, assertDocument() {} },
    GlaukaCloudProviders: {},
    GlaukaCloudHash: { sha256: async () => '0'.repeat(64) },
    setTimeout(fn) { timers.push(fn); return timers.length; },
    clearTimeout() {},
    TextEncoder,
    console,
  };
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(SRC, 'cloud_sync_ui.js'), 'utf8'), context);
  const sync = context.GlaukaCloudSync;
  assert.equal(sync.enabled('google'), false);
  sync.onWorkspaceSaved('{"tabs":[{"root":{"text":"X"}}]}');
  assert.equal(timers.length, 0);
  assert.equal(await sync.setEnabled('google', true), false);
  assert.deepEqual({ ...await sync.syncNow('google') }, { status: 'disabled' });
  assert.deepEqual({ ...await sync.acceptIncoming('google') }, { status: 'disabled' });
  assert.deepEqual({ ...await sync.summary('google') }, {
    enabled: false,
    status: 'secondary-window',
    readOnly: true,
    message: 'La sincronizzazione Cloud è gestita dalla finestra principale.',
  });
  assert.equal(storageWrites.length, 0);
  assert.equal(cloudCalls.length, 0);
});

test('bridge.js exposes canOpenNewWindow and openNewWindow() only when macOS WebKit handler is present', () => {
  const withoutBridge = loadBridge('?slot=primary');
  assert.equal(withoutBridge.desktop.canOpenNewWindow, false);
  assert.equal(withoutBridge.desktop.openNewWindow(), false);

  const posted = [];
  let windowObj;
  const src = fs.readFileSync(path.join(SRC, 'bridge.js'), 'utf8')
    .replace('{{DEV_EDITION}}', 'false')
    .replace('{{NONCE}}', 'test-nonce')
    .replace('{{SECRET}}', 'test-secret')
    .replace("initialLocale: /* @glauka-initial-locale */ \"it\"", "initialLocale: 'it'");
  const context = {
    globalThis: null,
    window: null,
    document: {
      documentElement: { lang: 'it' },
      hidden: false,
      addEventListener() {},
    },
    webkit: {
      messageHandlers: {
        neuromapNewWindow: {
          postMessage(msg) { posted.push(msg); },
        },
      },
    },
    location: { search: '?slot=primary' },
    sessionStorage: { getItem() { return null; }, setItem() {} },
    NeuroMapRecovery: { lastReadUsedPrevious: false },
    addEventListener() {},
    fetch: async () => ({ ok: true, json: async () => ({}), body: null }),
    Headers: class {},
    AbortController: class { abort() {} },
    crypto: { randomUUID: () => '11111111-1111-4111-8111-111111111111' },
    setTimeout,
    clearTimeout,
    setInterval: () => 1,
    clearInterval() {},
    URLSearchParams,
    console,
  };
  context.window = context;
  context.globalThis = context;
  windowObj = context;
  vm.createContext(context);
  vm.runInContext(src, context);
  assert.equal(windowObj.neuromapDesktop.canOpenNewWindow, true);
  assert.equal(windowObj.neuromapDesktop.openNewWindow(), true);
  assert.equal(posted.length, 1);
});

test('menu-ux.js shows #menu-new-window only when neuromapDesktop.canOpenNewWindow is true', () => {
  const indexHtml = fs.readFileSync(path.join(SRC, 'resources/index.html'), 'utf8');
  assert.match(indexHtml, /<button id="menu-new-window" class="dropdown-item" hidden>/);
  const menuUxSrc = fs.readFileSync(path.join(ROOT, 'packages/editor-ui/menu-ux.js'), 'utf8');
  function runMenuUx(canOpenNewWindow) {
    const byId = new Map();
    const byAttr = new Map();
    class FakeEl {
      constructor(tag = 'div', id = '') {
        this.tagName = tag.toUpperCase();
        this._id = '';
        this.children = [];
        this.parentElement = null;
        this.className = '';
        this.hidden = false;
        this.options = [];
        this.attributes = {};
        this.style = { removeProperty() {} };
        this._text = '';
        this.classList = {
          _set: new Set(),
          add: (...c) => c.forEach(x => this.classList._set.add(x)),
          remove: (...c) => c.forEach(x => this.classList._set.delete(x)),
          contains: c => this.classList._set.has(c),
          toggle: (c, on) => (on ? this.classList._set.add(c) : this.classList._set.delete(c)),
        };
        if (id) this.id = id;
      }
      set id(v) { this._id = v; if (v) byId.set(v, this); }
      get id() { return this._id || ''; }
      get firstChild() { return this.children[0] || null; }
      set textContent(v) { this._text = String(v); }
      get textContent() { return this._text || this.children.map(c => c.textContent).join(''); }
      append(...nodes) { for (const n of nodes) { if (n) { n.parentElement = this; this.children.push(n); } } }
      prepend(...nodes) { for (const n of [...nodes].reverse()) { if (n) { n.parentElement = this; this.children.unshift(n); } } }
      replaceChild(newChild, oldChild) {
        const idx = this.children.indexOf(oldChild);
        if (idx !== -1) { newChild.parentElement = this; this.children[idx] = newChild; }
      }
      replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
      after(...nodes) {
        if (!this.parentElement) return;
        const arr = this.parentElement.children;
        for (let i = 0; i < nodes.length; i++) {
          const n = nodes[i];
          if (!n) continue;
          if (n.parentElement) {
            const oldIdx = n.parentElement.children.indexOf(n);
            if (oldIdx !== -1) n.parentElement.children.splice(oldIdx, 1);
          }
          n.parentElement = this.parentElement;
          arr.splice(arr.indexOf(this) + 1 + i, 0, n);
        }
      }
      remove() {}
      setAttribute(k, v) { this.attributes[k] = String(v); if (k === 'data-export') byAttr.set(String(v), this); }
      getAttribute(k) { return this.attributes[k] ?? null; }
      removeAttribute(k) { delete this.attributes[k]; }
      addEventListener() {}
      querySelector(sel) {
        if (sel === 'span') return this.children.find(c => c.tagName === 'SPAN') || null;
        if (sel === 'kbd') return null;
        if (sel === '.nm613-import-control') return byId.get('nm613-import-control') || null;
        if (sel === '.export-subgrid') return byId.get('export-subgrid') || null;
        const m = sel.match(/^\[data-export="([^"]+)"\]$/);
        if (m) return byAttr.get(m[1]) || null;
        return null;
      }
      querySelectorAll(sel) {
        if (sel === '.dropdown-section-title') return this.children.filter(c => c.className.includes('dropdown-section-title'));
        return [];
      }
      closest() { return null; }
      getBoundingClientRect() { return { left: 0, top: 0, right: 100, bottom: 20 }; }
    }
    const body = new FakeEl('body');
    const head = new FakeEl('head');
    const fileMenu = new FakeEl('div', 'dropdown-file');
    const editMenu = new FakeEl('div', 'dropdown-edit');
    const insertMenu = new FakeEl('div', 'dropdown-insert');
    const viewMenu = new FakeEl('div', 'dropdown-view');
    for (let i = 0; i < 4; i++) {
      const sec = new FakeEl('div');
      sec.className = 'dropdown-section-title';
      sec.textContent = 'Sec ' + i;
      fileMenu.append(sec);
    }
    const impCtrl = new FakeEl('div', 'nm613-import-control');
    impCtrl.append(new FakeEl('span'));
    fileMenu.append(impCtrl);
    new FakeEl('select', 'nm613-import-size');
    const exportGrid = new FakeEl('div', 'export-subgrid');
    fileMenu.append(exportGrid);
    const batchJson = new FakeEl('button');
    batchJson.setAttribute('data-export', 'batch-workspace-json');
    const batchMd = new FakeEl('button');
    batchMd.setAttribute('data-export', 'batch-md');
    fileMenu.append(batchJson, batchMd);

    const ids = [
      'menu-new-tab', 'menu-new-window', 'btn-duplicate-tab', 'btn-import-files-new-tabs',
      'menu-save-file', 'menu-save-file-as', 'menu-save-all-tabs', 'nm611-autosave-open',
      'btn-import-file-current', 'btn-import-paste', 'menu-new-map', 'menu-close-tab',
      'menu-close-all-tabs', 'menu-redo', 'menu-cut', 'menu-copy', 'menu-paste',
      'menu-select-all', 'menu-duplicate-selection', 'menu-edit-node', 'menu-invert-branch',
      'menu-delete-node', 'menu-add-child', 'menu-add-sibling-cw', 'menu-add-sibling-ccw',
      'menu-iconify-single', 'menu-iconify-bulk', 'menu-add-image', 'menu-center-map',
      'menu-reset-zoom', 'v6-toggle-layout',
    ];
    for (const id of ids) {
      const btn = new FakeEl('button', id);
      if (id === 'menu-new-window') btn.hidden = true;
      const sp = new FakeEl('span');
      sp.textContent = id;
      btn.append(sp);
      fileMenu.append(btn);
    }
    const doc = {
      documentElement: { lang: 'it' },
      body,
      head,
      getElementById: id => byId.get(id) || null,
      createElement: tag => new FakeEl(tag),
      createElementNS: (_ns, tag) => new FakeEl(tag),
      createTextNode: t => { const n = new FakeEl('#text'); n.textContent = t; return n; },
      querySelector: () => null,
      querySelectorAll: () => [],
    };
    const sandbox = {
      globalThis: null,
      document: doc,
      neuromapDesktop: { canOpenNewWindow },
      localStorage: { getItem: () => null },
      NeuroMapApp: function () {},
      addEventListener() {},
      MutationObserver: class { observe() {} },
      console,
    };
    sandbox.globalThis = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(menuUxSrc, sandbox);
    sandbox.NeuroMapMenuUX.install();
    return { newWin: byId.get('menu-new-window'), fileMenu };
  }

  const hiddenRes = runMenuUx(false);
  assert.equal(hiddenRes.newWin.hidden, true);

  const visibleRes = runMenuUx(true);
  assert.equal(visibleRes.newWin.hidden, false);
  const idxTab = visibleRes.fileMenu.children.findIndex(el => el.id === 'menu-new-tab');
  const idxWin = visibleRes.fileMenu.children.findIndex(el => el.id === 'menu-new-window');
  assert.equal(idxWin, idxTab + 1);
});

test('cloud_panel.js shows read-only notice and disables sync controls on secondary windows', async () => {
  const panelSrc = fs.readFileSync(path.join(SRC, 'cloud_panel.js'), 'utf8');
  const byId = new Map();
  class El {
    constructor(tag = 'div') {
      this.tagName = tag.toLowerCase();
      this.children = [];
      this.parentElement = null;
      this.dataset = {};
      this.attributes = {};
      this.className = '';
      this.hidden = false;
      this.disabled = false;
      this.type = '';
      this.textContent = '';
      this.isConnected = true;
      this.classList = {
        _s: new Set(),
        add: c => this.classList._s.add(c),
        toggle: (c, on) => (on ? this.classList._s.add(c) : this.classList._s.delete(c)),
        contains: c => this.classList._s.has(c),
      };
    }
    set id(v) { this._id = v; if (v) byId.set(v, this); }
    get id() { return this._id || ''; }
    append(...nodes) { for (const n of nodes) { if (n) { n.parentElement = this; this.children.push(n); } } }
    prepend(...nodes) { for (const n of [...nodes].reverse()) { if (n) { n.parentElement = this; this.children.unshift(n); } } }
    replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
    setAttribute(k, v) { this.attributes[k] = String(v); }
    getAttribute(k) { return this.attributes[k] ?? null; }
    addEventListener(evt, fn) { (this._l ??= {})[evt] = fn; }
    focus() {}
  }
  const dropdownFile = new El('div');
  dropdownFile.id = 'dropdown-file';
  const body = new El('body');
  body.append(dropdownFile);
  const document = {
    documentElement: { lang: 'it' },
    readyState: 'complete',
    body,
    activeElement: null,
    createElement: tag => new El(tag),
    createElementNS: (_ns, tag) => new El(tag),
    createTextNode: t => { const e = new El('#text'); e.textContent = t; return e; },
    getElementById: id => byId.get(id) || null,
    querySelector: () => null,
    addEventListener() {},
  };
  const sandbox = {
    globalThis: null,
    window: null,
    document,
    innerWidth: 1200,
    localStorage: { getItem: () => null },
    addEventListener() {},
    neuromapDesktop: {
      isPrimaryWindow: false,
      cloudAuth: {
        async status() {
          return {
            supported: true,
            google: { configured: true, connected: true },
            dropbox: { configured: true, connected: false },
            onedrive: { configured: true, connected: false },
          };
        },
      },
      productStatus: async () => ({ plan: 'pro' }),
    },
    GlaukaCloudSync: {
      enabled: () => false,
      secondaryWindowNotice: () => 'La sincronizzazione Cloud è gestita dalla finestra principale.',
    },
    GlaukaCloudLibrary: { reset() {} },
    setTimeout,
    clearTimeout,
    console,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(panelSrc, sandbox);
  const opener = byId.get('gl-cloud-open');
  assert.ok(opener);
  await opener._l.click({ stopPropagation() {} });
  await new Promise(r => setTimeout(r, 20));
  const notice = byId.get('gl-cloud-secondary-notice');
  assert.ok(notice);
  assert.equal(notice.textContent, 'La sincronizzazione Cloud è gestita dalla finestra principale.');
  const providersEl = byId.get('gl-cloud-dialog').children[0].children.find(c => c.className === 'gl-cloud-providers');
  const buttons = [];
  (function walk(node) {
    if (node.tagName === 'button') buttons.push(node);
    for (const c of node.children || []) walk(c);
  })(providersEl);
  assert.ok(buttons.length >= 3);
  assert.equal(buttons.every(b => b.disabled === true), true);
});
