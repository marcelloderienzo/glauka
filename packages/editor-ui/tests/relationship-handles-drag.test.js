'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const composeStateSource = require('./helpers/compose-state-source.cjs');

const ROOT = path.resolve(__dirname, '../../..');

function makeElement(id = '') {
  const listeners = new Map();
  const classes = new Set();
  const captured = new Set();
  return {
    id,
    value: '',
    textContent: '',
    style: { cursor: 'grab' },
    dataset: {},
    classList: {
      add(c) { classes.add(c); },
      remove(c) { classes.delete(c); },
      contains(c) { return classes.has(c); }
    },
    addEventListener(type, fn, opts) {
      const key = type + ':' + (opts === true || opts?.capture ? 'capture' : 'bubble');
      if (!listeners.has(key)) listeners.set(key, []);
      listeners.get(key).push(fn);
    },
    dispatch(type, event = {}) {
      const ev = {
        type,
        button: 0,
        pointerId: 1,
        pointerType: 'mouse',
        clientX: 0,
        clientY: 0,
        ctrlKey: false,
        metaKey: false,
        shiftKey: false,
        altKey: false,
        key: '',
        target: this,
        defaultPrevented: false,
        stopped: false,
        preventDefault() { this.defaultPrevented = true; },
        stopImmediatePropagation() { this.stopped = true; },
        ...event
      };
      for (const phase of ['capture', 'bubble']) {
        for (const fn of listeners.get(type + ':' + phase) || []) {
          fn(ev);
          if (ev.stopped) return ev;
        }
      }
      return ev;
    },
    setPointerCapture(id) { captured.add(id); },
    releasePointerCapture(id) { captured.delete(id); },
    hasPointerCapture(id) { return captured.has(id); },
    focus() {},
    select() {},
    blur() {},
    replaceChildren() {},
    after() {},
    append() {},
    closest() { return null; }
  };
}

function createHarness(platform = 'desktop-shared') {
  const editorDir = path.join(ROOT, 'apps', platform, 'editor');
  const read = (file) => fs.readFileSync(path.join(editorDir, file), 'utf8');
  const elements = new Map();
  const getEl = (id) => {
    if (!elements.has(id)) elements.set(id, makeElement(id));
    return elements.get(id);
  };
  const canvas = getEl('mindmap-canvas');
  canvas.clientWidth = 1200;
  canvas.clientHeight = 800;
  canvas.getContext = () => ({
    save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {},
    bezierCurveTo() {}, arc() {}, stroke() {}, fill() {}, closePath() {},
    setLineDash() {}, measureText: (t) => ({ width: String(t).length * 7 }),
    fillText() {}, arcTo() {}, setTransform() {}, clearRect() {}
  });
  const docListeners = new Map();
  const document = {
    body: makeElement('body'),
    documentElement: { lang: 'it' },
    hidden: false,
    getElementById: getEl,
    createElement: (tag) => makeElement(tag),
    addEventListener(type, fn, opts) {
      const key = type + ':' + (opts === true || opts?.capture ? 'capture' : 'bubble');
      if (!docListeners.has(key)) docListeners.set(key, []);
      docListeners.get(key).push(fn);
    },
    dispatch(type, event = {}) {
      const ev = {
        type,
        key: '',
        target: canvas,
        defaultPrevented: false,
        stopped: false,
        preventDefault() { this.defaultPrevented = true; },
        stopImmediatePropagation() { this.stopped = true; },
        ...event
      };
      for (const fn of docListeners.get(type + ':capture') || []) {
        fn(ev);
        if (ev.stopped) return ev;
      }
      return ev;
    }
  };
  const windowObj = {
    document,
    innerWidth: 1200,
    innerHeight: 800,
    devicePixelRatio: 1,
    addEventListener() {},
    requestAnimationFrame: (cb) => { cb(); return 1; },
    cancelAnimationFrame() {},
    performance: { now: () => 0 },
    console,
    Math,
    Date,
    Number,
    String,
    Array,
    Object,
    Set,
    Map,
    WeakSet,
    WeakMap,
    JSON,
    Infinity,
    NaN,
    setTimeout,
    clearTimeout,
    globalThis: null
  };
  windowObj.globalThis = windowObj;
  windowObj.window = windowObj;

  const ctx = vm.createContext(windowObj);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'packages/editor-ui/canvas-geometry.js'), 'utf8'), ctx);
  vm.runInContext(composeStateSource(platform), ctx, {
    filename: 'state.js'
  });
  vm.runInContext(`
    var NeuroMapCore = { continuationSettings: v => v };
    var nm70PreferredGap = () => 150;
    var localStorage = { getItem: () => null, setItem() {} };
    var ColorUtils = { rgba: c => c, lighten: c => c };
    var imageCache = new Map();
    var NeuroMapDrag = { dragIds: () => [], dragAnchor: () => null, preview() {}, clear() {} };
    var OrganicLayoutEngine = class {};
    var NeuroMapApp = class {
      bindUI() {}
      updateStatus() {}
      requestRender() { this.renderCount = (this.renderCount || 0) + 1; }
      recalculateAndRender() { this.requestRender(); }
      markChanged() { this.markChangedCount = (this.markChangedCount || 0) + 1; this.requestRender(); }
      showToast() {}
      closeTab() {}
      deleteSelected() {}
      selectNode() {}
      findHit() { return null; }
    };
  `, ctx);
  vm.runInContext(read('renderer.js'), ctx, { filename: 'renderer.js' });
  vm.runInContext(read('study-canvas-interactions.js'), ctx, { filename: 'study-canvas-interactions.js' });
  vm.runInContext(read('study-interactions.js'), ctx, { filename: 'study-interactions.js' });
  const dragSource = fs.readFileSync(path.join(ROOT, 'packages/editor-ui/drag-preview-preview.js'), 'utf8');
  // Provide minimal wrapper so drag-preview's nmCancelDrag installs onto NeuroMapApp
  vm.runInContext(`
    (function() {
      const clear = () => {};
      const p = NeuroMapApp.prototype;
      ${dragSource.match(/p\.nmCancelDrag=function\(\)\{[\s\S]*?\};/)[0]}
    })();
  `, ctx);

  const { MindMapStateMachine, OrganicCanvasRenderer, NeuroMapApp } = vm.runInContext(
    '({ MindMapStateMachine, OrganicCanvasRenderer, NeuroMapApp })',
    ctx
  );
  const metrics = new Map([
    ['root', { x: 0, y: 0, width: 100, height: 40 }],
    ['a', { x: 100, y: 100, width: 80, height: 40 }],
    ['b', { x: 400, y: 100, width: 80, height: 40 }]
  ]);
  const layout = { nodeLayoutMap: metrics, getLayout: (id) => metrics.get(id) };
  const state = new MindMapStateMachine();
  state.root = {
    id: 'root', text: 'Root', side: 'root',
    children: [
      { id: 'a', text: 'A', side: 'right', parentId: 'root', children: [] },
      { id: 'b', text: 'B', side: 'right', parentId: 'root', children: [] }
    ]
  };
  state.images = [];
  state.relationships = [];
  const rel = state.addRelationship('a', 'b', 'Link', '#f43f5e');
  state.undoStack = [];
  state.redoStack = [];

  const app = new NeuroMapApp();
  app.canvas = canvas;
  app.layout = layout;
  app.state = state;
  app.activeTabId = 'tab1';
  app.tabs = [{ id: 'tab1', state }];
  app.renderer = new OrganicCanvasRenderer(canvas, layout, state);
  app.renderer.camera = { x: 0, y: 0, zoom: 1 };
  app.bindUI();
  app.v5SelectRelation(rel.id);
  return { app, state, rel, layout, metrics, canvas, document, getEl, windowObj };
}

for (const platform of ['desktop-shared', 'android']) {
  test(`${platform}: handle drag records 1 Undo step, preserves cp2, supports undo/redo, cancel rollback, reverse swap and node translation`, () => {
    const h = createHarness(platform);
    const { app, state, rel, metrics, canvas, document, getEl } = h;
    const autoCurve = app.renderer.computeRelationshipCurve(metrics.get('a'), metrics.get('b'), rel);
    assert.equal(rel.controlPoints, undefined);
    assert.equal(autoCurve.isCustom, false);

    // Hit cp1 directly and verify drag across multiple pointermoves creates ONLY 1 Undo entry.
    const hit = app.v5RelationHandleHit(autoCurve.cp1x, autoCurve.cp1y);
    assert.equal(hit?.type, 'relationship-handle');
    assert.equal(hit?.handle, 'cp1');

    canvas.dispatch('pointerdown', { clientX: autoCurve.cp1x, clientY: autoCurve.cp1y, pointerId: 7 });
    canvas.dispatch('pointermove', { clientX: 160, clientY: -40, pointerId: 7 });
    canvas.dispatch('pointermove', { clientX: 180, clientY: -120, pointerId: 7 });
    assert.equal(state.undoStack.length, 0, 'no history push during drag');
    // cp2 must stay anchored to its automatic offset without jumping
    assert.ok(Math.abs((metrics.get('b').x + rel.controlPoints.cp2.dx) - autoCurve.cp2x) <= 0.1);
    assert.ok(Math.abs((metrics.get('b').y + rel.controlPoints.cp2.dy) - autoCurve.cp2y) <= 0.1);

    const plain = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
    canvas.dispatch('pointerup', { clientX: 180, clientY: -120, pointerId: 7 });
    assert.equal(state.undoStack.length, 1, 'exactly 1 Undo step on pointerup');
    assert.deepEqual(plain(rel.controlPoints.cp1), { dx: 80, dy: -220 });

    // Undo restores automatic curve; redo restores sculpted curve.
    assert.equal(state.undo(), true);
    assert.equal(state.relationships[0].controlPoints, undefined);
    assert.equal(state.redo(), true);
    assert.deepEqual(plain(state.relationships[0].controlPoints.cp1), { dx: 80, dy: -220 });

    // Node translation keeps cp1 rigidly attached to node A and cp2 attached to node B.
    const liveRel = state.relationships[0];
    const cp2Before = {
      x: metrics.get('b').x + liveRel.controlPoints.cp2.dx,
      y: metrics.get('b').y + liveRel.controlPoints.cp2.dy
    };
    metrics.set('a', { ...metrics.get('a'), x: 300, y: 20 });
    const shifted = app.renderer.computeRelationshipCurve(metrics.get('a'), metrics.get('b'), liveRel);
    assert.equal(shifted.cp1x, 300 + 80);
    assert.equal(shifted.cp1y, 20 - 220);
    assert.ok(Math.abs(shifted.cp2x - cp2Before.x) <= 0.1);
    assert.ok(Math.abs(shifted.cp2y - cp2Before.y) <= 0.1);

    // Escape rolls back drag with 0 new Undo entries.
    const undoBeforeEsc = state.undoStack.length;
    const savedCp = plain(liveRel.controlPoints);
    canvas.dispatch('pointerdown', { clientX: shifted.cp1x, clientY: shifted.cp1y, pointerId: 8 });
    canvas.dispatch('pointermove', { clientX: 500, clientY: 500, pointerId: 8 });
    document.dispatch('keydown', { key: 'Escape' });
    assert.deepEqual(plain(liveRel.controlPoints), savedCp);
    assert.equal(state.undoStack.length, undoBeforeEsc);

    // nmCancelDrag rolls back drag with 0 new Undo entries.
    canvas.dispatch('pointerdown', { clientX: shifted.cp1x, clientY: shifted.cp1y, pointerId: 9 });
    canvas.dispatch('pointermove', { clientX: -200, clientY: 300, pointerId: 9 });
    app.nmCancelDrag();
    assert.deepEqual(plain(liveRel.controlPoints), savedCp);
    assert.equal(state.undoStack.length, undoBeforeEsc);

    // Reverse swaps fromId <-> toId AND cp1 <-> cp2.
    getEl('v5-rel-reverse').dispatch('click');
    assert.equal(liveRel.fromId, 'b');
    assert.equal(liveRel.toId, 'a');
    assert.deepEqual(plain(liveRel.controlPoints.cp1), savedCp.cp2);
    assert.deepEqual(plain(liveRel.controlPoints.cp2), savedCp.cp1);
  });

  test(`${platform}: panel controls sync lineStyle, arrowStyle, reset curve and Undo/Redo`, () => {
    const h = createHarness(platform);
    const { app, state, metrics, canvas, getEl } = h;
    const rel = state.relationships[0];
    const lineEl = getEl('v5-rel-line-style');
    const arrowEl = getEl('v5-rel-arrow-style');
    const resetEl = getEl('v5-rel-reset-curve');

    // Initial defaults synced on select.
    assert.equal(lineEl.value, 'dashed');
    assert.equal(arrowEl.value, 'end');
    assert.equal(resetEl.disabled, true);

    // Dragging a handle enables #v5-rel-reset-curve.
    const autoCurve = app.renderer.computeRelationshipCurve(metrics.get('a'), metrics.get('b'), rel);
    canvas.dispatch('pointerdown', { clientX: autoCurve.cp1x, clientY: autoCurve.cp1y, pointerId: 21 });
    canvas.dispatch('pointermove', { clientX: 160, clientY: -20, pointerId: 21 });
    canvas.dispatch('pointerup', { clientX: 160, clientY: -20, pointerId: 21 });
    assert.equal(resetEl.disabled, false);
    assert.ok(rel.controlPoints);

    // Cycle all 4 lineStyle values; default 'dashed' removes lineStyle property.
    for (const style of ['solid', 'dotted', 'long-dash']) {
      const beforeUndo = state.undoStack.length;
      lineEl.value = style;
      lineEl.dispatch('change', { target: lineEl });
      assert.equal(rel.lineStyle, style);
      assert.equal(state.undoStack.length, beforeUndo + 1);
    }
    {
      const beforeUndo = state.undoStack.length;
      lineEl.value = 'dashed';
      lineEl.dispatch('change', { target: lineEl });
      assert.equal('lineStyle' in rel, false);
      assert.equal(state.undoStack.length, beforeUndo + 1);
    }

    // Cycle all 3 arrowStyle values; default 'end' removes arrowStyle property.
    for (const arrow of ['none', 'both']) {
      const beforeUndo = state.undoStack.length;
      arrowEl.value = arrow;
      arrowEl.dispatch('change', { target: arrowEl });
      assert.equal(rel.arrowStyle, arrow);
      assert.equal(state.undoStack.length, beforeUndo + 1);
    }
    {
      const beforeUndo = state.undoStack.length;
      arrowEl.value = 'end';
      arrowEl.dispatch('change', { target: arrowEl });
      assert.equal('arrowStyle' in rel, false);
      assert.equal(state.undoStack.length, beforeUndo + 1);
    }

    // Set non-default styles, then reset curve and verify Undo/Redo re-syncs panel.
    lineEl.value = 'dotted';
    lineEl.dispatch('change', { target: lineEl });
    arrowEl.value = 'both';
    arrowEl.dispatch('change', { target: arrowEl });
    const undoBeforeReset = state.undoStack.length;
    resetEl.dispatch('click');
    assert.equal(state.relationships[0].controlPoints, undefined);
    assert.equal(resetEl.disabled, true);
    assert.equal(state.undoStack.length, undoBeforeReset + 1);

    // Undo reset curve -> controlPoints restored, reset button re-enabled.
    assert.equal(state.undo(), true);
    app.updateStatus();
    assert.ok(state.relationships[0].controlPoints);
    assert.equal(resetEl.disabled, false);
    assert.equal(lineEl.value, 'dotted');
    assert.equal(arrowEl.value, 'both');

    // Undo arrowStyle -> 'end', Undo lineStyle -> 'dashed'.
    assert.equal(state.undo(), true);
    app.updateStatus();
    assert.equal(arrowEl.value, 'end');
    assert.equal(state.undo(), true);
    app.updateStatus();
    assert.equal(lineEl.value, 'dashed');

    // Redo back through lineStyle, arrowStyle and reset curve.
    assert.equal(state.redo(), true);
    app.updateStatus();
    assert.equal(lineEl.value, 'dotted');
    assert.equal(state.redo(), true);
    app.updateStatus();
    assert.equal(arrowEl.value, 'both');
    assert.equal(state.redo(), true);
    app.updateStatus();
    assert.equal(state.relationships[0].controlPoints, undefined);
    assert.equal(resetEl.disabled, true);
  });
}
