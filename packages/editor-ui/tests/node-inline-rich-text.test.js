'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '../../..');
const composeAppSource = require('./helpers/compose-app-source.cjs');
const composeStateSource = require('./helpers/compose-state-source.cjs');
const composeUiSource = require('./helpers/compose-ui-source.cjs');
const NeuroMapCaption = require('./helpers/compose-rich-caption.cjs')();
const NeuroMapCore = require('../../map-core/index.js');
const GlaukaNodeText = require('../node-text-core.js');
const colorsCode = fs.readFileSync(path.join(ROOT, 'packages/editor-ui/editor-colors.js'), 'utf8');

const plain = (value) => JSON.parse(JSON.stringify(value));

function loadStateMachine(platform) {
  const source = composeStateSource(platform);
  const context = {
    window: {},
    localStorage: { getItem: () => null },
    nm70PreferredGap: () => 56,
    NeuroMapCore,
    GlaukaNodeText,
    NeuroMapKnowledgeDB: { normalize: (k) => k || { tags: [], fields: {}, dailyKey: '' } },
    NeuroMapSourceCore: { normalizeAll: (r) => (Array.isArray(r) ? r : []) },
    console,
  };
  context.globalThis = context;
  return vm.runInNewContext(`${colorsCode}\n${source}\nMindMapStateMachine`, context);
}

function matchesCompoundSelector(node, compound) {
  if (!node || node.nodeType !== 1 || !compound) return false;
  let rest = String(compound).trim();
  if (!rest) return false;

  const notMatches = [];
  rest = rest.replace(/:not\(([^)]+)\)/g, (_, inner) => {
    notMatches.push(inner.trim());
    return '';
  });
  for (const neg of notMatches) {
    if (matchesCompoundSelector(node, neg)) return false;
  }

  const attrMatches = [];
  rest = rest.replace(/\[([^\]]+)\]/g, (_, inner) => {
    attrMatches.push(inner.trim());
    return '';
  });
  for (const attrExpr of attrMatches) {
    const eq = attrExpr.indexOf('=');
    if (eq === -1) {
      const name = attrExpr;
      const camel = name.startsWith('data-')
        ? name.slice(5).replace(/-([a-z0-9])/g, (__, c) => c.toUpperCase())
        : null;
      const hasAttr = node._attrs?.has(name) || (camel && node.dataset && node.dataset[camel] !== undefined);
      if (!hasAttr) return false;
    } else {
      const name = attrExpr.slice(0, eq).trim();
      const rawVal = attrExpr.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      const camel = name.startsWith('data-')
        ? name.slice(5).replace(/-([a-z0-9])/g, (__, c) => c.toUpperCase())
        : null;
      const actual = node._attrs?.has(name)
        ? node._attrs.get(name)
        : camel && node.dataset && node.dataset[camel] !== undefined
          ? String(node.dataset[camel])
          : null;
      if (actual !== rawVal) return false;
    }
  }

  const tagMatch = rest.match(/^[a-zA-Z0-9_-]+/);
  if (tagMatch) {
    if (node.tagName !== tagMatch[0].toUpperCase()) return false;
    rest = rest.slice(tagMatch[0].length);
  }
  const idMatch = rest.match(/#([a-zA-Z0-9_-]+)/);
  if (idMatch) {
    if (node.id !== idMatch[1]) return false;
  }
  for (const cls of rest.matchAll(/\.([a-zA-Z0-9_-]+)/g)) {
    if (!node.classList?.contains(cls[1])) return false;
  }
  return true;
}

function matchesSelectorChain(node, selector, boundary = null) {
  for (const part of String(selector).split(',').map((s) => s.trim()).filter(Boolean)) {
    const tokens = part.split(/\s+/).filter(Boolean);
    if (!tokens.length || !matchesCompoundSelector(node, tokens[tokens.length - 1])) continue;
    let cur = node.parentElement;
    let idx = tokens.length - 2;
    while (idx >= 0 && cur && cur !== boundary) {
      if (matchesCompoundSelector(cur, tokens[idx])) idx--;
      cur = cur.parentElement;
    }
    if (idx < 0) return true;
  }
  return false;
}

function createMockElement(tagName, initialId = '', byId = new Map()) {
  const listeners = new Map();
  const children = [];
  let classSet = new Set();
  const styleMap = new Map();
  const attrs = new Map();
  let currentId = String(initialId || '');
  const detach = (item) => {
    if (!item || typeof item !== 'object') return;
    if (item.parentElement && item.parentElement.children) {
      const sibs = item.parentElement.children;
      const oldIdx = sibs.indexOf(item);
      if (oldIdx !== -1) sibs.splice(oldIdx, 1);
    }
  };
  const el = {
    nodeType: 1,
    tagName: String(tagName || 'div').toUpperCase(),
    get id() { return currentId; },
    set id(val) {
      currentId = String(val || '');
      if (currentId) byId.set(currentId, el);
    },
    get className() { return [...classSet].join(' '); },
    set className(val) {
      classSet = new Set(String(val || '').trim().split(/\s+/).filter(Boolean));
    },
    dataset: {},
    style: {
      setProperty(k, v) { styleMap.set(k, String(v)); },
      getPropertyValue(k) { return styleMap.get(k) || ''; },
      removeProperty(k) { styleMap.delete(k); },
    },
    classList: {
      add(...names) { names.forEach((n) => classSet.add(n)); },
      remove(...names) { names.forEach((n) => classSet.delete(n)); },
      contains(n) { return classSet.has(n); },
      toggle(n, force) {
        const has = classSet.has(n);
        const next = force === undefined ? !has : Boolean(force);
        if (next) classSet.add(n);
        else classSet.delete(n);
        return next;
      },
    },
    children,
    childNodes: children,
    options: children,
    value: '',
    textContent: '',
    innerHTML: '',
    title: '',
    type: String(tagName || '').toLowerCase() === 'button' ? 'submit' : '',
    name: '',
    disabled: false,
    readOnly: false,
    tabIndex: 0,
    placeholder: '',
    min: '',
    max: '',
    step: '',
    clientWidth: 200,
    clientHeight: 40,
    scrollHeight: 40,
    hidden: false,
    open: false,
    checked: false,
    selectionStart: 0,
    selectionEnd: 0,
    parentElement: null,
    _attrs: attrs,
    get outerHTML() { return `<${this.tagName.toLowerCase()}>${this.textContent || ''}</${this.tagName.toLowerCase()}>`; },
    get firstElementChild() { return children[0] || null; },
    get lastElementChild() { return children[children.length - 1] || null; },
    get previousElementSibling() {
      const sibs = this.parentElement?.children || [];
      const i = sibs.indexOf(this);
      return i > 0 ? sibs[i - 1] : null;
    },
    get nextElementSibling() {
      const sibs = this.parentElement?.children || [];
      const i = sibs.indexOf(this);
      return i >= 0 && i + 1 < sibs.length ? sibs[i + 1] : null;
    },
    setAttribute(k, v) {
      attrs.set(k, String(v));
      if (k === 'id') {
        this.id = String(v);
        byId.set(this.id, this);
      }
    },
    getAttribute(k) {
      if (k === 'id') return this.id || null;
      if (k === 'class') return this.className || null;
      return attrs.get(k) ?? null;
    },
    hasAttribute(k) { return attrs.has(k) || (k === 'id' && Boolean(this.id)) || (k === 'class' && Boolean(this.className)); },
    removeAttribute(k) {
      attrs.delete(k);
      if (k.startsWith('data-')) {
        const camel = k.slice(5).replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
        delete this.dataset[camel];
      }
    },
    appendChild(child) {
      if (!child || typeof child !== 'object') return child;
      detach(child);
      child.parentElement = this;
      children.push(child);
      return child;
    },
    removeChild(child) {
      const idx = children.indexOf(child);
      if (idx !== -1) {
        children.splice(idx, 1);
        child.parentElement = null;
      }
      return child;
    },
    insertBefore(node, refNode) {
      if (!node || typeof node !== 'object') return node;
      detach(node);
      node.parentElement = this;
      const idx = refNode ? children.indexOf(refNode) : -1;
      if (idx === -1) children.push(node);
      else children.splice(idx, 0, node);
      return node;
    },
    append(...items) {
      for (const item of items) {
        if (!item || typeof item !== 'object') continue;
        this.appendChild(item);
      }
    },
    prepend(...items) {
      for (let i = items.length - 1; i >= 0; i--) {
        const item = items[i];
        if (!item || typeof item !== 'object') continue;
        detach(item);
        item.parentElement = this;
        children.unshift(item);
      }
    },
    after(...items) {
      if (!this.parentElement) return;
      const sibs = this.parentElement.children;
      for (const item of items) {
        if (!item || typeof item !== 'object') continue;
        detach(item);
        const idx = sibs.indexOf(this);
        item.parentElement = this.parentElement;
        sibs.splice(idx === -1 ? sibs.length : idx + 1, 0, item);
      }
    },
    before(...items) {
      if (!this.parentElement) return;
      const sibs = this.parentElement.children;
      for (const item of items) {
        if (!item || typeof item !== 'object') continue;
        detach(item);
        const idx = sibs.indexOf(this);
        item.parentElement = this.parentElement;
        sibs.splice(idx === -1 ? 0 : idx, 0, item);
      }
    },
    remove() {
      if (!this.parentElement) return;
      const sibs = this.parentElement.children;
      const idx = sibs.indexOf(this);
      if (idx !== -1) sibs.splice(idx, 1);
      this.parentElement = null;
    },
    contains(other) {
      let cur = other;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentElement;
      }
      return false;
    },
    matches(selector) {
      return matchesSelectorChain(this, selector);
    },
    closest(selector) {
      let cur = this;
      while (cur) {
        if (matchesSelectorChain(cur, selector)) return cur;
        cur = cur.parentElement;
      }
      return null;
    },
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    },
    querySelectorAll(sel) {
      const out = [];
      const seen = new Set();
      const visit = (node) => {
        for (const c of node.children || []) {
          if (!seen.has(c) && matchesSelectorChain(c, sel, this)) {
            seen.add(c);
            out.push(c);
          }
          visit(c);
        }
      };
      visit(this);
      return out;
    },
    addEventListener(type, fn, capture = false) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push({ fn, capture: Boolean(capture) });
    },
    removeEventListener(type, fn, capture = false) {
      const list = listeners.get(type);
      if (!list) return;
      const cap = Boolean(capture);
      listeners.set(type, list.filter((x) => x.fn !== fn || x.capture !== cap));
    },
    setPointerCapture() {},
    releasePointerCapture() {},
    hasPointerCapture() { return false; },
    dispatchEvent(event, doc) {
      const ev = typeof event.preventDefault === 'function'
        ? event
        : {
            type: event.type,
            target: el,
            currentTarget: el,
            relatedTarget: event.relatedTarget || null,
            key: event.key || '',
            code: event.code || '',
            ctrlKey: Boolean(event.ctrlKey),
            metaKey: Boolean(event.metaKey),
            shiftKey: Boolean(event.shiftKey),
            altKey: Boolean(event.altKey),
            defaultPrevented: false,
            stopped: false,
            preventDefault() { this.defaultPrevented = true; },
            stopPropagation() {},
            stopImmediatePropagation() { this.stopped = true; },
          };
      if (!ev.target) ev.target = el;
      const pathNodes = [];
      let cur = el;
      while (cur) { pathNodes.unshift(cur); cur = cur.parentElement; }
      for (const p of pathNodes) {
        for (const l of (p._listeners?.get(ev.type) || []).filter((x) => x.capture)) {
          ev.currentTarget = p;
          l.fn(ev);
          if (ev.stopped) return ev;
        }
      }
      for (const l of (listeners.get(ev.type) || []).filter((x) => !x.capture)) {
        ev.currentTarget = el;
        l.fn(ev);
        if (ev.stopped) return ev;
      }
      return ev;
    },
    _listeners: listeners,
    setSelectionRange(start, end) {
      this.selectionStart = start;
      this.selectionEnd = end;
    },
    select() {
      this.selectionStart = 0;
      this.selectionEnd = String(this.value || '').length;
    },
    focus() {
      if (byId.has('__doc__')) byId.get('__doc__').activeElement = this;
    },
    blur() {
      const doc = byId.get('__doc__');
      if (doc && doc.activeElement === this) doc.activeElement = null;
      this.dispatchEvent({ type: 'blur' }, doc);
    },
    click() {
      return this.dispatchEvent({ type: 'click' });
    },
    getBoundingClientRect() {
      return { left: 0, top: 0, right: 1200, bottom: 800, width: 1200, height: 800 };
    },
  };
  if (currentId) byId.set(currentId, el);
  return el;
}

function createEditorUIHarness() {
  const byId = new Map();
  const rootListeners = new Map();
  const make = (tag, id = '') => createMockElement(tag, id, byId);

  const documentElement = make('html');
  documentElement.lang = 'it';
  const body = make('body');
  documentElement.append(body);

  const doc = {
    documentElement,
    body,
    activeElement: null,
    createElement(tag) { return make(tag); },
    createTextNode(text) { return { nodeType: 3, textContent: String(text || '') }; },
    getElementById(id) {
      return byId.get(id) || null;
    },
    querySelector(sel) { return documentElement.querySelector(sel); },
    querySelectorAll(sel) { return documentElement.querySelectorAll(sel); },
    addEventListener(type, fn, capture = false) {
      if (!rootListeners.has(type)) rootListeners.set(type, []);
      rootListeners.get(type).push({ fn, capture: Boolean(capture) });
    },
    removeEventListener(type, fn, capture = false) {
      const list = rootListeners.get(type);
      if (!list) return;
      const cap = Boolean(capture);
      rootListeners.set(type, list.filter((x) => x.fn !== fn || x.capture !== cap));
    },
    dispatchEvent(event) {
      const ev = { ...event, type: event.type, target: event.target || doc, currentTarget: doc };
      for (const capturePass of [true, false]) {
        for (const l of (rootListeners.get(ev.type) || []).filter((x) => x.capture === capturePass)) {
          l.fn(ev);
        }
      }
      return ev;
    },
  };
  byId.set('__doc__', doc);

  // Build shell + inspector format markup expected by app-bind-ui, creative-inspector, node-text-tools, workspace-layout-lists-text
  const canvas = make('canvas', 'canvas');
  const findOverlay = make('div', 'find-overlay');
  findOverlay.classList.add('hidden');
  const findQuery = make('input', 'find-query');
  const findClose = make('button', 'find-close');
  const findResults = make('div', 'find-results');
  findOverlay.append(findQuery, findClose, findResults);

  const pasteModal = make('div', 'paste-modal');
  pasteModal.classList.add('hidden');
  const pasteTextarea = make('textarea', 'paste-modal-textarea');
  pasteModal.append(pasteTextarea);

  const shortcutsPanel = make('div', 'shortcuts-panel');
  shortcutsPanel.classList.add('hidden');
  const dropzoneOverlay = make('div', 'dropzone-overlay');
  dropzoneOverlay.classList.add('hidden');
  const ctxMenu = make('div', 'context-menu');
  ctxMenu.classList.add('hidden');
  const recentSubmenu = make('div', 'nm-recent-submenu');
  recentSubmenu.classList.add('hidden');
  const presetMenu = make('div', 'v6-preset-menu');
  presetMenu.classList.add('hidden');

  const thresholdSlider = make('input', 'threshold-slider');
  const menuThresholdSlider = make('input', 'menu-threshold-slider');
  const compactSlider = make('input', 'nm67-compact-slider');
  const fileImportInput = make('input', 'file-import-input');
  const nodeImageInput = make('input', 'node-image-input');
  const imgWidthSlider = make('input', 'img-width-slider');
  const imageControls = make('div', 'image-controls');
  imageControls.append(imgWidthSlider);

  const sidebar = make('aside', 'inspector-sidebar');
  const section = make('div');
  section.classList.add('inspector-section');
  const emphasis = make('div', 'nm-text-emphasis');
  const boldBtn = make('button', 'btn-weight-bold');
  const normBtn = make('button', 'btn-weight-normal');
  const italicBtn = make('button', 'nm70-italic');
  const slider = make('input', 'inspector-fontsize-slider');
  const swatchGrid = make('div', 'inspector-swatch-grid');
  const colorPicker = make('input', 'inspector-color-picker');
  const listPicker = make('select', 'nm-list-picker');
  const typesetting = make('div', 'nm68-typesetting');
  const alignBtns = make('div');
  alignBtns.classList.add('nm68-align-buttons');
  for (const al of ['left', 'center', 'right']) {
    const ab = make('button');
    ab.dataset.nm68Align = al;
    alignBtns.append(ab);
  }
  typesetting.append(alignBtns);
  const boundaryControls = make('div', 'nm-boundary-controls');
  const relationPanel = make('div', 'v5-relation-panel');
  emphasis.append(boldBtn, normBtn, italicBtn);
  section.append(emphasis, slider, swatchGrid, colorPicker);
  sidebar.append(section, listPicker, typesetting, boundaryControls, relationPanel);

  const inlineWrap = make('div', 'inline-editor-container');
  inlineWrap.classList.add('hidden');
  const inlineField = make('textarea', 'inline-editor-input');
  inlineWrap.append(inlineField);
  body.append(
    canvas,
    findOverlay,
    pasteModal,
    shortcutsPanel,
    dropzoneOverlay,
    ctxMenu,
    recentSubmenu,
    presetMenu,
    thresholdSlider,
    menuThresholdSlider,
    compactSlider,
    fileImportInput,
    nodeImageInput,
    imageControls,
    sidebar,
    inlineWrap,
  );

  const StateMachine = loadStateMachine('desktop-shared');
  const stateCode = composeStateSource('desktop-shared');
  const inlineMethods = fs.readFileSync(path.join(ROOT, 'apps/desktop-shared/editor/app-inline-edit.js'), 'utf8');
  const bindMethod = fs.readFileSync(path.join(ROOT, 'apps/desktop-shared/editor/app-bind-ui.js'), 'utf8');

  const inspectorCode = fs.readFileSync(path.join(ROOT, 'packages/editor-ui/creative-inspector.js'), 'utf8');
  const textToolsCode = fs.readFileSync(path.join(ROOT, 'packages/editor-ui/node-text-tools.js'), 'utf8');
  const highlightLayoutCode = fs.readFileSync(path.join(ROOT, 'packages/editor-ui/workspace-layout-lists-text.js'), 'utf8');

  class MutationObserverStub {
    observe() {}
    disconnect() {}
  }

  const context = {
    document: doc,
    window: {
      GlaukaMobile: false,
      visualViewport: null,
      addEventListener(type, fn, capture = false) {
        if (!rootListeners.has(type)) rootListeners.set(type, []);
        rootListeners.get(type).push({ fn, capture: Boolean(capture) });
      },
    },
    addEventListener(type, fn, capture = false) {
      if (!rootListeners.has(type)) rootListeners.set(type, []);
      rootListeners.get(type).push({ fn, capture: Boolean(capture) });
    },
    MutationObserver: MutationObserverStub,
    localStorage: { getItem: () => null, setItem() {} },
    nm70PreferredGap: () => 56,
    innerWidth: 1200,
    innerHeight: 800,
    setTimeout,
    clearTimeout,
    requestAnimationFrame: (fn) => fn(),
    NeuroMapCore,
    NeuroMapCaption,
    GlaukaNodeText,
    console,
    NeuroMapCreativeModules: {
      ui: {
        tr: (it) => it,
        locale() {},
        button(id, it, en, onClick) {
          const b = make('button', id);
          b.textContent = it;
          b.addEventListener('click', onClick);
          return b;
        },
      },
      boundaries: { positionEditor() {} },
      drawing: { editGraphic() {}, libraryDialog() {}, drawingToolbar() {} },
    },
    NeuroMapWorkspaceLocale: {
      bind(node, it) { node.textContent = it; },
      watch() {},
    },
  };
  context.window = context;
  context.globalThis = context;

  vm.runInNewContext(
    `${colorsCode}\n` +
      `${stateCode}\n` +
      `class NeuroMapApp {\n` +
      `  constructor() {\n` +
      `    this.state = new MindMapStateMachine();\n` +
      `    this.state.initStarterTree();\n` +
      `    this.canvas = document.getElementById('canvas');\n` +
      `    this.layout = { editingLabel: null, getLayout: () => ({ x: 100, y: 100, width: 200, height: 42, fontSize: 16, lineHeight: 20, lines: ['ciao io sono gemini e sono qui'] }), measureNode: () => ({ width: 200, height: 42, lines: ['ciao io sono gemini e sono qui'] }), computeLayout: () => ({}) };\n` +
      `    this.renderer = { camera: { x: 0, y: 0, zoom: 1 }, ctx: {}, worldToScreen: (x, y) => ({ x, y }) };\n` +
      `  }\n` +
      `  requestRender() {}\n` +
      `  recalculateAndRender() { this.positionEditor?.(); }\n` +
      `  renderTabBar() {}\n` +
      `  markChanged() { this.recalculateAndRender(); }\n` +
      `  showToast() {}\n` +
      `  hideMenus() {}\n` +
      `  undo() { if (this.state.undo()) { this.recalculateAndRender(); this.nmSyncInlineFormatUI?.(); } }\n` +
      `  redo() { if (this.state.redo()) { this.recalculateAndRender(); this.nmSyncInlineFormatUI?.(); } }\n` +
      `  nmSettingsApplyNode(k, v) {\n` +
      `    const n = this.state.findNode(this.state.selectedNodeId);\n` +
      `    if (!n) return;\n` +
      `    this.state.pushHistory();\n` +
      `    if (v === null) delete n[k]; else n[k] = v;\n` +
      `    this.markChanged(); this.nmSyncInlineFormatUI?.();\n` +
      `  }\n` +
      `  nm70BatchStyle(_tag, fn) {\n` +
      `    const n = this.state.findNode(this.state.selectedNodeId);\n` +
      `    if (!n) return;\n` +
      `    this.state.pushHistory();\n` +
      `    fn(n);\n` +
      `    this.markChanged(); this.nmSyncInlineFormatUI?.();\n` +
      `  }\n` +
      inlineMethods +
      '\n' +
      bindMethod +
      '\n}\nthis.NeuroMapApp = NeuroMapApp;\nthis.MindMapStateMachine = MindMapStateMachine;',
    context,
  );

  vm.runInNewContext(inspectorCode, context);
  vm.runInNewContext(textToolsCode, context);
  // Wrap highlight layout builder in standalone helper since workspace-layout.js wraps mountTextLayout
  vm.runInNewContext(
    `(function(root){ const tr = (it, en) => (document.documentElement?.lang === 'en' ? (en || it) : it); const insertTool = () => {}; ${highlightLayoutCode}\nroot.__mountTextLayout = mountTextLayout; })(globalThis);`,
    context,
  );

  context.NeuroMapCreativeModules.inspector.install(context.NeuroMapApp);
  context.GlaukaTextTools.install(context.NeuroMapApp);

  const app = new context.NeuroMapApp();
  app.bindUI();
  context.NeuroMapCreativeModules.inspector.mount(app, sidebar);
  context.__mountTextLayout(app);

  // Route window/root capture listeners before element listeners cleanly
  const dispatchWithRoot = (target, event) => {
    const ev = {
      type: event.type,
      target,
      currentTarget: doc,
      relatedTarget: event.relatedTarget || null,
      key: event.key || '',
      code: event.code || '',
      ctrlKey: Boolean(event.ctrlKey),
      metaKey: Boolean(event.metaKey),
      shiftKey: Boolean(event.shiftKey),
      altKey: Boolean(event.altKey),
      defaultPrevented: false,
      stopped: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() {},
      stopImmediatePropagation() { this.stopped = true; },
    };
    for (const l of (rootListeners.get(ev.type) || []).filter((x) => x.capture)) {
      l.fn(ev);
      if (ev.stopped) return ev;
    }
    const res = target.dispatchEvent(ev);
    for (const l of (rootListeners.get(ev.type) || []).filter((x) => !x.capture)) {
      if (res.stopped) break;
      l.fn(res);
    }
    return res;
  };

  return { app, doc, byId, StateMachine, dispatchWithRoot, context };
}

test('desktop and Android cloneTree preserve sanitized textStyles and updateNodeText shifts spans', () => {
  for (const platform of ['desktop-shared', 'android']) {
    const SM = loadStateMachine(platform);
    const cloned = SM.cloneTree({
      id: 'root',
      text: 'ciao gemini',
      textStyles: [
        { start: 5, end: 11, bold: true, color: '#AABBCC', highlight: '#FFEE00' },
        { start: 2, end: 4, bogus: true },
      ],
      children: [],
    });
    assert.deepEqual(plain(cloned.textStyles), [
      { start: 5, end: 11, bold: true, color: '#aabbcc', highlight: '#ffee00' },
    ]);

    const plainCloned = SM.cloneTree({ id: 'p', text: 'semplice', textStyles: [], children: [] });
    assert.equal(Object.hasOwn(plainCloned, 'textStyles'), false);

    const sm = new SM();
    sm.root = cloned;
    assert.equal(sm.updateNodeText('root', 'oh ciao gemini'), true);
    assert.deepEqual(plain(sm.root.textStyles), [
      { start: 8, end: 14, bold: true, color: '#aabbcc', highlight: '#ffee00' },
    ]);
    assert.equal(sm.updateNodeText('root', 'oh ciao '), true);
    assert.equal(sm.root.textStyles, undefined);
    assert.equal(sm.undo(), true);
    assert.deepEqual(plain(sm.root.textStyles), [
      { start: 8, end: 14, bold: true, color: '#aabbcc', highlight: '#ffee00' },
    ]);
  }
});

test('inline editing shortcuts, Format toolbar pointerdown/click, Escape discard and single-step Undo/Redo work on partial selections', () => {
  const { app, doc, byId, dispatchWithRoot } = createEditorUIHarness();
  app.state.root.text = 'ciao io sono gemini e sono qui';
  const field = byId.get('inline-editor-input');
  const boldBtn = byId.get('btn-weight-bold');
  const italicBtn = byId.get('nm70-italic');
  const strikeBtn = byId.get('glauka-font-strike');
  const colorInput = byId.get('glauka-font-color');
  const autoColorBtn = byId.get('glauka-font-auto-color');
  const clearBtn = byId.get('glauka-font-clear');
  const highlightTrigger = byId.get('nm-text-highlight-trigger');
  const highlightPicker = byId.get('nm-text-highlight-picker');
  const yellowSwatch = highlightPicker.querySelectorAll('button[data-color]')[0];

  app.editSelected();
  assert.equal(app.editorNodeId, app.state.root.id);
  field.setSelectionRange(13, 19); // "gemini"
  dispatchWithRoot(field, { type: 'select' });

  // Cmd+B / Cmd+I / Cmd+U / Cmd+Shift+X apply to draft without closing editor
  dispatchWithRoot(field, { type: 'keydown', key: 'b', metaKey: true });
  dispatchWithRoot(field, { type: 'keydown', key: 'i', metaKey: true });
  dispatchWithRoot(field, { type: 'keydown', key: 'u', metaKey: true });
  dispatchWithRoot(field, { type: 'keydown', key: 'X', metaKey: true, shiftKey: true });
  assert.equal(app.editorNodeId, app.state.root.id);
  assert.equal(field.selectionStart, 13);
  assert.equal(field.selectionEnd, 19);
  assert.equal(boldBtn.getAttribute('aria-pressed'), 'true');
  assert.equal(italicBtn.getAttribute('aria-pressed'), 'true');
  assert.equal(strikeBtn.getAttribute('aria-pressed'), 'true');
  assert.equal(app.state.root.textStyles, undefined);

  // Typing prefix shifts inline draft spans live
  field.value = 'oh ciao io sono gemini e sono qui';
  dispatchWithRoot(field, { type: 'input' });

  // Escape discards both edited text and staged inline styles
  dispatchWithRoot(field, { type: 'keydown', key: 'Escape' });
  assert.equal(app.editorNodeId, null);
  assert.equal(app.state.root.text, 'ciao io sono gemini e sono qui');
  assert.equal(app.state.root.textStyles, undefined);

  // Re-open, format "gemini" via toolbar buttons without blurring
  app.editSelected();
  field.setSelectionRange(13, 19);
  dispatchWithRoot(field, { type: 'select' });

  const pdBold = dispatchWithRoot(boldBtn, { type: 'pointerdown' });
  assert.equal(pdBold.defaultPrevented, true, 'pointerdown on Bold must prevent blur');
  dispatchWithRoot(boldBtn, { type: 'click' });

  const pdStrike = dispatchWithRoot(strikeBtn, { type: 'pointerdown' });
  assert.equal(pdStrike.defaultPrevented, true, 'pointerdown on Strike must prevent blur');
  dispatchWithRoot(strikeBtn, { type: 'click' });

  // Native color picker holds editor open across blur, then restores selection after change
  dispatchWithRoot(colorInput, { type: 'pointerdown' });
  dispatchWithRoot(field, { type: 'blur', relatedTarget: null });
  assert.equal(app.editorNodeId, app.state.root.id);
  colorInput.value = '#ff5500';
  dispatchWithRoot(colorInput, { type: 'change' });
  assert.equal(app.editorNodeId, app.state.root.id);
  assert.equal(field.selectionStart, 13);
  assert.equal(field.selectionEnd, 19);

  // Highlighter picker holds editor on summary pointerdown and styles selected words on swatch click
  dispatchWithRoot(highlightTrigger, { type: 'pointerdown' });
  highlightPicker.open = true;
  dispatchWithRoot(highlightPicker, { type: 'toggle' });
  const pdSwatch = dispatchWithRoot(yellowSwatch, { type: 'pointerdown' });
  assert.equal(pdSwatch.defaultPrevented, true);
  dispatchWithRoot(yellowSwatch, { type: 'click' });

  // Auto color removes inline color override on selection while preserving bold/strike/highlight
  dispatchWithRoot(autoColorBtn, { type: 'pointerdown' });
  dispatchWithRoot(autoColorBtn, { type: 'click' });

  const undoBeforeCommit = app.state.undoStack.length;
  app.closeEditor(true);
  assert.equal(app.editorNodeId, null);
  assert.equal(app.state.undoStack.length, undoBeforeCommit + 1);
  assert.deepEqual(plain(app.state.root.textStyles), [
    { start: 13, end: 19, bold: true, strike: true, highlight: '#facc15' },
  ]);

  // Single Undo reverts textStyles, Redo restores
  app.undo();
  assert.equal(app.state.root.textStyles, undefined);
  app.redo();
  assert.deepEqual(plain(app.state.root.textStyles), [
    { start: 13, end: 19, bold: true, strike: true, highlight: '#facc15' },
  ]);

  // Pulisci whole-node clears textStyles too
  dispatchWithRoot(clearBtn, { type: 'click' });
  assert.equal(app.state.root.textStyles, undefined);
});

test('GlaukaNodeText measures and paints multi-run lines, and SVG/MD/HTML/DOCX export inline runs', () => {
  const node = {
    id: 'n1',
    side: 'right',
    text: 'ciao io sono gemini e sono qui per aiutarti',
    textStyles: [{ start: 13, end: 19, bold: true, color: '#ff5500', highlight: '#facc15' }],
    children: [],
  };
  const lines = ['ciao io sono gemini', 'e sono qui per aiutarti'];
  const lineRuns = GlaukaNodeText.styleRunsForLines(node, lines);
  assert.equal(lineRuns.length, 2);
  assert.deepEqual(
    plain(lineRuns[0].map((r) => ({ text: r.text, bold: r.bold, color: r.color, highlight: r.highlight }))),
    [
      { text: 'ciao io sono ', bold: false, color: null, highlight: null },
      { text: 'gemini', bold: true, color: '#ff5500', highlight: '#facc15' },
    ],
  );

  const calls = { fillRect: [], fillText: [] };
  const fakeCtx = {
    font: '',
    fillStyle: '#152139',
    textAlign: 'center',
    globalAlpha: 1,
    save() {},
    restore() {},
    measureText(text) {
      const mult = this.font.includes('700') ? 10 : 8;
      return { width: String(text).length * mult };
    },
    fillRect(x, y, w, h) { calls.fillRect.push({ x, y, w, h, color: this.fillStyle }); },
    fillText(text, x, y) { calls.fillText.push({ text, x, y, font: this.font, color: this.fillStyle }); },
  };
  const wStyled = GlaukaNodeText.measureLineRuns(fakeCtx, node, lineRuns[0], 16);
  assert.equal(wStyled, 13 * 8 + 6 * 10);
  GlaukaNodeText.paintStyledLine(fakeCtx, node, lineRuns[0], 100, 50, {
    align: 'center',
    fontSize: 16,
    lineH: 22,
    defaultColor: '#152139',
  });
  assert.equal(calls.fillRect.length, 1);
  assert.equal(calls.fillRect[0].color, '#facc15');
  assert.deepEqual(
    calls.fillText.map((c) => ({ text: c.text, color: c.color })),
    [
      { text: 'ciao io sono ', color: '#152139' },
      { text: 'gemini', color: '#ff5500' },
    ],
  );

  // SVG export via desktop io.js MindMapIOManager.exportSVG({ captureOnly: true })
  const ioCode = fs.readFileSync(path.join(ROOT, 'apps/desktop-shared/editor/io.js'), 'utf8');
  const ioCtx = {
    app: null,
    window: { NMAndroid: null, neuromapDesktop: null },
    Blob: class FakeBlob { constructor(parts) { this.parts = parts; } },
    TextEncoder,
    NeuroMapGraphics: {
      bounds: () => ({ minX: -200, minY: -200, width: 400, height: 400 }),
      background: () => '#ffffff',
      light: () => true,
      ribbonPath: () => 'M0 0 L10 0',
      svgLayers: () => ({ boundaries: '', summaries: '', relationships: '', markers: '' }),
    },
    GlaukaNodeText,
    NeuroMapCore,
    console,
  };
  ioCtx.globalThis = ioCtx;
  const IOClass = vm.runInNewContext(`${ioCode}\nMindMapIOManager`, ioCtx);
  const root = { id: 'root', side: 'root', text: 'Root', children: [node] };
  const layoutMap = new Map([
    ['root', { x: 0, y: 0, width: 100, height: 40, textWidth: 60, lines: ['Root'], fontSize: 18, fontWeight: 700, lineHeight: 22 }],
    ['n1', { x: 180, y: 0, width: 220, height: 50, textWidth: 180, lines, fontSize: 16, fontWeight: 400, lineHeight: 22 }],
  ]);
  const mockApp = {
    state: { root, branchStyle: 'bezier', strokeScale: 1, images: [], relationships: [] },
    layout: { getLayout: (id) => layoutMap.get(id), presentationRoot: null },
    renderer: { computeBranchGeometry: () => ({ startX: 0, startY: 0, endX: 100, endY: 0, underlineEndX: 180, underlineEndY: 0, cp1x: 30, cp1y: 0, cp2x: 70, cp2y: 0, dir: 1, endWidth: 2, pLayout: { depth: 0 }, cLayout: { depth: 1 } }) },
  };
  ioCtx.app = mockApp;
  const io = new IOClass(mockApp);
  const svgOut = io.exportSVG({ captureOnly: true });
  const svgText = new TextDecoder().decode(svgOut.data);
  assert.match(svgText, /<tspan[^>]*font-weight="700"[^>]*>gemini<\/tspan>/);
  assert.match(svgText, /fill="#facc15"/);

  // Markdown / HTML / DOCX via NeuroMapExportCore
  let hubCode = fs.readFileSync(path.join(ROOT, 'packages/editor-ui/export-hub-core.js'), 'utf8');
  for (const seg of ['chunker', 'writers', 'parsers', 'render', 'pdf']) {
    hubCode = hubCode.replace(
      `/* @neuromap-export-hub-core-${seg} */\n`,
      fs.readFileSync(path.join(ROOT, `packages/editor-ui/export-hub-core-${seg}.js`), 'utf8'),
    );
  }
  const hubCtx = { GlaukaNodeText, NeuroMapCore, TextEncoder, TextDecoder, Uint8Array, console };
  hubCtx.globalThis = hubCtx;
  vm.runInNewContext(hubCode, hubCtx);
  const Hub = hubCtx.NeuroMapExportCore;
  assert.ok(Hub && typeof Hub.render === 'function');
  const tabs = [{ id: 't1', title: 'Mappa', state: { root } }];
  const asText = (raw) => (typeof raw === 'string' ? raw : new TextDecoder().decode(raw));

  const mdOut = asText(Hub.render(tabs, 'md', { splitMode: 'single' }).data);
  assert.match(mdOut, /ciao io sono \*\*gemini\*\* e sono qui per aiutarti/);

  const htmlOut = asText(Hub.render(tabs, 'html', { splitMode: 'single' }).data);
  assert.match(htmlOut, /<strong>gemini<\/strong>/);
  assert.match(htmlOut, /color:#ff5500;background-color:#facc15/);

  const docxBytes = Hub.render(tabs, 'docx', { splitMode: 'single' }).data;
  const docxXml = Buffer.from(docxBytes).toString('utf8');
  assert.match(docxXml, /<w:rPr><w:b\/><w:color w:val="ff5500"\/><w:shd w:val="clear" w:color="auto" w:fill="FACC15"\/><\/w:rPr><w:t xml:space="preserve">gemini<\/w:t>/);
});

test('macOS WKWebView mousedown + blur with relatedTarget null keeps editor open and styles only selected word', () => {
  const { app, doc, byId, dispatchWithRoot } = createEditorUIHarness();
  app.state.root.text = 'ciao io sono gemini e sono qui';
  const field = byId.get('inline-editor-input');
  const boldBtn = byId.get('btn-weight-bold');
  const strikeBtn = byId.get('glauka-font-strike');
  const highlightTrigger = byId.get('nm-text-highlight-trigger');
  const highlightPicker = byId.get('nm-text-highlight-picker');
  const yellowSwatch = highlightPicker.querySelectorAll('button[data-color]')[0];

  app.editSelected();
  field.setSelectionRange(13, 19);
  dispatchWithRoot(field, { type: 'select' });

  // Simulate macOS WKWebView: mousedown triggers before blur(relatedTarget: null), before click
  const mdBold = dispatchWithRoot(boldBtn, { type: 'mousedown' });
  assert.equal(mdBold.defaultPrevented, true, 'mousedown on Bold must preventDefault in WebKit');
  assert.equal(app._inlineStyleDraft?.keepOpen, true, 'mousedown must arm keepOpen hold');
  if (doc.activeElement === field) doc.activeElement = null;
  dispatchWithRoot(field, { type: 'blur', relatedTarget: null });
  assert.equal(app.editorNodeId, app.state.root.id, 'blur with relatedTarget null must NOT close editor');

  dispatchWithRoot(boldBtn, { type: 'click' });
  assert.equal(app.editorNodeId, app.state.root.id);
  assert.equal(app.state.root.fontWeight, undefined, 'whole-node fontWeight must NOT change');
  const badge = byId.get('inline-editor-style-badge');
  assert.equal(badge.hidden, false);
  assert.match(badge.textContent, /G/);

  // Same mousedown + blur(null) guard on strike and highlight swatch
  const mdStrike = dispatchWithRoot(strikeBtn, { type: 'mousedown' });
  assert.equal(mdStrike.defaultPrevented, true);
  dispatchWithRoot(field, { type: 'blur', relatedTarget: null });
  assert.equal(app.editorNodeId, app.state.root.id);
  dispatchWithRoot(strikeBtn, { type: 'click' });

  dispatchWithRoot(highlightTrigger, { type: 'mousedown' });
  highlightPicker.open = true;
  dispatchWithRoot(highlightPicker, { type: 'toggle' });
  const mdSwatch = dispatchWithRoot(yellowSwatch, { type: 'mousedown' });
  assert.equal(mdSwatch.defaultPrevented, true);
  dispatchWithRoot(field, { type: 'blur', relatedTarget: null });
  assert.equal(app.editorNodeId, app.state.root.id);
  dispatchWithRoot(yellowSwatch, { type: 'click' });

  // Clicking canvas outside later releases hold and commits textStyles cleanly on blur
  assert.equal(app._inlineStyleDraft?.keepOpen, false);
  dispatchWithRoot(field, { type: 'blur', relatedTarget: null });
  assert.equal(app.editorNodeId, null);
  assert.equal(badge.hidden, true);
  assert.equal(app.state.root.fontWeight, undefined);
  assert.deepEqual(plain(app.state.root.textStyles), [
    { start: 13, end: 19, bold: true, strike: true, highlight: '#facc15' },
  ]);
});

test('selectionchange / window mouseup sync partial drag and e.code shortcuts work on macOS', () => {
  const { app, doc, byId, dispatchWithRoot } = createEditorUIHarness();
  app.state.root.text = 'parola uno parola due';
  const field = byId.get('inline-editor-input');

  app.editSelected();
  assert.equal(app._inlineStyleDraft.lastRange.end, app.state.root.text.length);

  // User drags selection inside field without firing field pointerup (e.g. released outside edge)
  field.focus();
  field.setSelectionRange(7, 10); // "uno"
  doc.dispatchEvent({ type: 'selectionchange' });
  assert.deepEqual(plain(app._inlineStyleDraft.lastRange), { start: 7, end: 10 });

  // Cmd+KeyB even with Option/alternate key label uses e.code fallback
  const kd = dispatchWithRoot(field, { type: 'keydown', key: '∫', code: 'KeyB', metaKey: true });
  assert.equal(kd.defaultPrevented, true);
  assert.equal(byId.get('inline-editor-style-badge').hidden, false);

  field.setSelectionRange(11, 17); // "parola"
  doc.dispatchEvent({ type: 'mouseup' });
  assert.deepEqual(plain(app._inlineStyleDraft.lastRange), { start: 11, end: 17 });
  dispatchWithRoot(field, { type: 'keydown', key: 'ˆ', code: 'KeyI', metaKey: true });

  app.closeEditor(true);
  assert.deepEqual(plain(app.state.root.textStyles), [
    { start: 7, end: 10, bold: true },
    { start: 11, end: 17, italic: true },
  ]);
});

test('graphics-install measureNode cache invalidates when node.textStyles changes', () => {
  let gfxCode = fs.readFileSync(path.join(ROOT, 'packages/editor-ui/graphics.js'), 'utf8');
  gfxCode = gfxCode
    .replace('/* @neuromap-graphics-helpers */\n', fs.readFileSync(path.join(ROOT, 'packages/editor-ui/graphics-helpers.js'), 'utf8'))
    .replace('/* @neuromap-graphics-install */\n', fs.readFileSync(path.join(ROOT, 'packages/editor-ui/graphics-install.js'), 'utf8'));

  const ctx = {
    document: { fonts: null },
    GlaukaNodeLinks: { reserve: () => ({ total: 0 }) },
    NeuroMapGentleMotion: null,
    innerWidth: 1200,
    innerHeight: 800,
  };
  ctx.globalThis = ctx;
  vm.runInNewContext(gfxCode, ctx);

  class FakeLayout {
    getNodeTypography() { return { fontSize: 16, fontWeight: 400 }; }
    measureNode(node) {
      const bonus = Array.isArray(node.textStyles) && node.textStyles.length ? 24 : 0;
      return { width: 100 + bonus, height: 32, lines: [node.text] };
    }
  }
  class FakeApp {}
  ctx.NeuroMapGraphics.install(FakeApp, null, FakeLayout);

  const layout = new FakeLayout();
  const node = { id: 'n1', text: 'ciao gemini', side: 'right' };
  const m1 = layout.measureNode(node, 1);
  const m2 = layout.measureNode(node, 1);
  assert.equal(m1.width, 100);
  assert.equal(m2.width, 100);
  assert.equal(layout._nmMeasureStats.hits, 1);
  assert.equal(layout._nmMeasureStats.misses, 1);

  node.textStyles = [{ start: 5, end: 11, bold: true }];
  const m3 = layout.measureNode(node, 1);
  assert.equal(m3.width, 124);
  assert.equal(layout._nmMeasureStats.misses, 2);
});

test('creative-core-objects paintObject delegates to GlaukaNodeText.paintStyledLine when node.textStyles is set', () => {
  const coreCode = fs.readFileSync(path.join(ROOT, 'packages/editor-ui/creative-core.js'), 'utf8')
    .replace('/* @neuromap-creative-core-objects */\n', fs.readFileSync(path.join(ROOT, 'packages/editor-ui/creative-core-objects.js'), 'utf8'));
  const painted = [];
  const ctx = {
    GlaukaNodeText: {
      ...GlaukaNodeText,
      paintStyledLine(c, n, runs, x, y, opts) {
        painted.push({ runs: plain(runs), x, y, opts: plain(opts) });
        return GlaukaNodeText.paintStyledLine(c, n, runs, x, y, opts);
      },
    },
    GlaukaObjectGalleryPack: { ITEMS: [], body: () => '' },
  };
  ctx.globalThis = ctx;
  const CreativeCore = vm.runInNewContext(`${coreCode}\nglobalThis.NeuroMapCreativeCore`, ctx);

  const canvasCalls = [];
  const fakeCtx = {
    font: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    shadowColor: '',
    shadowBlur: 0,
    textAlign: 'center',
    textBaseline: 'middle',
    globalAlpha: 1,
    save() {},
    restore() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    stroke() {},
    fill() {},
    fillRect() {},
    drawImage() {},
    measureText(t) { return { width: String(t).length * 8 }; },
    fillText(text) { canvasCalls.push({ text, font: this.font, color: this.fillStyle }); },
  };
  const fakeRenderer = {
    ctx: fakeCtx,
    state: {},
    getOrLoadImage() { return null; },
    roundRectPath() {},
    isEditingLabel() { return false; },
    deviceLen(v) { return v; },
  };
  const node = {
    id: 'art1',
    text: 'ciao gemini',
    objectArt: { id: 'brain', size: 120 },
    textStyles: [{ start: 5, end: 11, bold: true, color: '#facc15' }],
  };
  const m = { x: 100, y: 120, width: 180, height: 180, textWidth: 90, fontSize: 16, fontWeight: 500, lineHeight: 20, lines: ['ciao gemini'] };
  const ok = CreativeCore.paintObject(fakeRenderer, node, m, false);
  assert.equal(ok, true);
  assert.equal(painted.length, 1);
  assert.deepEqual(
    canvasCalls.map((c) => ({ text: c.text, color: c.color, bold: c.font.includes('700') })),
    [
      { text: 'ciao ', color: '#f3f7ff', bold: false },
      { text: 'gemini', color: '#facc15', bold: true },
    ],
  );
});
