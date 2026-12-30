#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..", "..");
const FONTS_DIR = path.join(REPO_ROOT, "apps", "website", "assets", "fonts");
const LOGO_SVG_PATH = path.join(REPO_ROOT, "apps", "website", "assets", "glauka-mark.svg");

function toDataUrl(filePath, mime) {
  const buf = fs.readFileSync(filePath);
  return `data:${mime};base64,${buf.toString("base64")}`;
}

function buildFontsCss() {
  const dm400 = toDataUrl(path.join(FONTS_DIR, "dm-sans-400.woff2"), "font/woff2");
  const dm600 = toDataUrl(path.join(FONTS_DIR, "dm-sans-600.woff2"), "font/woff2");
  const serifNormal = toDataUrl(path.join(FONTS_DIR, "instrument-serif-normal.woff2"), "font/woff2");
  const serifItalic = toDataUrl(path.join(FONTS_DIR, "instrument-serif-italic.woff2"), "font/woff2");
  return `
    @font-face { font-family: 'DMSans'; src: url('${dm400}') format('woff2'); font-weight: 400; font-style: normal; }
    @font-face { font-family: 'DMSans'; src: url('${dm600}') format('woff2'); font-weight: 600 900; font-style: normal; }
    @font-face { font-family: 'InstSerif'; src: url('${serifNormal}') format('woff2'); font-weight: 400; font-style: normal; }
    @font-face { font-family: 'InstSerif'; src: url('${serifItalic}') format('woff2'); font-weight: 400; font-style: italic; }
  `;
}

async function renderHtmlPng(page, html, outPath, omitBackground = true) {
  await page.setContent(html, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: outPath, omitBackground });
}

function liveOverlayHtml(fontsCss, logoSvg, { pill, headlineHtml, subline, accentBar = false }) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    ${fontsCss}
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 1080px; height: 1920px; background: transparent; overflow: hidden; font-family: 'DMSans', 'Segoe UI', sans-serif; }
    .bottom-scrim {
      position: absolute; inset: auto 0 0 0; height: 960px;
      background: linear-gradient(0deg, rgba(14,10,30,0.90) 0%, rgba(14,10,30,0.72) 52%, rgba(14,10,30,0) 100%);
    }
    .safe-lower {
      position: absolute; top: 1120px; left: 48px; width: 860px;
      display: flex; flex-direction: column; align-items: flex-start; gap: 16px;
    }
    .pill {
      display: inline-flex; align-items: center; gap: 12px;
      padding: 11px 22px; border-radius: 999px;
      background: rgba(18, 13, 42, 0.84);
      border: 2px solid rgba(167, 139, 250, 0.72);
      color: #e9d5ff; font-size: 25px; font-weight: 700; letter-spacing: 0.08em;
      text-transform: uppercase;
      box-shadow: 0 12px 32px rgba(0,0,0,0.42);
    }
    .pill svg { width: 26px; height: 26px; stroke: #c4b5fd; }
    .headline {
      font-size: 70px; line-height: 1.05; font-weight: 800; letter-spacing: -0.025em;
      color: #ffffff;
      text-shadow: 0 6px 28px rgba(0,0,0,0.78), 0 2px 6px rgba(0,0,0,0.92);
    }
    .headline .acc {
      color: #c4b5fd;
      text-shadow: 0 6px 28px rgba(0,0,0,0.78), 0 0 24px rgba(139,92,246,0.55);
    }
    .headline .warn {
      color: #fde68a;
      text-shadow: 0 6px 28px rgba(0,0,0,0.78);
    }
    .subline {
      font-size: 34px; line-height: 1.24; font-weight: 600; color: rgba(245, 243, 255, 0.96);
      background: rgba(16, 12, 36, 0.76);
      border-left: 6px solid #8b5cf6;
      padding: 13px 22px; border-radius: 14px;
      box-shadow: 0 10px 28px rgba(0,0,0,0.42);
    }
    .brand-foot {
      position: absolute; top: 1515px; left: 48px;
      display: inline-flex; align-items: center; gap: 14px;
      padding: 11px 22px; border-radius: 999px;
      background: rgba(18, 13, 42, 0.80); border: 1.5px solid rgba(255,255,255,0.24);
      color: #fff; font-size: 25px; font-weight: 600;
    }
    .brand-foot svg { width: 24px; height: 24px; stroke: #c4b5fd; }
  </style></head><body>
    <div class="bottom-scrim"></div>
    <div class="safe-lower">
      <div class="pill">${accentBar ? logoSvg : ""}${pill}</div>
      <div class="headline">${headlineHtml}</div>
      ${subline ? `<div class="subline">${subline}</div>` : ""}
    </div>
    ${accentBar ? `<div class="brand-foot">${logoSvg}<span>glauka.it · Gratis su PC, Mac e Android</span></div>` : ""}
  </body></html>`;
}

function softwareFrameOverlayHtml(fontsCss, logoSvg, { stepIdx, stepTag, headlineHtml, subline }) {
  // Viewport cutout box: x=36, y=455, w=1008, h=970, radius=30px
  const X = 36, Y = 455, W = 1008, H = 970, R = 30;
  const dots = [1, 2, 3, 4]
    .map((i) => `<span class="dot ${i === stepIdx ? "active" : i < stepIdx ? "done" : ""}"></span>`)
    .join("");
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    ${fontsCss}
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 1080px; height: 1920px; background: transparent; overflow: hidden; font-family: 'DMSans', 'Segoe UI', sans-serif; }
    svg.backdrop { position: absolute; inset: 0; width: 1080px; height: 1920px; }
    .safe-top {
      position: absolute; top: 155px; left: 48px; width: 920px;
      display: flex; flex-direction: column; align-items: flex-start; gap: 14px;
    }
    .step-pill {
      display: inline-flex; align-items: center; gap: 12px;
      padding: 11px 22px; border-radius: 999px;
      background: #6441df; color: #ffffff;
      font-size: 24px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase;
      box-shadow: 0 10px 24px rgba(100, 65, 223, 0.28);
    }
    .headline {
      font-size: 66px; line-height: 1.06; font-weight: 800; letter-spacing: -0.025em;
      color: #16122e;
    }
    .headline .acc { color: #6441df; }
    .subline {
      font-size: 32px; line-height: 1.25; font-weight: 600; color: #47416a;
    }
    .frame-border {
      position: absolute; left: ${X}px; top: ${Y}px; width: ${W}px; height: ${H}px;
      border-radius: ${R}px;
      border: 3px solid rgba(100, 65, 223, 0.28);
      box-shadow: 0 28px 68px rgba(45, 28, 110, 0.18), inset 0 0 0 1px rgba(255,255,255,0.65);
      pointer-events: none;
    }
    .foot {
      position: absolute; top: 1468px; left: 48px; width: 850px;
      display: flex; align-items: center; justify-content: space-between;
      padding: 16px 26px; border-radius: 22px;
      background: rgba(255, 255, 255, 0.90);
      border: 1.5px solid rgba(100, 65, 223, 0.18);
      box-shadow: 0 12px 30px rgba(34, 21, 86, 0.09);
    }
    .foot-brand {
      display: flex; align-items: center; gap: 14px;
      font-size: 27px; font-weight: 700; color: #1b1636;
    }
    .foot-brand svg { width: 30px; height: 30px; stroke: #6441df; }
    .foot-brand span.muted { font-weight: 500; color: #5f5885; }
    .dots { display: flex; align-items: center; gap: 10px; }
    .dot { width: 14px; height: 14px; border-radius: 999px; background: #dcd6f7; }
    .dot.done { background: #a78bfa; }
    .dot.active { width: 42px; background: #6441df; }
  </style></head><body>
    <svg class="backdrop" viewBox="0 0 1080 1920" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#f7f5ff"/>
          <stop offset="50%" stop-color="#ece7ff"/>
          <stop offset="100%" stop-color="#f5f3ff"/>
        </linearGradient>
        <radialGradient id="glowTop" cx="20%" cy="10%" r="55%">
          <stop offset="0%" stop-color="#c4b5fd" stop-opacity="0.45"/>
          <stop offset="100%" stop-color="#c4b5fd" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="glowBot" cx="80%" cy="85%" r="50%">
          <stop offset="0%" stop-color="#a78bfa" stop-opacity="0.32"/>
          <stop offset="100%" stop-color="#a78bfa" stop-opacity="0"/>
        </radialGradient>
        <mask id="cutout">
          <rect x="0" y="0" width="1080" height="1920" fill="white"/>
          <rect x="${X}" y="${Y}" width="${W}" height="${H}" rx="${R}" ry="${R}" fill="black"/>
        </mask>
      </defs>
      <g mask="url(#cutout)">
        <rect x="0" y="0" width="1080" height="1920" fill="url(#bgGrad)"/>
        <rect x="0" y="0" width="1080" height="1920" fill="url(#glowTop)"/>
        <rect x="0" y="0" width="1080" height="1920" fill="url(#glowBot)"/>
      </g>
    </svg>
    <div class="safe-top">
      <div class="step-pill">${stepTag}</div>
      <div class="headline">${headlineHtml}</div>
      <div class="subline">${subline}</div>
    </div>
    <div class="frame-border"></div>
    <div class="foot">
      <div class="foot-brand">${logoSvg}<span>glauka.it</span><span class="muted">· 100% offline</span></div>
      <div class="dots">${dots}</div>
    </div>
  </body></html>`;
}

function endCardHtml(fontsCss, logoSvg) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    ${fontsCss}
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 1080px; height: 1920px; overflow: hidden;
      font-family: 'DMSans', 'Segoe UI', sans-serif;
      background: radial-gradient(circle at 22% 18%, rgba(167,139,250,0.34), transparent 52%),
                  radial-gradient(circle at 82% 82%, rgba(124,58,237,0.38), transparent 55%),
                  linear-gradient(155deg, #120d29 0%, #261862 52%, #3f279c 100%);
      color: #ffffff;
    }
    .wrap {
      position: absolute; inset: 220px 70px 300px 70px;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      text-align: center; gap: 36px;
    }
    .icon-box {
      width: 156px; height: 156px; border-radius: 40px;
      background: rgba(255,255,255,0.96);
      display: flex; align-items: center; justify-content: center;
      box-shadow: 0 28px 70px rgba(0,0,0,0.45), 0 0 0 8px rgba(196,181,253,0.22);
    }
    .icon-box svg { width: 92px; height: 92px; stroke: #6441df; }
    .wordmark { font-size: 112px; font-weight: 800; letter-spacing: -0.03em; line-height: 1; }
    .tagline {
      font-family: 'InstSerif', Georgia, serif; font-style: italic;
      font-size: 62px; line-height: 1.12; color: #e9d5ff; font-weight: 400;
    }
    .cta {
      margin-top: 12px;
      padding: 26px 64px; border-radius: 999px;
      background: #ffffff; color: #2b1875;
      font-size: 52px; font-weight: 800; letter-spacing: -0.02em;
      box-shadow: 0 24px 60px rgba(0,0,0,0.42);
    }
    .badges {
      display: flex; flex-wrap: wrap; justify-content: center; gap: 16px; margin-top: 8px;
    }
    .badge {
      padding: 14px 28px; border-radius: 999px;
      background: rgba(255,255,255,0.12); border: 1.5px solid rgba(255,255,255,0.28);
      font-size: 28px; font-weight: 600; color: #f5f3ff;
    }
    .sub-cta { font-size: 32px; font-weight: 600; color: rgba(233,213,255,0.88); }
  </style></head><body>
    <div class="wrap">
      <div class="icon-box">${logoSvg}</div>
      <div class="wordmark">Glauka</div>
      <div class="tagline">Studia più veloce. Tutto offline.</div>
      <div class="cta">glauka.it</div>
      <div class="sub-cta">Scaricala gratis · Link in bio</div>
      <div class="badges">
        <span class="badge">Windows · macOS · Android</span>
        <span class="badge">100% Offline</span>
        <span class="badge">Open Source</span>
      </div>
    </div>
  </body></html>`;
}

async function main() {
  const outDir = process.argv[2];
  if (!outDir) {
    console.error("Usage: node render-epic-reel-overlays.mjs <outDir>");
    process.exit(1);
  }
  fs.mkdirSync(outDir, { recursive: true });
  const fontsCss = buildFontsCss();
  const logoSvg = fs.readFileSync(LOGO_SVG_PATH, "utf8");

  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
    const page = await context.newPage();

    await renderHtmlPng(
      page,
      liveOverlayHtml(fontsCss, logoSvg, {
        pill: "SESSIONE D'ESAME",
        headlineHtml: `800 PAGINE<br><span class="warn">PER L'ESAME…</span>`,
        subline: "Tomi infiniti e zero tempo per riassumere.",
      }),
      path.join(outDir, "ov_hook1.png"),
      true
    );

    await renderHtmlPng(
      page,
      liveOverlayHtml(fontsCss, logoSvg, {
        pill: "IL PROBLEMA DI SEMPRE",
        headlineHtml: `E STAI ANCORA<br><span class="acc">COPIANDO A MANO?</span>`,
        subline: "C'è un modo molto più veloce.",
      }),
      path.join(outDir, "ov_hook2.png"),
      true
    );

    await renderHtmlPng(
      page,
      liveOverlayHtml(fontsCss, logoSvg, {
        pill: "LA SVOLTA OFFLINE",
        headlineHtml: `BASTA.<br><span class="acc">APRI GLAUKA.</span>`,
        subline: "Dai PDF universitari alle mappe in pochi secondi.",
        accentBar: true,
      }),
      path.join(outDir, "ov_pivot.png"),
      true
    );

    await renderHtmlPng(
      page,
      softwareFrameOverlayHtml(fontsCss, logoSvg, {
        stepIdx: 1,
        stepTag: "01 · OCR OFFLINE DA PDF",
        headlineHtml: `LEGGI IL PDF<br><span class="acc">E CREA NUOVE MAPPE</span>`,
        subline: "Elaborazione 100% locale · nessun file online",
      }),
      path.join(outDir, "ov_sw_ocr.png"),
      true
    );

    await renderHtmlPng(
      page,
      softwareFrameOverlayHtml(fontsCss, logoSvg, {
        stepIdx: 2,
        stepTag: "02 · DA APPUNTI A MAPPE",
        headlineHtml: `<span class="acc">10 MAPPE</span> IN 1 CLIC<br>DA MARKDOWN`,
        subline: "Oltre 400 concetti divisi subito in schede ordinate",
      }),
      path.join(outDir, "ov_sw_tabs.png"),
      true
    );

    await renderHtmlPng(
      page,
      softwareFrameOverlayHtml(fontsCss, logoSvg, {
        stepIdx: 3,
        stepTag: "03 · MAPPE VISIVE + AI",
        headlineHtml: `GOOGLE AI MODE <span class="acc">GRATIS</span><br>E TAVOLE ANATOMICHE`,
        subline: "Spiegazioni mirate e immagini sui rami chiave",
      }),
      path.join(outDir, "ov_sw_illus.png"),
      true
    );

    await renderHtmlPng(
      page,
      softwareFrameOverlayHtml(fontsCss, logoSvg, {
        stepIdx: 4,
        stepTag: "04 · RIPASSO E 7 VISTE",
        headlineHtml: `FLASHCARD E <span class="acc">7 VISTE</span><br>SULLO STESSO FILE`,
        subline: "Mappa, Organigramma, Albero e Kanban collegati",
      }),
      path.join(outDir, "ov_sw_views.png"),
      true
    );

    await renderHtmlPng(
      page,
      liveOverlayHtml(fontsCss, logoSvg, {
        pill: "MISSIONE COMPIUTA",
        headlineHtml: `STUDIA IN<br><span class="acc">METÀ TEMPO</span>`,
        subline: "Appunti ordinati, pronti su PC e Android.",
        accentBar: true,
      }),
      path.join(outDir, "ov_payoff.png"),
      true
    );

    await renderHtmlPng(page, endCardHtml(fontsCss, logoSvg), path.join(outDir, "endcard.png"), false);
  } finally {
    await browser.close();
  }
  console.log("Rendered all 9 overlays into", outDir);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
