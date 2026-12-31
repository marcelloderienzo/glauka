'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const lifecycleSource = fs.readFileSync(path.join(__dirname, '..', 'lifecycle.js'), 'utf8');

// Regression: saving a multi-map .gk on Android used to overwrite the file
// with the single active tab, silently destroying every other sheet; and
// "Save" in the close dialog did nothing because saveAllTabs did not exist.
function harness({ tabs, askAnswer = 'cancel' }) {
  const writes = [];
  const prompts = [];
  const document = {
    documentElement: { lang: 'it', style: {} },
    hidden: false,
    getElementById: () => null,
    addEventListener() {},
  };
  const context = {
    document,
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    console,
    setTimeout,
    clearTimeout,
    Blob: globalThis.Blob,
    File: globalThis.File,
    crypto: globalThis.crypto,
    FileReader: class {
      readAsDataURL(blob) {
        blob.text().then(text => {
          this.result = 'data:application/json;base64,' + Buffer.from(text).toString('base64');
          this.onload();
        });
      }
    },
  };
  context.globalThis = context;
  context.window = context;
  context.addEventListener = () => {};
  vm.runInNewContext(lifecycleSource, context);

  function FakeApp() {
    this.tabs = tabs;
    this.activeTabId = tabs[0].id;
    this.editorNodeId = null;
    this.state = tabs[0].state;
    this.io = {
      app: this,
      sanitizeFilename: name => String(name).replace(/[^\w-]+/g, '_'),
      buildSerializedProjectPayload: () => ({ schema: 'NeuroMapArchitect-SingleTab-v6' }),
      buildSerializedTabPayload: t => ({ id: t.id, title: t.state.root.text, root: t.state.root }),
    };
  }
  FakeApp.prototype.closeEditor = function () {};
  FakeApp.prototype.saveActiveTabSnapshot = function () {};
  FakeApp.prototype.renderTabBar = function () {};
  FakeApp.prototype.scheduleSave = function () {};
  FakeApp.prototype.showToast = function () {};
  FakeApp.prototype.activateTab = function (id) {
    this.activeTabId = id;
    this.state = this.tabs.find(t => t.id === id).state;
  };
  FakeApp.prototype.nmAsk = async function (options) {
    prompts.push(options);
    return askAnswer;
  };
  FakeApp.prototype.getStudyCardsForTab = () => [];
  function FakeIO() {}
  FakeIO.prototype.saveProjectFile = function () {};
  FakeIO.prototype.exportJSON = function () {};

  const app = new FakeApp();
  context.neuroMapApp = app;
  context.NMAndroid = {
    saveProject(filename, data, id) {
      writes.push({ filename, data, docId: null });
      context.NeuroMapLifecycle.androidSaved(id, { ok: true, docId: 'doc-1', filename });
    },
    overwriteProject(docId, data, filename, id) {
      writes.push({ filename, data, docId });
      context.NeuroMapLifecycle.androidSaved(id, { ok: true, docId, filename });
    },
  };
  context.NeuroMapLifecycle.install(FakeApp, FakeIO);
  const payloadOf = write =>
    JSON.parse(Buffer.from(write.data.split(',')[1], 'base64').toString('utf8'));
  return { app, context, writes, prompts, payloadOf };
}

function batchTabs(count, { originSheetCount = count } = {}) {
  return Array.from({ length: count }, (_, i) => ({
    id: 'tab-' + i,
    batchFile: true,
    _nmBatchGroupId: 'batch-1',
    originSheetIndex: i,
    originSheetCount,
    fileName: 'progetto.gk',
    androidDocId: 'doc-1',
    androidDocWritable: true,
    state: {
      isDirty: true,
      root: { id: 'root-' + i, text: 'Mappa ' + i, children: [] },
      images: [],
      relationships: [],
    },
  }));
}

test('androidSave writes every sheet of a multi-map file back as a batch', async () => {
  const { app, context, writes, payloadOf } = harness({ tabs: batchTabs(3) });
  const ok = await context.NeuroMapLifecycle.androidSave(app.io, {});
  assert.equal(ok, true);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].docId, 'doc-1');
  const payload = payloadOf(writes[0]);
  assert.equal(payload.schema, 'NeuroMapArchitect-WorkspaceBatch-v6');
  assert.deepEqual(payload.tabs.map(t => t.title), ['Mappa 0', 'Mappa 1', 'Mappa 2']);
  assert.ok(app.tabs.every(t => t.state.isDirty === false));
});

test('androidSave refuses to silently drop closed sheets', async () => {
  const { app, context, writes, prompts } = harness({
    tabs: batchTabs(2, { originSheetCount: 3 }),
    askAnswer: 'cancel',
  });
  const ok = await context.NeuroMapLifecycle.androidSave(app.io, {});
  assert.equal(ok, false);
  assert.equal(writes.length, 0, 'nothing may be written without explicit confirmation');
  assert.equal(prompts.length, 1);
});

test('saveAllTabs exists on Android and saves dirty batch tabs once', async () => {
  const { app, context, writes } = harness({ tabs: batchTabs(3) });
  assert.equal(typeof app.saveAllTabs, 'function');
  const ok = await app.saveAllTabs();
  assert.equal(ok, true);
  assert.equal(writes.length, 1, 'one batch write covers all sibling sheets');
  assert.equal(app.activeTabId, 'tab-0');
  assert.ok(app.tabs.every(t => t.state.isDirty === false));
  assert.ok(context.NeuroMapLifecycle);
});
