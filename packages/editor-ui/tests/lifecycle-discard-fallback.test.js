'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const lifecycleSource = fs.readFileSync(
  path.join(__dirname, '..', 'lifecycle.js'),
  'utf8',
);

function createLifecycleHarness({ discardError = null, askChoices = [] } = {}) {
  const windowListeners = new Map();
  const documentListeners = new Map();
  const removedKeys = [];
  const prompts = [];
  const toasts = [];
  let persistCalls = 0;
  let discardCalls = 0;

  const document = {
    documentElement: { lang: 'it', style: {} },
    hidden: false,
    getElementById() {
      return null;
    },
    addEventListener(type, fn) {
      if (!documentListeners.has(type)) documentListeners.set(type, []);
      documentListeners.get(type).push(fn);
    },
  };

  const window = {
    addEventListener(type, fn) {
      if (!windowListeners.has(type)) windowListeners.set(type, []);
      windowListeners.get(type).push(fn);
    },
  };

  const context = {
    window,
    document,
    localStorage: {
      removeItem(key) {
        removedKeys.push(key);
      },
    },
    console,
    setTimeout,
    clearTimeout,
    Blob: globalThis.Blob,
    File: globalThis.File,
    neuromapDesktop: {
      async discardWorkspace() {
        discardCalls++;
        if (discardError) throw discardError;
        return { ok: true };
      },
    },
  };
  context.globalThis = context;
  vm.runInNewContext(lifecycleSource, context);

  function FakeApp() {
    this.tabs = [
      {
        id: 'tab-1',
        state: {
          isDirty: true,
          root: { id: 'root', text: 'Mappa', children: [] },
        },
      },
    ];
    this.activeTabId = 'tab-1';
    this.editorNodeId = null;
    this.state = {
      findNode() {
        return null;
      },
    };
  }
  FakeApp.prototype.bindUI = function () {};
  FakeApp.prototype.scheduleSave = function () {};
  FakeApp.prototype.closeEditor = function () {};
  FakeApp.prototype.persistWorkspace = async function () {
    persistCalls++;
    return true;
  };
  FakeApp.prototype.showToast = function (message, kind) {
    toasts.push({ message, kind });
  };
  FakeApp.prototype.nmAsk = async function (dialog) {
    prompts.push(dialog);
    if (!askChoices.length) return 'cancel';
    return askChoices.shift();
  };

  function FakeIO() {}
  FakeIO.prototype.saveProjectFile = async function () {
    return true;
  };
  FakeIO.prototype.exportJSON = function () {};

  context.NeuroMapLifecycle.install(FakeApp, FakeIO);
  const app = new FakeApp();
  context.neuroMapApp = app;
  app.bindUI();

  function triggerBeforeUnload() {
    const event = {
      defaultPrevented: false,
      returnValue: undefined,
      preventDefault() {
        this.defaultPrevented = true;
      },
    };
    for (const fn of windowListeners.get('beforeunload') || []) {
      fn(event);
    }
    return event;
  }

  return {
    app,
    lifecycle: context.NeuroMapLifecycle,
    prompts,
    toasts,
    removedKeys,
    triggerBeforeUnload,
    get discardCalls() {
      return discardCalls;
    },
    get persistCalls() {
      return persistCalls;
    },
  };
}

test('discardRecovery failure offers Annulla and Esci comunque without trapping the user', async () => {
  const h = createLifecycleHarness({
    discardError: new Error('Servizio desktop non raggiungibile. (Load failed)'),
    askChoices: ['discard', 'cancel', 'discard', 'exit'],
  });

  const firstAttempt = await h.lifecycle.requestClose();
  assert.equal(firstAttempt, false);
  assert.equal(h.discardCalls, 1);
  assert.equal(h.prompts.length, 2);
  assert.ok(h.toasts.some((t) => t.message.startsWith('Chiusura annullata: ')));
  assert.deepEqual(
    Array.from(h.prompts[1].choices, (c) => c.value),
    ['cancel', 'exit'],
  );
  assert.equal(h.triggerBeforeUnload().defaultPrevented, true);

  const secondAttempt = await h.lifecycle.requestClose();
  assert.equal(secondAttempt, true);
  assert.equal(h.discardCalls, 2);
  assert.equal(h.prompts.length, 4);
  assert.equal(h.triggerBeforeUnload().defaultPrevented, false);
  assert.equal(h.persistCalls, 1); // only from the first beforeunload while not yet approved
});

test('successful discardRecovery closes immediately without showing the force-quit fallback', async () => {
  const h = createLifecycleHarness({
    discardError: null,
    askChoices: ['discard'],
  });

  const allowed = await h.lifecycle.requestClose();
  assert.equal(allowed, true);
  assert.equal(h.discardCalls, 1);
  assert.equal(h.prompts.length, 1);
  assert.equal(h.toasts.length, 0);
  assert.deepEqual(h.removedKeys, ['neuromap.workspace.v2']);
  assert.equal(h.triggerBeforeUnload().defaultPrevented, false);
  assert.equal(h.persistCalls, 0);
});

test('dirty() returns true when _workspaceBundleDirty is true even if individual tabs are clean', async () => {
  const h = createLifecycleHarness({
    discardError: null,
    askChoices: ['discard'],
  });
  h.app.tabs[0].state.isDirty = false;
  h.app._workspaceBundleDirty = false;
  assert.equal(h.lifecycle.dirty(), false);

  h.app._workspaceBundleDirty = true;
  assert.equal(h.lifecycle.dirty(), true);
  const allowed = await h.lifecycle.requestClose();
  assert.equal(allowed, true);
  assert.equal(h.prompts.length, 1);
  assert.equal(h.discardCalls, 1);
});
