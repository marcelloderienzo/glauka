'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('SM-2 scheduling tracks easeFactor (1.3-3.0) and reps on Desktop and Android', () => {
  const NOW = Date.UTC(2026, 11, 30, 12);
  for (const file of ['apps/desktop-shared/editor/study-interactions.js', 'apps/android/editor/study-interactions.js']) {
    const src = read(file);
    const start = src.indexOf('NeuroMapApp.prototype.rateFlashcard=function');
    const end = src.indexOf('NeuroMapApp.prototype.v5DeleteCard=function', start);
    assert.ok(start >= 0 && end > start, file);
    function App() {}
    new Function('NeuroMapApp', 'Date', src.slice(start, end))(App, { now: () => NOW });
    const app = new App();
    const card = { id: 'c1', sr: { intervalDays: 2, reviews: 1, lapses: 0 } };
    app._v5Deck = [card];
    app._v5CardIndex = 0;
    app._flashShowAnswer = true;
    app.v5CurrentCard = () => card;
    app.v5Staleness = () => 'fresh';
    app.scheduleSave = () => {};
    app.renderFlashcard = () => {};
    app.showToast = () => {};

    // Score 3 (confident) increases easeFactor from 2.5 to 2.6 and sets reps=1, interval=5
    app.rateFlashcard(3);
    assert.equal(card.sr.intervalDays, 5);
    assert.equal(card.sr.easeFactor, 2.6);
    assert.equal(card.sr.reps, 1);

    // Score 2 (hard) reduces easeFactor by 0.15
    app._flashShowAnswer = true;
    app.rateFlashcard(2);
    assert.equal(card.sr.easeFactor, 2.45);
    assert.equal(card.sr.reps, 2);
    assert.equal(card.sr.intervalDays, Math.max(1, Math.round(5 * 0.7)));

    // Score 1 (again) resets reps=0, interval=0, reduces easeFactor by 0.2
    app._flashShowAnswer = true;
    app.rateFlashcard(1);
    assert.equal(card.sr.easeFactor, 2.25);
    assert.equal(card.sr.reps, 0);
    assert.equal(card.sr.intervalDays, 0);
    assert.equal(card.sr.lapses, 1);
  }
});

test('Export Hub OPML writer uses Glauka title and preserves both _note and url attributes', () => {
  const src = read('packages/editor-ui/export-hub-core-writers.js');
  assert.match(src, /<head><title>Glauka export<\/title><\/head>/);
  assert.doesNotMatch(src, /<head><title>NeuroMap export<\/title><\/head>/);
  assert.match(src, /const href = safeHref\(n\.linkUrl\);/);
  assert.match(src, /\(href \? ' url="' \+ attr\(href\) \+ '"' : ""\)/);
});

test('DOCX importer uses DOMParser when available and keeps entity/malformed XML guards', () => {
  const src = read('apps/desktop-shared/editor/document-import-core.js');
  assert.match(src, /if\(typeof DOMParser==='function'\)/);
  assert.match(src, /doc\.querySelector\('parsererror'\)/);
  assert.match(src, /\/<!DOCTYPE\|<!ENTITY\/i\.test\(xml\)/);
});

test('CSS defines canonical --z-* scale tokens and eliminates 2147483647 z-index', () => {
  const layout = read('packages/editor-ui/workspace-layout.css');
  for (const token of ['--z-canvas', '--z-drag-preview', '--z-drag-status', '--z-panel', '--z-learn', '--z-modal', '--z-toast']) {
    assert.ok(layout.includes(token), `Missing ${token}`);
  }
  const creative = read('packages/editor-ui/creative-tools.css');
  assert.doesNotMatch(creative, /2147483647/);
});

test('PLATFORM_PARITY.md matches versions.json without stale 7.4.0-rc.1 references', () => {
  const versions = JSON.parse(read('versions.json'));
  const parity = read('docs/PLATFORM_PARITY.md');
  assert.ok(parity.includes(versions.editor));
  assert.ok(parity.includes(versions.android.version));
  assert.doesNotMatch(parity, /7\.4\.0-rc\.1/);
  assert.doesNotMatch(parity, /0\.6\.0-rc\.1-private/);
});
