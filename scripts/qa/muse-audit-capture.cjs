#!/usr/bin/env node
/* Deterministic visual audit capture for Glauka (real Chromium, no mocks).
   Usage: node scripts/qa/muse-audit-capture.cjs before|after
   Starts local staging servers on 5174 (desktop) / 5173 (android) if needed. */
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { chromium } = require('@playwright/test');

const phase = process.argv[2];
if (!['before', 'after'].includes(phase)) { console.error('usage: muse-audit-capture.cjs before|after'); process.exit(2); }
const root = path.resolve(__dirname, '..', '..');
const outDir = path.join(root, 'docs/qa/muse-audit', phase);
fs.mkdirSync(outDir, { recursive: true });
const DESKTOP = 'http://127.0.0.1:5174/index.html';
const ANDROID = 'http://127.0.0.1:5173/app/index.html';
const report = { phase, startedAt: new Date().toISOString(), shots: [], failures: [], errors: [], audits: {} };

async function up(url) { try { const r = await fetch(url); return r.ok; } catch { return false; } }
async function ensureServers() {
  const spawned = [];
  for (const [platform, port, url] of [['macos', 5174, DESKTOP], ['android', 5173, ANDROID]]) {
    if (await up(url)) continue;
    const child = spawn('python3', ['scripts/dev/serve.py', platform, '--port', String(port)], { cwd: root, stdio: 'ignore' });
    spawned.push(child);
    const deadline = Date.now() + 180000;
    while (!(await up(url))) {
      if (Date.now() > deadline) throw new Error('server timeout ' + platform);
      await new Promise(r => setTimeout(r, 1000));
    }
  }
  return spawned;
}

const RICH = () => {
  const a = window.neuroMapApp;
  document.querySelectorAll('.nm6-shade').forEach(e => e.classList.add('hidden'));
  const leaf = (text, extra = {}) => ({ text, children: [], ...extra });
  a.importHierarchy({
    text: 'Progetto Glauka 🧠', notes: 'Nota radice di audit',
    children: [
      { text: 'Strategia', sidePinned: 'right', children: [
        { text: 'Visione a lungo termine con una frase molto lunga che deve andare a capo senza uscire dal box del nodo', children: [leaf('Obiettivo 2027'), leaf('µm · 10⁻⁶ · H₂O · x²')] },
        { text: 'Mercato', children: [leaf('Concorrenti'), leaf('Prezzi €')] },
        leaf('Rischi') ] },
      { text: 'Prodotto', sidePinned: 'right', children: [
        { text: 'Canvas', children: [leaf('Drag rami'), leaf('Zoom e pan')] },
        { text: 'Viste collegate', children: [leaf('Kanban'), leaf('Organigramma')] },
        leaf('Offline') ] },
      { text: 'Studio', sidePinned: 'left', children: [
        { text: 'Flashcards SM-2', children: [leaf('Ripasso oggi'), leaf('Statistiche')] },
        { text: 'Appunti con link https://glauka.it e simboli α β γ', children: [leaf('Sintesi')] },
        leaf('Quiz') ] },
      { text: 'Dati', sidePinned: 'left', children: [
        { text: 'Salvataggi .gk/.glk', children: [leaf('Recovery'), leaf('Multi-scheda')] },
        { text: 'Import XMind/OPML', children: [leaf('Compatibilità')] },
        leaf('Backup') ] },
      { text: 'Team', sidePinned: 'right', children: [leaf('Marcello'), leaf('QA')] },
      { text: 'Lancio', sidePinned: 'left', children: [leaf('Release'), leaf('Comunicazione')] },
    ]
  }, { newTab: true });
  const s = a.state, by = {};
  s.getAllNodes().forEach(n => { by[n.text] = n.id; });
  try { s.addRelationship(by['Canvas'], by['Flashcards SM-2'], 'alimenta lo studio'); } catch {}
  try { s.addRelationship(by['Salvataggi .gk/.glk'], by['Release'], 'blocca'); } catch {}
  const statuses = ['todo', 'doing', 'done', 'todo', 'doing', 'done'];
  ['Canvas', 'Viste collegate', 'Flashcards SM-2', 'Salvataggi .gk/.glk', 'Mercato', 'Release']
    .forEach((t, i) => { try { s.setNodeWorkMetadata(by[t], { taskStatus: statuses[i], startDate: '2026-12-2' + i, dueDate: '2026-12-3' + (i % 2) }); } catch {} });
  const strat = s.findNode(by['Strategia']); if (strat) strat.boundary = { enabled: true, title: 'Area strategica' };
  // 1x1 real PNG attached image + a free image
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j2ioAAAAASUVORK5CYII=';
  s.images = [
    { id: 'audit-attached', src: png, width: 120, height: 80, mode: 'attached', attachedNodeId: by['Canvas'], aspectLocked: true, zLayer: 'front', offset: { dx: 30, dy: -110 }, worldPos: { x: 0, y: 0 } },
  ];
  a.studyCards = [
    { id: 'audit-card-1', sourceTabId: a.activeTabId, sourceNodeId: by['Canvas'], question: 'Come si sposta un ramo?', answer: 'Trascinalo sulla zona di destinazione.', sr: { dueAt: 0 } },
    { id: 'audit-card-2', sourceTabId: a.activeTabId, sourceNodeId: by['Mercato'], question: 'Qual è il prezzo?', answer: 'Da verificare.', sr: { dueAt: 0 } },
  ];
  s.undoStack = []; s.redoStack = [];
  a.markChanged(); a.recalculateAndRender();
  if (a.fitToScreen) a.fitToScreen(); else if (a.fitWholeMap) a.fitWholeMap();
  a.selectNode(by['Canvas']);
  return by;
};

async function settle(page, ms = 450) {
  await page.evaluate(async () => { await document.fonts.ready; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }).catch(() => {});
  await page.waitForTimeout(ms);
}
async function shot(page, name) {
  await settle(page);
  const file = path.join(outDir, name + '.png');
  await page.screenshot({ path: file, animations: 'disabled' });
  report.shots.push(name);
  console.log('shot', name);
}
async function attempt(page, name, fn) {
  try { await fn(); await shot(page, name); }
  catch (e) { report.failures.push({ name, error: String(e.message || e).slice(0, 300) }); console.log('FAIL', name, String(e.message || e).slice(0, 160)); }
}
async function reset(page) {
  await page.keyboard.press('Escape').catch(() => {});
  await page.evaluate(() => {
    document.querySelectorAll('.nm6-shade').forEach(e => e.classList.add('hidden'));
    const back = document.getElementById('nm-view-back'); if (back && back.offsetParent) back.click();
  }).catch(() => {});
  await page.waitForTimeout(200);
}
async function nodePoint(page, id, dy = 0) {
  return page.evaluate(({ id, dy }) => {
    const a = window.neuroMapApp, m = a.layout.getLayout(id);
    const p = a.renderer.worldToScreen(m.x, m.y);
    return { x: p.x, y: p.y + dy, w: m.width * a.renderer.camera.zoom, h: m.height * a.renderer.camera.zoom };
  }, { id, dy });
}
async function auditDom(page, label) {
  report.audits[label] = await page.evaluate(() => {
    const vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0'; };
    const btns = [...document.querySelectorAll('button,[role=button]')].filter(vis);
    const small = btns.filter(e => { const r = e.getBoundingClientRect(); return r.width < 24 || r.height < 24; })
      .map(e => ({ id: e.id, text: (e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 40), w: Math.round(e.getBoundingClientRect().width), h: Math.round(e.getBoundingClientRect().height) }));
    const unnamed = btns.filter(e => !(e.innerText || '').trim() && !e.getAttribute('aria-label') && !e.title).map(e => e.id || e.className.toString().slice(0, 40));
    const truncated = [...document.querySelectorAll('button,summary,label,.nm-view-card')].filter(vis)
      .filter(e => e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX === 'hidden')
      .map(e => ({ id: e.id, text: (e.innerText || '').trim().slice(0, 50), sw: e.scrollWidth, cw: e.clientWidth })).slice(0, 30);
    const offscreen = btns.filter(e => { const r = e.getBoundingClientRect(); return r.left < -2 || r.top < -2 || r.right > innerWidth + 2 || r.bottom > innerHeight + 2; })
      .map(e => ({ id: e.id, text: (e.innerText || '').trim().slice(0, 40) }));
    return { visibleButtons: btns.length, smallTargets: small, unnamed, truncated, offscreen,
      bodyClass: document.body.className, lang: document.documentElement.lang };
  });
}

async function newPage(browser, { width, height, lang = 'it', dark = false, mobile = false }) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, locale: lang === 'en' ? 'en-US' : 'it-IT', isMobile: mobile, hasTouch: mobile });
  const page = await ctx.newPage();
  page.on('pageerror', e => report.errors.push({ kind: 'pageerror', message: e.message }));
  page.on('console', m => { if (m.type() === 'error') report.errors.push({ kind: 'console.error', message: m.text().slice(0, 300) }); });
  await page.addInitScript(({ lang, dark }) => {
    localStorage.setItem('nm6_locale', lang);
    localStorage.setItem('neuromap.motion.v1', JSON.stringify({ branches: false, interface: false }));
    if (dark) {
      localStorage.setItem('nm_ui_skin_v1', JSON.stringify({ theme: 'slate', contrast: 'normal', readability: 'compact' }));
      localStorage.setItem('nm615.canvas.theme', 'night');
    }
  }, { lang, dark });
  return { ctx, page };
}
async function boot(page, url) {
  await page.goto(url);
  await page.waitForFunction(() => window.neuroMapApp?.state?.root, { timeout: 30000 });
  await settle(page, 900);
}

async function desktopSuite(browser, { dark = false, lang = 'it', prefix }) {
  const { ctx, page } = await newPage(browser, { width: 1440, height: 900, lang, dark });
  await boot(page, DESKTOP);
  await attempt(page, `${prefix}-01-home`, async () => {});
  await page.evaluate(() => { document.querySelectorAll('.nm6-shade').forEach(e => e.classList.add('hidden')); const c = document.getElementById('nm-home-close'); if (c) c.click(); });
  let ids = await page.evaluate(RICH); await settle(page, 700);
  await attempt(page, `${prefix}-02-editor-rich`, async () => { await auditDom(page, prefix + '-editor'); });
  if (!dark && lang === 'it') {
    // Menus one by one
    for (const [i, m] of ['file', 'edit', 'insert', 'view', 'tools', 'help'].entries()) {
      await attempt(page, `${prefix}-menu-${m}`, async () => { await reset(page); await page.click(`#btn-menu-${m}`); });
    }
    await reset(page);
    // Context menus: node + canvas
    await attempt(page, `${prefix}-context-node`, async () => {
      const p = await nodePoint(page, ids['Canvas']);
      await page.mouse.click(p.x, p.y, { button: 'right' });
    });
    await reset(page);
    await attempt(page, `${prefix}-context-canvas`, async () => { await page.mouse.click(240, 760, { button: 'right' }); });
    await reset(page);
    // Tabs overflow: create 11 tabs
    await attempt(page, `${prefix}-tabs-overflow`, async () => {
      await page.evaluate(() => { const a = window.neuroMapApp; for (let i = 0; i < 10; i++) a.createNewTab('Mappa di audit numero ' + (i + 2) + ' con titolo lungo'); });
      await settle(page, 500);
    });
    // back to rich tab (first created by seed is not necessarily index0; activate by root text)
    await page.evaluate(() => { const a = window.neuroMapApp; const t = a.tabs.find(t => (t.state?.root?.text || '').includes('Progetto Glauka')); if (t) a.activateTab(t.id); });
    ids = await page.evaluate(RICH); await settle(page, 600);
    // Narrow window
    await attempt(page, `${prefix}-editor-1024`, async () => { await page.setViewportSize({ width: 1024, height: 768 }); await page.evaluate(() => window.neuroMapApp.fitToScreen?.()); });
    await page.setViewportSize({ width: 1440, height: 900 }); await settle(page, 400);
    // Inline editing: root / right / left / multiline
    for (const [label, key] of [['root', 'Progetto Glauka 🧠'], ['right', 'Canvas'], ['left', 'Flashcards SM-2'], ['multiline', 'Visione a lungo termine con una frase molto lunga che deve andare a capo senza uscire dal box del nodo']]) {
      await attempt(page, `${prefix}-inline-${label}`, async () => {
        await reset(page);
        await page.evaluate(id => { const a = window.neuroMapApp; a.selectNode(id); a.editSelected(); }, ids[key]);
        await page.waitForSelector('#inline-editor-input', { timeout: 5000 });
      });
      await page.keyboard.press('Escape').catch(() => {});
    }
    // Branch styles
    for (const style of ['neon', 'elbow', 'straight', 'xmind8', 'buzan', 'simple', 'radial', 'dashed', 'wave', 'fork']) {
      await attempt(page, `${prefix}-branch-${style}`, async () => {
        await page.evaluate(s => { const a = window.neuroMapApp; a.state.branchStyle = s; a.markChanged(); a.recalculateAndRender(); a.fitToScreen?.(); }, style);
      });
    }
    await page.evaluate(() => { const a = window.neuroMapApp; a.state.branchStyle = 'neon'; a.markChanged(); a.recalculateAndRender(); a.fitToScreen?.(); });
    // Drag sequences
    const drag = async (name, fromKey, toKey, dy, alt = false) => {
      await attempt(page, name + '-during', async () => {
        ids = await page.evaluate(RICH); await settle(page, 600);
        const from = await nodePoint(page, ids[fromKey]);
        const to = await nodePoint(page, ids[toKey], dy);
        if (alt) await page.keyboard.down('Alt');
        await page.mouse.move(from.x, from.y); await page.mouse.down();
        await page.mouse.move(to.x, to.y, { steps: 14 });
        await settle(page, 350);
        report.audits[name] = await page.evaluate(() => {
          const el = document.getElementById('nm-drag-preview'), st = document.getElementById('nm-drag-status');
          return { preview: !!el, intent: el?.dataset?.intent || null, status: st?.textContent?.trim() || null,
            statusVisible: st ? getComputedStyle(st).display !== 'none' && st.getBoundingClientRect().height > 0 : false };
        });
      });
      await page.mouse.up().catch(() => {});
      if (alt) await page.keyboard.up('Alt').catch(() => {});
      await attempt(page, name + '-after', async () => { await settle(page, 400); });
      // undo to restore
      await page.evaluate(() => { try { window.neuroMapApp.undo(); } catch {} }).catch(() => {});
    };
    await drag(`${prefix}-drag-reorder`, 'Mercato', 'Visione a lungo termine con una frase molto lunga che deve andare a capo senza uscire dal box del nodo', -46);
    await drag(`${prefix}-drag-reparent`, 'Quiz', 'Canvas', 0, true);
    await drag(`${prefix}-drag-side-switch`, 'Team', 'Progetto Glauka 🧠', -120);
    // Multi-select
    await attempt(page, `${prefix}-multiselect`, async () => {
      ids = await page.evaluate(RICH); await settle(page, 500);
      await page.evaluate(list => { const a = window.neuroMapApp; a.state.selectedNodeIds = list; a.selectNode(list[0]); a.state.selectedNodeIds = list; a.requestRender?.(); a.recalculateAndRender(); }, [ids['Canvas'], ids['Viste collegate'], ids['Offline']]);
    });
    // Views
    for (const mode of ['orgchart', 'concept-tree', 'concept-network', 'flowchart', 'kanban', 'timeline']) {
      await attempt(page, `${prefix}-view-${mode}`, async () => {
        await reset(page); ids = await page.evaluate(RICH); await settle(page, 500);
        await page.evaluate(m => window.NeuroMapLinkedViews.setMode(window.neuroMapApp, m), mode);
        await settle(page, 700);
        const fit = page.locator('#nm-view-zoom-fit');
        if (await fit.isVisible().catch(() => false)) await fit.click().catch(() => {});
      });
    }
    await reset(page); ids = await page.evaluate(RICH); await settle(page, 500);
    // Panels / modes
    await attempt(page, `${prefix}-layout-panel`, async () => { await page.click('#v6-show-layout'); });
    await reset(page);
    await attempt(page, `${prefix}-inspector`, async () => { await page.click('#btn-toggle-inspector'); await auditDom(page, prefix + '-inspector'); });
    await reset(page);
    await attempt(page, `${prefix}-insert-creative`, async () => { await page.click('#nm-open-insert'); });
    await reset(page);
    await attempt(page, `${prefix}-learn`, async () => { await page.click('#nm-learn-open'); });
    await reset(page);
    await attempt(page, `${prefix}-flashcards`, async () => { await page.evaluate(() => window.neuroMapApp.openFlashcards()); await settle(page, 600); });
    await reset(page);
    await attempt(page, `${prefix}-spotlight-search`, async () => { await page.click('#btn-spotlight'); await page.keyboard.type('Canvas'); await settle(page, 500); });
    await reset(page);
    await attempt(page, `${prefix}-find-ctrlf`, async () => { await page.keyboard.press('Control+f'); await settle(page, 500); });
    await reset(page);
    await attempt(page, `${prefix}-navigation-minimap`, async () => { await page.click('#nm614-open-navigation'); });
    await reset(page);
    await attempt(page, `${prefix}-export-hub`, async () => { await page.evaluate(() => window.neuroMapApp._nmExportHub.open()); await settle(page, 600); await auditDom(page, prefix + '-export'); });
    await reset(page);
    await attempt(page, `${prefix}-ai-studio`, async () => { await page.click('#btn-ai-settings'); await settle(page, 800); });
    await reset(page);
    await attempt(page, `${prefix}-history`, async () => { await page.click('#gl-history-quick'); await settle(page, 600); });
    await reset(page);
    await attempt(page, `${prefix}-shortcuts`, async () => {
      await page.click('#btn-menu-help'); await settle(page, 300);
      const b = page.locator('#btn-shortcuts'); if (await b.isVisible().catch(() => false)) await b.click();
      await settle(page, 500);
    });
    await reset(page);
    await attempt(page, `${prefix}-zen`, async () => {
      await page.click('#btn-menu-view'); await settle(page, 300);
      await page.click('#nm616-zen-switch'); await settle(page, 500);
    });
    await page.evaluate(() => document.getElementById('nm616-zen-exit')?.click()).catch(() => {});
    // Settings categories
    for (const cat of ['appearance', 'editor', 'navigation', 'cloud']) {
      await attempt(page, `${prefix}-settings-${cat}`, async () => {
        await reset(page);
        await page.click('#gl-settings-quick'); await settle(page, 600);
        const nav = page.locator(`#gl-settings-nav button[data-category="${cat}"]`);
        if (await nav.isVisible().catch(() => false)) await nav.click();
        await settle(page, 500);
      });
    }
    await reset(page);
    // Dirty close decision dialog (protective save dialog)
    await attempt(page, `${prefix}-close-dirty-dialog`, async () => {
      ids = await page.evaluate(RICH); await settle(page, 500);
      await page.evaluate(() => { const a = window.neuroMapApp; a.state.root.text = 'Progetto Glauka modificato'; a.markChanged(); window.__closePromise = a.closeTab(a.activeTabId); });
      await settle(page, 700);
    });
    await page.keyboard.press('Escape').catch(() => {});
    await page.evaluate(() => { document.querySelectorAll('#nm-decision-actions button').forEach(b => { if (/annulla|cancel/i.test(b.textContent)) b.click(); }); }).catch(() => {});
  }
  await ctx.close();
}

async function androidSuite(browser, { dark = false, lang = 'it', prefix }) {
  const { ctx, page } = await newPage(browser, { width: 390, height: 844, lang, dark, mobile: true });
  await boot(page, ANDROID);
  await attempt(page, `${prefix}-01-welcome`, async () => {});
  await page.evaluate(() => { document.querySelectorAll('.nm6-shade').forEach(e => e.classList.add('hidden')); document.getElementById('nm6-welcome-start')?.click(); });
  await settle(page, 600);
  let ids = await page.evaluate(RICH); await settle(page, 700);
  await attempt(page, `${prefix}-02-editor-rich`, async () => { await auditDom(page, prefix + '-editor'); });
  if (!dark && lang === 'it') {
    await attempt(page, `${prefix}-add-sheet`, async () => { await page.click('#glauka-add-open'); });
    await reset(page);
    await attempt(page, `${prefix}-options`, async () => { await page.click('#glauka-options-open'); await settle(page, 600); });
    await reset(page);
    await attempt(page, `${prefix}-projects`, async () => { await page.click('#glauka-projects-open'); await settle(page, 600); });
    await reset(page);
    await attempt(page, `${prefix}-inspector-style`, async () => { await page.click('#glauka-style-open'); await settle(page, 700); await auditDom(page, prefix + '-inspector'); });
    await reset(page);
    await attempt(page, `${prefix}-views-picker`, async () => { const b = page.locator('#glauka-views-open'); if (await b.isVisible().catch(() => false)) await b.click(); await settle(page, 600); });
    await reset(page);
    for (const mode of ['kanban', 'orgchart', 'concept-tree']) {
      await attempt(page, `${prefix}-view-${mode}`, async () => {
        await reset(page); ids = await page.evaluate(RICH); await settle(page, 500);
        await page.evaluate(m => window.NeuroMapLinkedViews.setMode(window.neuroMapApp, m), mode);
        await settle(page, 700);
      });
    }
    await reset(page); ids = await page.evaluate(RICH); await settle(page, 500);
    await attempt(page, `${prefix}-study`, async () => { await page.click('#nm74-launch'); await settle(page, 900); });
    await reset(page);
    await attempt(page, `${prefix}-inline-edit`, async () => {
      await page.evaluate(id => { const a = window.neuroMapApp; a.selectNode(id); a.editSelected(); }, ids['Canvas']);
      await page.waitForSelector('#inline-editor-input', { timeout: 5000 });
    });
    await page.keyboard.press('Escape').catch(() => {});
    await attempt(page, `${prefix}-context-node`, async () => {
      const p = await nodePoint(page, ids['Canvas']);
      await page.mouse.click(p.x, p.y, { button: 'right' }); await settle(page, 500);
    });
    await reset(page);
  }
  await ctx.close();
}

(async () => {
  const spawned = await ensureServers();
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    await desktopSuite(browser, { prefix: 'desktop-light-it' });
    await desktopSuite(browser, { dark: true, prefix: 'desktop-dark-it' });
    await desktopSuite(browser, { lang: 'en', prefix: 'desktop-light-en' });
    await androidSuite(browser, { prefix: 'android-light-it' });
    await androidSuite(browser, { dark: true, prefix: 'android-dark-it' });
    await androidSuite(browser, { lang: 'en', prefix: 'android-light-en' });
  } finally {
    await browser.close();
    spawned.forEach(c => c.kill());
  }
  report.finishedAt = new Date().toISOString();
  report.shotCount = report.shots.length;
  fs.writeFileSync(path.join(root, 'docs/qa/muse-audit', phase + '-audit.json'), JSON.stringify(report, null, 2));
  console.log(`DONE ${phase}: ${report.shots.length} shots, ${report.failures.length} failures, ${report.errors.length} console/page errors`);
  if (report.failures.length) console.log(JSON.stringify(report.failures, null, 1));
  if (report.errors.length) console.log(JSON.stringify(report.errors.slice(0, 20), null, 1));
})().catch(e => { console.error(e); process.exit(1); });
