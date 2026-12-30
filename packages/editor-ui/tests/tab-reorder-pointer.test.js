'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '../../..');
const EDITOR = path.join(ROOT, 'apps/desktop-shared/editor');
const APP_TABS_SRC = fs.readFileSync(path.join(EDITOR, 'app-tabs.js'), 'utf8');
const LAYOUT_TAB_ORDER_SRC = fs.readFileSync(path.join(EDITOR, 'layout-tab-order.js'), 'utf8');

function createHarness(initialTabs, options = {}) {
  const docCaptureListeners = new Map();
  const docBubbleListeners = new Map();
  const winCaptureListeners = new Map();
  const winBubbleListeners = new Map();
  let activeTimerId = 0;

  function addListener(captureMap, bubbleMap, type, fn, capture) {
    const map = capture ? captureMap : bubbleMap;
    if (!map.has(type)) map.set(type, []);
    map.get(type).push(fn);
  }
  function removeListener(captureMap, bubbleMap, type, fn, capture) {
    const map = capture ? captureMap : bubbleMap;
    const arr = map.get(type);
    if (!arr) return;
    const idx = arr.indexOf(fn);
    if (idx !== -1) arr.splice(idx, 1);
  }
  function countWinListeners() {
    let total = 0;
    for (const arr of winCaptureListeners.values()) total += arr.length;
    for (const arr of winBubbleListeners.values()) total += arr.length;
    return total;
  }

  class FakeClassList {
    constructor() { this._set = new Set(); }
    add(...cls) { for (const c of cls) this._set.add(c); }
    remove(...cls) { for (const c of cls) this._set.delete(c); }
    contains(c) { return this._set.has(c); }
    toggle(c, on) {
      const next = on === undefined ? !this._set.has(c) : Boolean(on);
      if (next) this._set.add(c); else this._set.delete(c);
      return next;
    }
  }

  class FakeElement {
    constructor(tag = 'div') {
      this.tagName = tag.toUpperCase();
      this.className = '';
      this.classList = new FakeClassList();
      this.dataset = {};
      this.children = [];
      this.parentElement = null;
      this.draggable = true;
      this.title = '';
      this.textContent = '';
      this.attributes = {};
      this._capture = new Map();
      this._bubble = new Map();
      this.capturedPointers = new Set();
      this.scrollWidth = options.scrollWidth ?? 512;
      this.clientWidth = options.clientWidth ?? 512;
      this.scrollLeft = 0;
      this._rect = { left: 0, right: 512, top: 0, bottom: 36, width: 512, height: 36 };
    }
    appendChild(child) {
      child.parentElement = this;
      this.children.push(child);
      return child;
    }
    replaceChildren(...nodes) {
      this.children = [];
      for (const n of nodes) this.appendChild(n);
    }
    setAttribute(k, v) { this.attributes[k] = String(v); }
    getAttribute(k) { return this.attributes[k] ?? null; }
    addEventListener(type, fn, capture) { addListener(this._capture, this._bubble, type, fn, Boolean(capture)); }
    removeEventListener(type, fn, capture) { removeListener(this._capture, this._bubble, type, fn, Boolean(capture)); }
    setPointerCapture(id) { this.capturedPointers.add(id); }
    releasePointerCapture(id) { this.capturedPointers.delete(id); }
    scrollIntoView() {}
    getBoundingClientRect() { return this._rect; }
    matches(sel) {
      const parts = sel.split(',').map(s => s.trim());
      return parts.some(p => {
        if (p === 'button') return this.tagName === 'BUTTON';
        if (p.startsWith('.')) return this.className.split(/\s+/).includes(p.slice(1));
        return this.tagName === p.toUpperCase();
      });
    }
    closest(sel) {
      let cur = this;
      while (cur) {
        if (cur.matches?.(sel)) return cur;
        cur = cur.parentElement;
      }
      return null;
    }
    dispatch(type, event = {}) {
      let stopped = false;
      let prevented = false;
      const ev = {
        type,
        target: this,
        defaultPrevented: false,
        preventDefault() { prevented = true; ev.defaultPrevented = true; },
        stopPropagation() { stopped = true; },
        ...event,
      };
      // Document capture phase
      for (const fn of [...(docCaptureListeners.get(type) || [])]) {
        fn(ev);
        if (stopped) return { stopped, prevented };
      }
      // Target capture + bubble
      for (const fn of [...(this._capture.get(type) || [])]) {
        fn(ev);
        if (stopped) return { stopped, prevented };
      }
      for (const fn of [...(this._bubble.get(type) || [])]) {
        fn(ev);
        if (stopped) return { stopped, prevented };
      }
      return { stopped, prevented };
    }
  }

  const tabsHost = new FakeElement('div');
  tabsHost.id = 'tabs-list';
  tabsHost._rect = { left: 0, right: options.clientWidth ?? 512, top: 0, bottom: 36, width: options.clientWidth ?? 512, height: 36 };
  const body = new FakeElement('body');

  function syncTabRects() {
    let x = 0;
    const w = 100;
    const gap = 3;
    for (const child of tabsHost.children) {
      child._rect = { left: x, right: x + w, top: 0, bottom: 36, width: w, height: 36 };
      x += w + gap;
    }
  }

  const document = {
    body,
    getElementById(id) { return id === 'tabs-list' ? tabsHost : null; },
    createElement(tag) { return new FakeElement(tag); },
    querySelectorAll(sel) {
      if (sel === '#tabs-list .tab-item') return tabsHost.children.filter(el => el.className.split(/\s+/).includes('tab-item'));
      return [];
    },
    addEventListener(type, fn, capture) { addListener(docCaptureListeners, docBubbleListeners, type, fn, Boolean(capture)); },
    removeEventListener(type, fn, capture) { removeListener(docCaptureListeners, docBubbleListeners, type, fn, Boolean(capture)); },
  };

  const win = {
    addEventListener(type, fn, capture) { addListener(winCaptureListeners, winBubbleListeners, type, fn, Boolean(capture)); },
    removeEventListener(type, fn, capture) { removeListener(winCaptureListeners, winBubbleListeners, type, fn, Boolean(capture)); },
    dispatch(type, event = {}) {
      let prevented = false;
      const ev = {
        type,
        defaultPrevented: false,
        preventDefault() { prevented = true; ev.defaultPrevented = true; },
        stopPropagation() {},
        ...event,
      };
      for (const fn of [...(winCaptureListeners.get(type) || [])]) fn(ev);
      for (const fn of [...(winBubbleListeners.get(type) || [])]) fn(ev);
      return { prevented };
    },
  };

  const sandbox = {
    globalThis: null,
    window: win,
    document,
    localStorage: { getItem: () => null, setItem() {} },
    nm68ClampGap: v => v || 150,
    nm64ApplyWrapPreference() {},
    nmCleanViewWorkspace: x => x || {},
    GlaukaI18n: { translate: t => t, pair: it => it },
    setTimeout: (fn) => (++activeTimerId),
    clearTimeout() {},
    console,
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(`
    class NeuroMapApp {
      constructor(tabs) {
        this.tabs = tabs;
        this.activeTabId = tabs[0]?.id || null;
        this.state = tabs[0]?.state || null;
        this.renderer = { state: this.state, camera: { x: 0, y: 0, zoom: 1 } };
        this.scheduled = 0;
        this._workspaceBundle = null;
        this._workspaceBundleDirty = false;
      }
      closeEditor() {}
      recalculateAndRender() {}
      fitToScreen() {}
      scheduleSave() { this.scheduled += 1; }
      showToast() {}
      v6SetOrigin() { return []; }
      bindUI() {}
      ${APP_TABS_SRC}
    }
    this.NeuroMapApp = NeuroMapApp;
  `, sandbox);
  vm.runInContext(LAYOUT_TAB_ORDER_SRC, sandbox);

  const origRender = sandbox.NeuroMapApp.prototype.renderTabBar;
  sandbox.NeuroMapApp.prototype.renderTabBar = function (...args) {
    const r = origRender.apply(this, args);
    syncTabRects();
    return r;
  };

  const app = new sandbox.NeuroMapApp(initialTabs);
  app.renderTabBar();

  return {
    app,
    tabsHost,
    body,
    win,
    document,
    countWinListeners,
    items: () => document.querySelectorAll('#tabs-list .tab-item'),
    ids: () => app.tabs.map(t => t.id),
  };
}

function makeFiveTabs(bundlePath = null) {
  return [1, 2, 3, 4, 5].map(n => ({
    id: 't' + n,
    title: 'SCHEDA ' + n,
    batchFile: Boolean(bundlePath),
    filePath: bundlePath,
    fileName: bundlePath ? 'schede mix.glk' : null,
    camera: { x: 0, y: 0, zoom: 1 },
    viewWorkspace: {},
    state: { root: { text: 'SCHEDA ' + n }, isDirty: n === 2, undoStack: [], redoStack: [] },
  }));
}

test('tab items disable native HTML5 dragging and reorder cleanly via Pointer Events (left/right half, gaps, edges)', () => {
  const h = createHarness(makeFiveTabs());
  for (const el of h.items()) {
    assert.equal(el.draggable, false);
  }

  // 1) Drag tab 5 (rect 412..512) to left half of tab 2 (rect 103..203 -> x=120)
  let t5 = h.items()[4];
  t5.dispatch('pointerdown', { button: 0, isPrimary: true, pointerId: 1, clientX: 460, clientY: 18 });
  h.win.dispatch('pointermove', { pointerId: 1, clientX: 120, clientY: 18 });
  assert.equal(t5.classList.contains('nm69-dragging'), true);
  assert.equal(h.body.classList.contains('nm69-tab-reordering'), true);
  assert.equal(h.items()[1].classList.contains('nm69-drop-before'), true);
  assert.equal(h.items()[1].classList.contains('nm69-drop-after'), false);
  h.win.dispatch('pointerup', { pointerId: 1, clientX: 120, clientY: 18 });
  assert.deepEqual(h.ids(), ['t1', 't5', 't2', 't3', 't4']);
  assert.equal(h.countWinListeners(), 0);
  assert.equal(h.body.classList.contains('nm69-tab-reordering'), false);
  // Dirty flags on tabs must remain untouched by pure reordering
  assert.deepEqual(h.app.tabs.map(t => t.state.isDirty), [false, false, true, false, false]);

  // Immediate synthetic click after drag drop must be suppressed (active tab stays t1)
  const clickRes = h.items()[1].dispatch('click', { button: 0 });
  assert.equal(clickRes.stopped, true);
  assert.equal(h.app.activeTabId, 't1');

  // 2) Drag t5 (now index 1, rect 103..203) into the 3px gap between t2 (206..306) and t3 (309..409) -> x=307
  t5 = h.items()[1];
  t5.dispatch('pointerdown', { button: 0, isPrimary: true, pointerId: 2, clientX: 150, clientY: 18 });
  h.win.dispatch('pointermove', { pointerId: 2, clientX: 307, clientY: 18 });
  assert.equal(h.items()[3].classList.contains('nm69-drop-before'), true);
  h.win.dispatch('pointerup', { pointerId: 2, clientX: 307, clientY: 18 });
  assert.deepEqual(h.ids(), ['t1', 't2', 't5', 't3', 't4']);

  // 3) Drag t1 (rect 0..100) beyond right edge of last tab (x=600)
  const t1 = h.items()[0];
  t1.dispatch('pointerdown', { button: 0, isPrimary: true, pointerId: 3, clientX: 50, clientY: 18 });
  h.win.dispatch('pointermove', { pointerId: 3, clientX: 600, clientY: 18 });
  assert.equal(h.items()[4].classList.contains('nm69-drop-after'), true);
  h.win.dispatch('pointerup', { pointerId: 3, clientX: 600, clientY: 18 });
  assert.deepEqual(h.ids(), ['t2', 't5', 't3', 't4', 't1']);

  // 4) Drag t1 (last) beyond left edge of first tab (x=-20)
  const lastT1 = h.items()[4];
  lastT1.dispatch('pointerdown', { button: 0, isPrimary: true, pointerId: 4, clientX: 460, clientY: 18 });
  h.win.dispatch('pointermove', { pointerId: 4, clientX: -20, clientY: 18 });
  assert.equal(h.items()[0].classList.contains('nm69-drop-before'), true);
  h.win.dispatch('pointerup', { pointerId: 4, clientX: -20, clientY: 18 });
  assert.deepEqual(h.ids(), ['t1', 't2', 't5', 't3', 't4']);
});

test('movement below 6px does not reorder and allows normal click activation; close button and middle-click ignore drag', () => {
  const h = createHarness(makeFiveTabs());

  // Micro movement (4px < 6px) on tab 3
  const t3 = h.items()[2];
  t3.dispatch('pointerdown', { button: 0, isPrimary: true, pointerId: 10, clientX: 250, clientY: 18 });
  h.win.dispatch('pointermove', { pointerId: 10, clientX: 254, clientY: 18 });
  assert.equal(t3.classList.contains('nm69-dragging'), false);
  h.win.dispatch('pointerup', { pointerId: 10, clientX: 254, clientY: 18 });
  assert.deepEqual(h.ids(), ['t1', 't2', 't3', 't4', 't5']);
  assert.equal(h.countWinListeners(), 0);
  // Click after sub-threshold press activates tab 3 normally
  t3.dispatch('click', { button: 0 });
  assert.equal(h.app.activeTabId, 't3');

  // pointerdown on .tab-close-btn never starts drag
  const closeBtn = h.items()[4].children.find(c => c.className === 'tab-close-btn');
  closeBtn.dispatch('pointerdown', { button: 0, isPrimary: true, pointerId: 11, clientX: 500, clientY: 18 });
  assert.equal(h.countWinListeners(), 0);

  // middle-click (button 1) never starts drag
  h.items()[1].dispatch('pointerdown', { button: 1, isPrimary: true, pointerId: 12, clientX: 150, clientY: 18 });
  assert.equal(h.countWinListeners(), 0);
});

test('Escape, pointercancel, and mid-drag renderTabBar cleanly cancel without moving tabs or leaking listeners', () => {
  const h = createHarness(makeFiveTabs());

  // Escape cancels drag
  const t5 = h.items()[4];
  t5.dispatch('pointerdown', { button: 0, isPrimary: true, pointerId: 20, clientX: 460, clientY: 18 });
  h.win.dispatch('pointermove', { pointerId: 20, clientX: 120, clientY: 18 });
  assert.equal(t5.classList.contains('nm69-dragging'), true);
  const esc = h.win.dispatch('keydown', { key: 'Escape' });
  assert.equal(esc.prevented, true);
  assert.deepEqual(h.ids(), ['t1', 't2', 't3', 't4', 't5']);
  assert.equal(h.countWinListeners(), 0);
  assert.equal(h.items().some(el => el.classList.contains('nm69-dragging') || el.classList.contains('nm69-drop-before') || el.classList.contains('nm69-drop-after')), false);

  // pointercancel cancels drag
  const t4 = h.items()[3];
  t4.dispatch('pointerdown', { button: 0, isPrimary: true, pointerId: 21, clientX: 350, clientY: 18 });
  h.win.dispatch('pointermove', { pointerId: 21, clientX: 120, clientY: 18 });
  h.win.dispatch('pointercancel', { pointerId: 21 });
  assert.deepEqual(h.ids(), ['t1', 't2', 't3', 't4', 't5']);
  assert.equal(h.countWinListeners(), 0);

  // Mid-drag renderTabBar() cleans up previous window listeners safely
  const t2 = h.items()[1];
  t2.dispatch('pointerdown', { button: 0, isPrimary: true, pointerId: 22, clientX: 150, clientY: 18 });
  h.win.dispatch('pointermove', { pointerId: 22, clientX: 350, clientY: 18 });
  assert.ok(h.countWinListeners() > 0);
  h.app.renderTabBar();
  assert.equal(h.countWinListeners(), 0);
  assert.equal(h.body.classList.contains('nm69-tab-reordering'), false);
});

test('reordering tabs in a .glk workspace bundle sets _workspaceBundleDirty = true', () => {
  const bundlePath = '/Users/demo/schede mix.glk';
  const h = createHarness(makeFiveTabs(bundlePath));
  h.app.setWorkspaceBundle({ filePath: bundlePath, fileName: 'schede mix.glk' }, false);
  assert.equal(h.app._workspaceBundleDirty, false);

  // Dragging tab 5 back onto its own slot is a no-op
  const t5Own = h.items()[4];
  t5Own.dispatch('pointerdown', { button: 0, isPrimary: true, pointerId: 30, clientX: 460, clientY: 18 });
  h.win.dispatch('pointermove', { pointerId: 30, clientX: 470, clientY: 18 });
  h.win.dispatch('pointerup', { pointerId: 30, clientX: 470, clientY: 18 });
  assert.deepEqual(h.ids(), ['t1', 't2', 't3', 't4', 't5']);
  assert.equal(h.app._workspaceBundleDirty, false);

  // Dragging tab 5 to right half of tab 2 reorders and marks bundle dirty
  const t5 = h.items()[4];
  t5.dispatch('pointerdown', { button: 0, isPrimary: true, pointerId: 31, clientX: 460, clientY: 18 });
  h.win.dispatch('pointermove', { pointerId: 31, clientX: 180, clientY: 18 });
  h.win.dispatch('pointerup', { pointerId: 31, clientX: 180, clientY: 18 });
  assert.deepEqual(h.ids(), ['t1', 't2', 't5', 't3', 't4']);
  assert.equal(h.app._workspaceBundleDirty, true);
  assert.equal(h.app.scheduled, 1);
});

test('auto-scrolls #tabs-list horizontally when dragging near the left or right edge', () => {
  const h = createHarness(makeFiveTabs(), { scrollWidth: 800, clientWidth: 300 });
  const t5 = h.items()[4];
  h.tabsHost.scrollLeft = 40;
  t5.dispatch('pointerdown', { button: 0, isPrimary: true, pointerId: 40, clientX: 460, clientY: 18 });
  h.win.dispatch('pointermove', { pointerId: 40, clientX: 295, clientY: 18 });
  assert.equal(h.tabsHost.scrollLeft, 54);
  h.win.dispatch('pointermove', { pointerId: 40, clientX: 10, clientY: 18 });
  assert.equal(h.tabsHost.scrollLeft, 40);
  h.win.dispatch('pointercancel', { pointerId: 40 });
  assert.equal(h.countWinListeners(), 0);
});
