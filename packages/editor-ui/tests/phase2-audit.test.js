'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('GlaukaHooks registry exists identically on Desktop and Android preludes and handles unsubscribe safely', () => {
  for (const file of ['apps/desktop-shared/editor/prelude.js', 'apps/android/editor/prelude.js']) {
    const src = read(file);
    const start = src.indexOf('globalThis.GlaukaHooks =');
    const end = src.indexOf('    /**', start);
    assert.ok(start >= 0 && end > start, `Missing GlaukaHooks in ${file}`);
    const scope = {};
    new Function('globalThis', src.slice(start, end))(scope);
    const hooks = scope.GlaukaHooks;
    assert.ok(hooks && typeof hooks.on === 'function' && typeof hooks.emit === 'function');
    const calls = [];
    let off1;
    off1 = hooks.on('bindUI', (p) => {
      calls.push(['a', p]);
      off1();
    });
    hooks.on('bindUI', (p) => calls.push(['b', p]));
    assert.equal(hooks.has('bindUI'), true);
    assert.equal(hooks.emit('bindUI', 42), 2);
    assert.deepEqual(calls, [['a', 42], ['b', 42]]);
    assert.equal(hooks.emit('bindUI', 99), 1);
    assert.deepEqual(calls, [['a', 42], ['b', 42], ['b', 99]]);
  }
});

test('drawAmbientGrid batches all dots into a single beginPath and fill on Desktop and Android', () => {
  for (const file of ['apps/desktop-shared/editor/renderer.js', 'apps/android/editor/renderer.js']) {
    const src = read(file);
    const start = src.indexOf('      drawAmbientGrid() {');
    const end = src.indexOf('      drawThresholdGuides()', start);
    assert.ok(start >= 0 && end > start, `Missing drawAmbientGrid in ${file}`);
    const Probe = new Function('window', 'return class Probe{' + src.slice(start, end) + '}')({ innerWidth: 400, innerHeight: 300 });
    let beginCalls = 0;
    let fillCalls = 0;
    let arcCalls = 0;
    const p = new Probe();
    p.camera = { x: 0, y: 0, zoom: 1 };
    p.ctx = {
      save() {},
      restore() {},
      beginPath() { beginCalls++; },
      moveTo() {},
      arc() { arcCalls++; },
      fill() { fillCalls++; },
      fillStyle: '',
    };
    p.drawAmbientGrid();
    assert.ok(arcCalls > 40, `Expected grid dots in ${file}, got ${arcCalls}`);
    assert.equal(beginCalls, 1, `Expected 1 beginPath in ${file}`);
    assert.equal(fillCalls, 1, `Expected 1 fill in ${file}`);
  }
});

test('ai-workflows request tracks active controllers per kind so models/speech do not abort chat', () => {
  const src = read('packages/editor-ui/ai-workflows.js');
  assert.match(src, /this\._activeControllers \|\|= new Map\(\)/);
  assert.match(src, /if\(entry\.kind===reqKind\)\{entry\.controller\.abort\(\);this\._activeControllers\.delete\(prevId\);\}/);
  assert.match(src, /this\._activeControllers\.delete\(requestId\)/);
});

test('v5ImportCards sanitizes fields instead of spreading untrusted JSON onto studyCards', () => {
  for (const file of ['apps/desktop-shared/editor/study-interactions.js', 'apps/android/editor/study-interactions.js']) {
    const src = read(file);
    assert.doesNotMatch(src, /mapped\.push\(\{\.\.\.raw,/);
    assert.match(src, /srStatus=Number\.isInteger\(raw\.srStatus\)&&raw\.srStatus>=0&&raw\.srStatus<=3\?raw\.srStatus:0/);
    assert.match(src, /intervalDays:Math\.min\(3650,num\(rawSr\.intervalDays\)\)/);
  }
});

test('study-today paginates archive explicitly past 120 cards and aligns confident interval with 3 days', () => {
  const src = read('packages/editor-ui/study-today.js');
  assert.match(src, /let archiveLimit = 120;/);
  assert.match(src, /if \(items\.length > archiveLimit\)/);
  assert.match(src, /Math\.max\(3, Math\.min\(3650, Math\.round\(prev \* 2\.25\) \|\| 3\)\)/);
  assert.doesNotMatch(src, /Math\.max\(7, Math\.min\(3650, Math\.round\(prev \* 2\.25\) \|\| 7\)\)/);
});

test('desktop duplicateTab preserves branchGapX and rootBranchGap', () => {
  const src = read('apps/desktop-shared/editor/app-tabs.js');
  const start = src.indexOf('      duplicateTab() {');
  const end = src.indexOf('      closeTab(', start);
  assert.ok(start >= 0 && end > start);
  const body = src.slice(start, end);
  assert.match(body, /s\.branchGapX\s*=\s*nm68ClampGap\(original\.branchGapX\)/);
  assert.match(body, /s\.rootBranchGap\s*=\s*nmClampRootBranchGap\(original\.rootBranchGap\)/);
});

test('package.json sync:versions and test:build auto-detect python3 or python cross-platform', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.doesNotMatch(pkg.scripts['sync:versions'], /^python3\s/);
  assert.doesNotMatch(pkg.scripts['test:build'], /^python3\s/);
  assert.match(pkg.scripts['sync:versions'], /python3.*python/);
  assert.match(pkg.scripts['test:build'], /python3.*python/);
});
