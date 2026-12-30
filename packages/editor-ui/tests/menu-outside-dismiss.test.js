'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '../../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n?/g, '\n');

function matchesSingle(el, token) {
  let rest = token.trim();
  if (!rest) return false;
  const notMatch = [];
  rest = rest.replace(/:not\(([^)]+)\)/g, (_, inner) => {
    notMatch.push(inner.trim());
    return '';
  });
  let tag = null;
  const tagMatch = rest.match(/^[a-zA-Z0-9_-]+/);
  if (tagMatch) {
    tag = tagMatch[0].toLowerCase();
    rest = rest.slice(tag.length);
  }
  const idMatch = rest.match(/#([a-zA-Z0-9_-]+)/);
  if (idMatch) {
    if (el.id !== idMatch[1]) return false;
    rest = rest.replace(idMatch[0], '');
  }
  const classes = [...rest.matchAll(/\.([a-zA-Z0-9_-]+)/g)].map((m) => m[1]);
  for (const cls of classes) {
    if (!el.classList.contains(cls)) return false;
  }
  rest = rest.replace(/\.[a-zA-Z0-9_-]+/g, '');
  for (const attr of [...rest.matchAll(/\[([^\]=]+)(?:=["']?([^"'\]]+)["']?)?\]/g)]) {
    const name = attr[1].trim();
    const val = attr[2];
    const actual = el.getAttribute(name);
    if (name === 'open') {
      if (!el.open && actual === null) return false;
    } else if (name === 'hidden') {
      if (!el.hidden && actual === null) return false;
    } else if (val === undefined) {
      if (actual === null && !(name in el.attributes)) return false;
    } else if (actual !== val) {
      return false;
    }
  }
  if (tag && el.tagName.toLowerCase() !== tag) return false;
  for (const neg of notMatch) {
    if (matchesSingle(el, neg)) return false;
  }
  return true;
}

function createHarness() {
  const byId = new Map();
  let nextTimerId = 1;
  const timers = new Map();

  class EventTargetNode {
    constructor() {
      this._cap = new Map();
      this._bub = new Map();
    }
    addEventListener(type, fn, opts) {
      const cap = typeof opts === 'boolean' ? opts : Boolean(opts && opts.capture);
      const map = cap ? this._cap : this._bub;
      if (!map.has(type)) map.set(type, []);
      map.get(type).push(fn);
    }
    removeEventListener(type, fn, opts) {
      const cap = typeof opts === 'boolean' ? opts : Boolean(opts && opts.capture);
      const map = cap ? this._cap : this._bub;
      if (!map.has(type)) return;
      map.set(type, map.get(type).filter((cb) => cb !== fn));
    }
    listenerCount(type, cap) {
      const map = cap ? this._cap : this._bub;
      return (map.get(type) || []).length;
    }
  }

  class Element extends EventTargetNode {
    constructor(tag = 'div', id = '', className = '') {
      super();
      this.nodeType = 1;
      this.tagName = tag.toUpperCase();
      this.children = [];
      this.parentElement = null;
      this.dataset = {};
      this.attributes = {};
      this.style = { setProperty() {}, removeProperty() {} };
      this.hidden = false;
      this.open = false;
      this.value = '';
      this.tabIndex = 0;
      const cls = new Set(String(className).split(/\s+/).filter(Boolean));
      this.classList = {
        add: (...names) => names.forEach((n) => cls.add(n)),
        remove: (...names) => names.forEach((n) => cls.delete(n)),
        contains: (name) => cls.has(name),
        toggle: (name, force) => {
          const on = force === undefined ? !cls.has(name) : Boolean(force);
          if (on) cls.add(name);
          else cls.delete(name);
          return on;
        },
      };
      this.id = id;
    }
    set id(v) {
      this._id = String(v || '');
      if (this._id) byId.set(this._id, this);
    }
    get id() {
      return this._id || '';
    }
    append(...nodes) {
      for (const n of nodes) {
        if (!n) continue;
        if (n.parentElement) {
          n.parentElement.children = n.parentElement.children.filter((c) => c !== n);
        }
        n.parentElement = this;
        this.children.push(n);
      }
    }
    setAttribute(k, v) {
      this.attributes[k] = String(v);
      if (k === 'open') this.open = true;
      if (k === 'hidden') this.hidden = true;
    }
    removeAttribute(k) {
      delete this.attributes[k];
      if (k === 'open') this.open = false;
      if (k === 'hidden') this.hidden = false;
    }
    getAttribute(k) {
      if (k === 'id') return this.id || null;
      if (k === 'open') return this.open ? '' : null;
      if (k === 'hidden') return this.hidden ? '' : null;
      if (Object.prototype.hasOwnProperty.call(this.attributes, k)) return this.attributes[k];
      if (k.startsWith('data-')) {
        const camel = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
        if (Object.prototype.hasOwnProperty.call(this.dataset, camel)) return String(this.dataset[camel]);
      }
      return null;
    }
    hasAttribute(k) {
      return this.getAttribute(k) !== null;
    }
    contains(other) {
      for (let cur = other; cur; cur = cur.parentElement) {
        if (cur === this) return true;
      }
      return false;
    }
    matches(selector) {
      return String(selector)
        .split(',')
        .some((part) => matchesSingle(this, part));
    }
    closest(selector) {
      for (let cur = this; cur; cur = cur.parentElement) {
        if (typeof cur.matches === 'function' && cur.matches(selector)) return cur;
      }
      return null;
    }
    querySelectorAll(selector) {
      const out = [];
      const walk = (node) => {
        for (const ch of node.children) {
          if (ch.matches(selector)) out.push(ch);
          walk(ch);
        }
      };
      walk(this);
      return out;
    }
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    }
    focus() {}
    setPointerCapture() {}
    hasPointerCapture() {
      return false;
    }
    releasePointerCapture() {}
    getBoundingClientRect() {
      return { left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600 };
    }
  }

  class Doc extends EventTargetNode {
    constructor() {
      super();
      this.documentElement = { lang: 'it', dataset: {} };
      this.body = new Element('body');
    }
    getElementById(id) {
      return byId.get(id) || null;
    }
    querySelectorAll(selector) {
      return this.body.querySelectorAll(selector);
    }
    querySelector(selector) {
      return this.body.querySelector(selector);
    }
    createElement(tag) {
      return new Element(tag);
    }
  }

  const document = new Doc();
  const make = (tag, id = '', cls = '') => {
    const el = new Element(tag, id, cls);
    document.body.append(el);
    return el;
  };

  // Required baseline DOM expected by app-bind-ui.js & app-context-find.js
  const canvas = make('canvas', 'mindmap-canvas');
  const inlineContainer = make('div', 'inline-editor-container');
  const inlineInput = new Element('textarea', 'inline-editor-input');
  inlineContainer.append(inlineInput);

  make('input', 'find-query');
  make('button', 'find-close');
  make('div', 'find-results');
  make('div', 'find-overlay', 'hidden');
  make('div', 'shortcuts-panel', 'hidden');
  make('div', 'paste-modal', 'hidden');
  make('textarea', 'paste-modal-textarea');
  make('div', 'dropzone-overlay', 'hidden');
  make('input', 'node-image-input', 'hidden');
  make('input', 'file-import-input', 'hidden');
  make('input', 'img-width-slider');
  make('input', 'threshold-slider');
  make('input', 'menu-threshold-slider');
  make('input', 'nm67-compact-slider');

  // Context menu & anchored side panels / modals
  const contextMenu = make('div', 'context-menu', 'hidden');
  const ctxNodeGroup = new Element('div', 'ctx-group-node');
  const ctxImageGroup = new Element('div', 'ctx-group-image', 'hidden');
  const ctxNodeBtn = new Element('button', 'ctx-copy', 'ctx-item');
  ctxNodeGroup.append(ctxNodeBtn);
  const ctxNodeTitle = new Element('div', 'ctx-node-title');
  const ctxImgModeLbl = new Element('span', 'ctx-img-toggle-mode-label');
  const ctxImgZLbl = new Element('span', 'ctx-img-toggle-zlayer-label');
  contextMenu.append(ctxNodeTitle, ctxNodeGroup, ctxImageGroup, ctxImgModeLbl, ctxImgZLbl);

  // Topbar triggers + 6 dropdowns + recent submenu
  const topChrome = make('div', '', 'top-chrome');
  const triggers = {};
  const dropdowns = {};
  for (const name of ['file', 'edit', 'insert', 'view', 'tools', 'help']) {
    const trig = new Element('button', 'btn-menu-' + name, 'btn-ui');
    trig.dataset.dropdownTarget = 'dropdown-' + name;
    const span = new Element('span');
    span.textContent = name;
    trig.append(span);
    topChrome.append(trig);
    triggers[name] = trig;

    const panel = new Element('div', 'dropdown-' + name, 'dropdown-panel hidden');
    const item = new Element('button', 'item-' + name, 'dropdown-item');
    panel.append(item);
    document.body.append(panel);
    dropdowns[name] = panel;
  }
  const recentBtn = new Element('button', 'menu-open-recent', 'dropdown-item');
  dropdowns.file.append(recentBtn);
  const recentSubmenu = make('div', 'nm-recent-submenu', 'nm-recent-submenu hidden');
  const recentRow = new Element('button', 'recent-row-1', 'nm-recent-item');
  recentSubmenu.append(recentRow);

  // Secondary transient popovers in scope
  const chromeMore = new Element('details', 'gl-chrome-more');
  const chromeMoreSummary = new Element('summary');
  const chromeMoreItem = new Element('button', 'nm6-plan-button');
  chromeMore.append(chromeMoreSummary, chromeMoreItem);
  topChrome.append(chromeMore);

  const googleBtn = new Element('button', 'gl-google-account-quick');
  topChrome.append(googleBtn);
  const googleMenu = make('div', 'gl-google-account-menu');
  googleMenu.hidden = true;
  const googleMenuItem = new Element('button');
  googleMenu.append(googleMenuItem);

  const presetWrap = make('div', 'v6-preset-wrap');
  const presetTrigger = new Element('button', 'v6-preset-trigger');
  const presetMenu = new Element('div', 'v6-preset-menu', 'hidden');
  presetWrap.append(presetTrigger, presetMenu);

  const navDisclosure = make('details', 'nm616-nav-disclosure');
  const navDisclosureSummary = new Element('summary');
  navDisclosure.append(navDisclosureSummary);
  document.body.append(navDisclosure);

  const highlightPicker = make('details', 'nm-text-highlight-picker');
  const highlightSwatch = new Element('button', 'highlight-yellow');
  highlightPicker.append(highlightSwatch);

  const branchPicker = make('details', 'nm54-branch-picker');
  const branchBtn = new Element('button', 'branch-style-a');
  branchPicker.append(branchBtn);

  // Anchored side panels + modals (must NEVER close on outside pointerdown)
  const inspectorSidebar = make('aside', 'inspector-sidebar');
  const layoutHud = make('aside', '', 'hud-bottom-left');
  const cloudDialog = make('div', 'gl-cloud-dialog', 'gl-cloud-docked');
  const aiStudio = make('aside', 'nm-ai-studio');
  const learnPanel = make('aside', 'nm-learn-panel');
  const knowledgePanel = make('aside', 'nm-knowledge-panel');
  const insertPanel = make('aside', 'nm-insert-panel');
  const imageControls = make('aside', 'image-controls');
  const drawingToolbar = make('aside', 'nm-drawing-toolbar');
  const viewOverlay = make('div', 'nm-view-overlay');
  const assetsPanel = make('div', 'nm62-assets');
  const decisionOverlay = make('div', 'nm-decision-overlay');
  const notesOverlay = make('div', 'nm67-notes-overlay');
  const dockBtn = make('button', 'dock-unrelated-btn');

  // Build class combining exact app-context-find.js and app-bind-ui.js fragments
  const contextFindSrc = read('apps/desktop-shared/editor/app-context-find.js');
  const bindUiSrc = read('apps/desktop-shared/editor/app-bind-ui.js');
  const compiledScript = `
    class NeuroMapApp {
      constructor() {
        this.canvas = document.getElementById('mindmap-canvas');
        this.drag = null;
        this.relationshipSourceId = null;
        this.editorNodeId = null;
        this.renderer = { camera: { x: 0, y: 0, zoom: 1 }, screenToWorld: (x, y) => ({ x, y }) };
        this.layout = { editingLabel: null, getLayout: () => null };
        this.io = {};
        this.state = {
          root: { id: 'root', text: 'Root', viewMode: 'mindmap', children: [] },
          selectedNodeId: 'root',
          selectedNodeIds: ['root'],
          selectedImageId: null,
          findNode: () => ({ id: 'n1', text: 'Node 1' }),
          findImage: () => null,
          addRelationship() {},
          pushHistory() {},
        };
        this.calls = { clearSelection: 0, selectNode: 0, closeEditor: 0, contextMenu: 0 };
      }
      findHit() { return null; }
      clearSelection() { this.calls.clearSelection++; }
      selectNode() { this.calls.selectNode++; }
      selectImage() {}
      closeEditor() { this.calls.closeEditor++; }
      positionEditor() {}
      markChanged() {}
      requestRender() {}
      recalculateAndRender() {}
      showToast() {}
${contextFindSrc}
${bindUiSrc}
    }
    NeuroMapApp;
  `;

  // Ensure both fragments compose and compile cleanly in strict VM context
  new vm.Script(compiledScript, { filename: 'menu-outside-dismiss-test.js' });

  const sandbox = {
    document,
    window: { addEventListener() {}, removeEventListener() {} },
    globalThis: null,
    innerWidth: 1280,
    innerHeight: 800,
    HARMONIC_PALETTE: [],
    setTimeout: (fn) => {
      const id = nextTimerId++;
      timers.set(id, fn);
      return id;
    },
    clearTimeout: (id) => {
      timers.delete(id);
    },
  };
  sandbox.globalThis = sandbox;
  sandbox.window.document = document;

  const NeuroMapApp = vm.runInNewContext(compiledScript, sandbox);
  // Mirror menu-ux.js's hideMenus wrapper so #nm-recent-submenu closes when hideMenus() runs.
  const baseHideMenus = NeuroMapApp.prototype.hideMenus;
  NeuroMapApp.prototype.hideMenus = function (...args) {
    document.getElementById('nm-recent-submenu')?.classList.add('hidden');
    document.getElementById('menu-open-recent')?.setAttribute('aria-expanded', 'false');
    return baseHideMenus.apply(this, args);
  };
  const app = new NeuroMapApp();

  function dispatchEvent(target, type, init = {}) {
    const pathChain = [];
    for (let cur = target; cur; cur = cur.parentElement) pathChain.unshift(cur);
    const fullChain = [document, ...pathChain];

    const ev = {
      type,
      target,
      currentTarget: null,
      button: init.button ?? 0,
      clientX: init.clientX ?? 100,
      clientY: init.clientY ?? 100,
      pointerId: init.pointerId ?? 1,
      ctrlKey: Boolean(init.ctrlKey),
      metaKey: Boolean(init.metaKey),
      altKey: Boolean(init.altKey),
      shiftKey: Boolean(init.shiftKey),
      isComposing: false,
      defaultPrevented: false,
      _stopped: false,
      _stoppedImmediate: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
      stopPropagation() {
        this._stopped = true;
      },
      stopImmediatePropagation() {
        this._stopped = true;
        this._stoppedImmediate = true;
      },
    };

    // Capture phase (document -> target)
    for (const node of fullChain) {
      const listeners = [...(node._cap.get(type) || [])];
      ev.currentTarget = node;
      for (const fn of listeners) {
        fn(ev);
        if (ev._stoppedImmediate) break;
      }
      if (ev._stopped) return ev;
    }

    // Bubble phase (target -> document)
    for (let i = fullChain.length - 1; i >= 0; i--) {
      const node = fullChain[i];
      const listeners = [...(node._bub.get(type) || [])];
      ev.currentTarget = node;
      for (const fn of listeners) {
        fn(ev);
        if (ev._stoppedImmediate) break;
      }
      if (ev._stopped) return ev;
    }

    return ev;
  }

  return {
    app,
    document,
    canvas,
    triggers,
    dropdowns,
    recentSubmenu,
    recentRow,
    contextMenu,
    ctxNodeBtn,
    chromeMore,
    chromeMoreItem,
    googleBtn,
    googleMenu,
    googleMenuItem,
    presetMenu,
    presetTrigger,
    navDisclosure,
    navDisclosureSummary,
    highlightPicker,
    highlightSwatch,
    branchPicker,
    branchBtn,
    dockBtn,
    panels: [
      inspectorSidebar,
      layoutHud,
      cloudDialog,
      aiStudio,
      learnPanel,
      knowledgePanel,
      insertPanel,
      imageControls,
      drawingToolbar,
      viewOverlay,
      assetsPanel,
      decisionOverlay,
      notesOverlay,
    ],
    timers,
    dispatchEvent,
  };
}

test('capture pointerdown outside closes all transient topbar dropdowns, context menu and secondary popovers without needing click', () => {
  const h = createHarness();
  h.app.bindUI();

  // Simulate another capture listener on canvas calling stopImmediatePropagation (like area-selection / drawing / relation)
  let canvasFollowupRan = 0;
  h.canvas.addEventListener('pointerdown', (e) => {
    canvasFollowupRan++;
    e.stopImmediatePropagation();
  }, true);

  for (const name of ['file', 'edit', 'insert', 'view', 'tools', 'help']) {
    h.dropdowns[name].classList.remove('hidden');
    // Dispatch pointerdown ONLY (e.g. trackpad micro-drag where browser never emits click)
    h.dispatchEvent(h.canvas, 'pointerdown', { button: 0 });
    assert.equal(
      h.dropdowns[name].classList.contains('hidden'),
      true,
      `dropdown-${name} must close on outside pointerdown even when no click follows`
    );
    h.dispatchEvent(h.canvas, 'click', { button: 0 });
  }
  assert.equal(canvasFollowupRan, 0, 'dismissing a dropdown on canvas left-click must consume canvas pointerdown');
  assert.equal(h.app.calls.clearSelection, 0, 'dismissing click must not clear node selection');
  assert.equal(h.app.drag, null, 'dismissing click must not start canvas pan drag');

  // Test secondary popovers too: #nm-recent-submenu, #context-menu, #gl-chrome-more, #gl-google-account-menu, #v6-preset-menu, #nm616-nav-disclosure, #nm-text-highlight-picker, #nm54-branch-picker
  h.dropdowns.file.classList.remove('hidden');
  h.recentSubmenu.classList.remove('hidden');
  h.contextMenu.classList.remove('hidden');
  h.chromeMore.open = true;
  h.googleMenu.hidden = false;
  h.presetMenu.classList.remove('hidden');
  h.navDisclosure.open = true;
  h.highlightPicker.open = true;
  h.branchPicker.open = true;

  h.dispatchEvent(h.canvas, 'pointerdown', { button: 0 });
  h.dispatchEvent(h.canvas, 'click', { button: 0 });

  assert.equal(h.dropdowns.file.classList.contains('hidden'), true);
  assert.equal(h.recentSubmenu.classList.contains('hidden'), true);
  assert.equal(h.contextMenu.classList.contains('hidden'), true);
  assert.equal(h.chromeMore.open, false);
  assert.equal(h.googleMenu.hidden, true);
  assert.equal(h.googleBtn.getAttribute('aria-expanded'), 'false');
  assert.equal(h.presetMenu.classList.contains('hidden'), true);
  assert.equal(h.navDisclosure.open, false);
  assert.equal(h.highlightPicker.open, false);
  assert.equal(h.branchPicker.open, false);
  assert.equal(h.app.calls.clearSelection, 0);

  // Subsequent canvas click (with no menu open) executes normally
  h.dispatchEvent(h.canvas, 'pointerdown', { button: 0 });
  assert.equal(canvasFollowupRan, 1, 'normal canvas left-click must run once no menu was open');
  assert.equal(h.timers.size, 0, 'no dangling suppression timers remain');

  // Trackpad micro-drag case: pointerdown closes menu without any follow-up click; next gesture still works cleanly
  h.dropdowns.tools.classList.remove('hidden');
  h.dispatchEvent(h.canvas, 'pointerdown', { button: 0 });
  assert.equal(h.dropdowns.tools.classList.contains('hidden'), true);
  assert.equal(canvasFollowupRan, 1, 'dismissing pointerdown did not reach canvas handler');
  h.dispatchEvent(h.canvas, 'pointerdown', { button: 0 });
  h.dispatchEvent(h.canvas, 'click', { button: 0 });
  assert.equal(canvasFollowupRan, 2, 'next pointerdown clears pending click-suppression timer and proceeds');
  assert.equal(h.timers.size, 0, 'no dangling suppression timers remain after micro-drag');
});

test('right-click (button 2) outside closes open menu without stopping propagation or preventing default contextmenu', () => {
  const h = createHarness();
  h.app.bindUI();

  let nodeRightClickSawEvent = 0;
  let canvasPointerDownRight = 0;
  h.canvas.addEventListener('pointerdown', (e) => {
    if (e.button === 2) canvasPointerDownRight++;
  });
  h.canvas.addEventListener('contextmenu', () => {
    nodeRightClickSawEvent++;
  });

  h.contextMenu.classList.remove('hidden');
  h.dropdowns.edit.classList.remove('hidden');

  const pd = h.dispatchEvent(h.canvas, 'pointerdown', { button: 2 });
  assert.equal(h.contextMenu.classList.contains('hidden'), true, 'prior context menu must close');
  assert.equal(h.dropdowns.edit.classList.contains('hidden'), true, 'open topbar menu must close');
  assert.equal(pd.defaultPrevented, false, 'right-click must NOT call preventDefault()');
  assert.equal(pd._stoppedImmediate, false, 'right-click must NOT call stopImmediatePropagation()');
  assert.equal(canvasPointerDownRight, 1, 'canvas right-button pointerdown must still reach listeners');

  h.dispatchEvent(h.canvas, 'contextmenu', { button: 2 });
  assert.equal(nodeRightClickSawEvent, 1, 'new contextmenu on second node must open on the very first right-click');
});

test('clicking inside menus, triggers, or unrelated UI behaves accurately without double-toggle', () => {
  const h = createHarness();
  h.app.bindUI();

  // Clicking the File trigger opens dropdown-file
  h.dispatchEvent(h.triggers.file, 'pointerdown', { button: 0 });
  h.dispatchEvent(h.triggers.file, 'click', { button: 0 });
  assert.equal(h.dropdowns.file.classList.contains('hidden'), false);

  // Clicking inside #nm-recent-submenu keeps dropdown-file and recent submenu open
  h.recentSubmenu.classList.remove('hidden');
  h.dispatchEvent(h.recentRow, 'pointerdown', { button: 0 });
  assert.equal(h.dropdowns.file.classList.contains('hidden'), false);
  assert.equal(h.recentSubmenu.classList.contains('hidden'), false);

  // Clicking the SAME trigger closes dropdown-file cleanly without reopening
  h.dispatchEvent(h.triggers.file, 'pointerdown', { button: 0 });
  h.dispatchEvent(h.triggers.file, 'click', { button: 0 });
  assert.equal(h.dropdowns.file.classList.contains('hidden'), true, 're-clicking open trigger must close it cleanly');

  // Clicking inside each picker keeps that <details> open (and closes any other open picker)
  h.branchPicker.open = true;
  h.dispatchEvent(h.branchBtn, 'pointerdown', { button: 0 });
  assert.equal(h.branchPicker.open, true);

  h.highlightPicker.open = true;
  h.dispatchEvent(h.highlightSwatch, 'pointerdown', { button: 0 });
  assert.equal(h.highlightPicker.open, true);
  assert.equal(h.branchPicker.open, false);

  // Open File via trigger -> closes unrelated open pickers cleanly
  h.dispatchEvent(h.triggers.file, 'pointerdown', { button: 0 });
  h.dispatchEvent(h.triggers.file, 'click', { button: 0 });
  assert.equal(h.dropdowns.file.classList.contains('hidden'), false);
  assert.equal(h.highlightPicker.open, false, 'trigger click closes unrelated pickers cleanly');

  h.dispatchEvent(h.triggers.edit, 'pointerdown', { button: 0 });
  h.dispatchEvent(h.triggers.edit, 'click', { button: 0 });
  assert.equal(h.dropdowns.file.classList.contains('hidden'), true);
  assert.equal(h.dropdowns.edit.classList.contains('hidden'), false);

  // Clicking an unrelated UI button (even if its click stops propagation) still closes menus on pointerdown AND runs the UI button click
  let dockClicks = 0;
  h.dockBtn.addEventListener('click', (e) => {
    dockClicks++;
    e.stopPropagation();
  });
  h.dispatchEvent(h.dockBtn, 'pointerdown', { button: 0 });
  assert.equal(h.dropdowns.edit.classList.contains('hidden'), true, 'menu closes immediately on pointerdown on UI button');
  h.dispatchEvent(h.dockBtn, 'click', { button: 0 });
  assert.equal(dockClicks, 1, 'unrelated UI button still receives its click on first press');
});

test('strict boundary: outside clicks never close anchored side panels, modals, or embedded navigation disclosure', () => {
  const h = createHarness();
  h.app.bindUI();

  // Put navDisclosure inside #nm614-navigation-flyout (embedded case)
  const flyout = h.document.createElement('aside');
  flyout.id = 'nm614-navigation-flyout';
  flyout.append(h.navDisclosure);
  h.document.body.append(flyout);
  h.navDisclosure.open = true;

  // Snapshot original state of all side panels & modals (all open, none hidden/collapsed)
  for (const panel of h.panels) {
    panel.hidden = false;
    panel.classList.remove('hidden', 'collapsed');
  }

  // Open a dropdown, then click canvas outside
  h.dropdowns.view.classList.remove('hidden');
  h.dispatchEvent(h.canvas, 'pointerdown', { button: 0 });
  h.dispatchEvent(h.canvas, 'click', { button: 0 });

  assert.equal(h.dropdowns.view.classList.contains('hidden'), true, 'dropdown closes');
  assert.equal(h.navDisclosure.open, true, 'embedded disclosure inside navigation flyout stays untouched');
  for (const panel of h.panels) {
    assert.equal(panel.hidden, false, `${panel.id || panel.classList} must remain unhidden`);
    assert.equal(panel.classList.contains('hidden'), false, `${panel.id || panel.classList} must not gain .hidden`);
    assert.equal(panel.classList.contains('collapsed'), false, `${panel.id || panel.classList} must not gain .collapsed`);
  }
});

test('bindUI idempotency: repeated calls do not register duplicate capture or toggle listeners', () => {
  const h = createHarness();
  const baseCapPointerdown = h.document.listenerCount('pointerdown', true);
  const baseCapClick = h.document.listenerCount('click', true);
  const baseBubClick = h.document.listenerCount('click', false);

  h.app.bindUI();
  const afterFirstCapPd = h.document.listenerCount('pointerdown', true);
  const afterFirstCapClk = h.document.listenerCount('click', true);
  const afterFirstBubClk = h.document.listenerCount('click', false);

  assert.equal(afterFirstCapPd - baseCapPointerdown, 1, 'exactly one capture pointerdown listener added');
  assert.equal(afterFirstCapClk - baseCapClick, 1, 'exactly one capture click-suppress listener added');

  h.app.bindUI();
  h.app.bindUI();

  assert.equal(h.document.listenerCount('pointerdown', true), afterFirstCapPd, 'repeated bindUI adds zero extra capture pointerdown listeners');
  assert.equal(h.document.listenerCount('click', true), afterFirstCapClk, 'repeated bindUI adds zero extra capture click listeners');
  assert.equal(h.document.listenerCount('click', false), afterFirstBubClk, 'repeated bindUI adds zero extra bubble click listeners');
});

test('shared popover modules use capture-phase outside dismiss and menu-item clicks dismiss menus', () => {
  const topbarCuration = read('packages/editor-ui/topbar-curation.js');
  assert.match(
    topbarCuration,
    /more\.dataset\.nmOutsideBound[\s\S]*addEventListener\(\s*'pointerdown'[\s\S]*,\s*true\s*\)/,
    'topbar-curation.js #gl-chrome-more must dismiss on capture pointerdown with idempotency flag'
  );

  const cloudPanel = read('apps/desktop-shared/src/cloud_panel.js');
  assert.match(
    cloudPanel,
    /if\(willOpen\)window\.neuroMapApp\?\.hideMenus\?\.\(\)/,
    'cloud_panel.js must close other transient menus when opening Google account menu'
  );
  assert.match(
    cloudPanel,
    /gMenu\.dataset\.nmOutsideBound[\s\S]*addEventListener\(\s*'pointerdown'[\s\S]*,\s*true\s*\)/,
    'cloud_panel.js #gl-google-account-menu must dismiss on capture pointerdown with idempotency flag'
  );

  const desktopControls = read('apps/desktop-shared/editor/desktop-controls-bind.js');
  assert.match(
    desktopControls,
    /document\.addEventListener\('pointerdown',e=>\{if\(!v6El\('v6-preset-wrap'\)\.contains\(e\.target\)\)toggleMenu\(false\);\},true\)/,
    'desktop-controls-bind.js #v6-preset-menu must dismiss on capture pointerdown'
  );
  assert.match(
    desktopControls,
    /closest\?\.\('\.dropdown-panel,#context-menu'\)\)this\.hideMenus\(\)/,
    'desktop-controls-bind.js capture intercept must dismiss menus for intercepted menu items'
  );

  const navUi = read('packages/editor-ui/navigation-experience-ui.js');
  assert.match(
    navUi,
    /document\.addEventListener\('pointerdown',e=>\{if\(!embedded&&!h\.contains\(e\.target\)\)disclosure\.open=false;\},true\)/,
    'navigation-experience-ui.js #nm616-nav-disclosure must dismiss on capture pointerdown'
  );

  const saving = read('apps/desktop-shared/editor/saving.js');
  assert.match(
    saving,
    /button\.addEventListener\('click',\(\)=>\{window\.neuroMapApp\?\.hideMenus\?\.\(\);window\.neuroMapApp\?\.saveAllInOneFile\?\.\(\);\}\)/,
    'saving.js #menu-save-workspace must close menus on click'
  );

  const areaSelection = read('packages/editor-ui/canvas-area-selection.js');
  assert.match(
    areaSelection,
    /make\("nm-area-box"[\s\S]*this\.hideMenus && this\.hideMenus\(\)/,
    'canvas-area-selection.js #nm-area-box must close menus on click'
  );
  assert.match(
    areaSelection,
    /make\("nm-area-lasso"[\s\S]*this\.hideMenus && this\.hideMenus\(\)/,
    'canvas-area-selection.js #nm-area-lasso must close menus on click'
  );

  assert.match(
    topbarCuration,
    /gl-chrome-close-all-tabs[\s\S]*more\.open=false/,
    'topbar-curation.js #gl-chrome-close-all-tabs must close #gl-chrome-more on click'
  );

  const bindUi = read('apps/desktop-shared/editor/app-bind-ui.js');
  assert.match(
    bindUi,
    /on\('menu-close-all-tabs',\(\)=>this\.closeAllTabs\(\)\)/,
    'app-bind-ui.js #menu-close-all-tabs must bind via on() so menus dismiss on click'
  );
  assert.match(
    bindUi,
    /on\('menu-new-window',\(\)=>window\.neuromapDesktop\?\.openNewWindow\?\.\(\)\)/,
    'app-bind-ui.js #menu-new-window must bind via on() so menus dismiss on click'
  );

  // Standalone scripts modified must also parse cleanly
  for (const rel of [
    'packages/editor-ui/topbar-curation.js',
    'apps/desktop-shared/src/cloud_panel.js',
    'packages/editor-ui/canvas-area-selection.js',
  ]) {
    assert.doesNotThrow(() => new vm.Script(read(rel), { filename: rel }), `${rel} must parse cleanly`);
  }
});
