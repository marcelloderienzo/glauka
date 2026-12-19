/* A bounded font list prevents arbitrary CSS/XML injection in saved documents. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.GlaukaNodeText = api;
})(globalThis, () => {
  "use strict";
  const FONTS = Object.freeze([
    "Inter",
    "Arial",
    "Verdana",
    "Georgia",
    "Times New Roman",
    "Courier New",
  ]);
  const family = (node) =>
    FONTS.includes(node?.fontFamily) ? node.fontFamily : "Inter";
  const cssFamily = (node) =>
    family(node) === "Inter"
      ? "Inter, -apple-system, sans-serif"
      : '"' +
        family(node) +
        '", ' +
        (["Georgia", "Times New Roman"].includes(family(node))
          ? "serif"
          : family(node) === "Courier New"
            ? "monospace"
            : "sans-serif");
  const svgFamily = (node) =>
    family(node) === "Inter"
      ? "Inter, -apple-system, sans-serif"
      : family(node) +
        ", " +
        (["Georgia", "Times New Roman"].includes(family(node))
          ? "serif"
          : family(node) === "Courier New"
            ? "monospace"
            : "sans-serif");
  const HEX_RE = /^#[0-9a-f]{6}$/i;
  const color = (node) =>
    HEX_RE.test(node?.fontColor || "") ? node.fontColor : null;
  const highlight = (node) =>
    HEX_RE.test(node?.fontHighlight || "") ? node.fontHighlight : null;
  const normalizeSpan = (raw) => {
    if (!raw || typeof raw !== "object") return {};
    const out = {};
    for (const k of ["bold", "italic", "underline", "strike"]) {
      if (typeof raw[k] === "boolean") out[k] = raw[k];
    }
    if (typeof raw.color === "string" && HEX_RE.test(raw.color)) {
      out.color = raw.color.toLowerCase();
    }
    if (typeof raw.highlight === "string" && HEX_RE.test(raw.highlight)) {
      out.highlight = raw.highlight.toLowerCase();
    }
    return out;
  };
  const sanitizeStyles = (text, spans) => {
    if (globalThis.NeuroMapCore?.sanitizeTextStyles) {
      return globalThis.NeuroMapCore.sanitizeTextStyles(text, spans);
    }
    const len = String(text ?? "").length;
    if (!len || !Array.isArray(spans) || !spans.length) return [];
    const marks = new Array(Math.min(len, 16384));
    for (const s of spans) {
      if (!s || typeof s !== "object") continue;
      const start = Math.max(0, Math.min(marks.length, Math.trunc(Number(s.start) || 0)));
      const end = Math.max(0, Math.min(marks.length, Math.trunc(Number(s.end) || 0)));
      const norm = normalizeSpan(s);
      if (end <= start || !Object.keys(norm).length) continue;
      for (let i = start; i < end; i++) {
        marks[i] = marks[i] ? { ...marks[i], ...norm } : { ...norm };
      }
    }
    const out = [];
    let i = 0;
    while (i < marks.length) {
      const cur = marks[i];
      if (!cur) {
        i++;
        continue;
      }
      const key = JSON.stringify(cur);
      let j = i + 1;
      while (j < marks.length && marks[j] && JSON.stringify(marks[j]) === key) j++;
      out.push({ start: i, end: j, ...cur });
      if (out.length >= 256) break;
      i = j;
    }
    return out;
  };
  const resolveBase = (node, base = null) => {
    const baseWeight = base?.fontWeight ?? node?.fontWeight ?? 400;
    const baseColor = base?.color ?? color(node);
    const rawHl = base?.highlight ?? highlight(node);
    const baseHighlight = HEX_RE.test(rawHl || "") ? rawHl.toLowerCase() : null;
    return {
      text: String(base?.text ?? node?.text ?? ""),
      fontWeight: baseWeight,
      bold: baseWeight >= 600,
      italic: Boolean(base?.fontItalic ?? node?.fontItalic),
      underline: Boolean(base?.fontUnderline ?? node?.fontUnderline),
      strike: Boolean(base?.fontStrike ?? node?.fontStrike),
      color: baseColor,
      highlight: baseHighlight,
    };
  };
  const mergeRun = (base, span, textSlice) => {
    const bold = span?.bold !== undefined ? span.bold : base.bold;
    const weight = bold
      ? Math.max(700, base.fontWeight)
      : span?.bold === false
        ? 400
        : base.fontWeight;
    return {
      text: textSlice,
      weight,
      bold,
      italic: span?.italic !== undefined ? span.italic : base.italic,
      underline: span?.underline !== undefined ? span.underline : base.underline,
      strike: span?.strike !== undefined ? span.strike : base.strike,
      color: span?.color || base.color,
      highlight: span?.highlight || base.highlight,
    };
  };
  const sameRunStyle = (a, b) =>
    a.weight === b.weight &&
    a.bold === b.bold &&
    a.italic === b.italic &&
    a.underline === b.underline &&
    a.strike === b.strike &&
    a.color === b.color &&
    a.highlight === b.highlight;
  const packRuns = (charRuns) => {
    const out = [];
    for (const run of charRuns) {
      if (!run.text) continue;
      const prev = out[out.length - 1];
      if (prev && sameRunStyle(prev, run)) prev.text += run.text;
      else out.push({ ...run });
    }
    return out;
  };
  const styleRuns = (node, base = null) => {
    const b = resolveBase(node, base);
    if (!b.text) return [];
    const spans =
      base?.text !== undefined && base.text !== node?.text
        ? []
        : sanitizeStyles(b.text, node?.textStyles);
    if (!spans.length) return [mergeRun(b, null, b.text)];
    const cuts = new Set([0, b.text.length]);
    for (const s of spans) {
      cuts.add(s.start);
      cuts.add(s.end);
    }
    const pts = [...cuts].sort((a, c) => a - c);
    const raw = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const start = pts[i];
      const end = pts[i + 1];
      if (end <= start) continue;
      const span = spans.find((s) => s.start <= start && s.end >= end);
      raw.push(mergeRun(b, span, b.text.slice(start, end)));
    }
    return packRuns(raw);
  };
  const styleRunsForLines = (node, lines, base = null) => {
    const b = resolveBase(node, base);
    const list = Array.isArray(lines) ? lines : [];
    const spans =
      base?.text !== undefined && base.text !== node?.text
        ? []
        : sanitizeStyles(b.text, node?.textStyles);
    if (!spans.length) {
      return list.map((line) => (line ? [mergeRun(b, null, line)] : []));
    }
    const charSpans = new Array(b.text.length);
    for (const s of spans) {
      for (let i = s.start; i < s.end; i++) charSpans[i] = s;
    }
    let cursor = 0;
    return list.map((line) => {
      if (!line) return [];
      const exact = b.text.indexOf(line, cursor);
      if (exact !== -1) {
        const raw = [];
        for (let k = 0; k < line.length; k++) {
          raw.push(mergeRun(b, charSpans[exact + k] || null, line[k]));
        }
        cursor = exact + line.length;
        return packRuns(raw);
      }
      const raw = [];
      let pos = cursor;
      for (let k = 0; k < line.length; k++) {
        const ch = line[k];
        while (pos < b.text.length && b.text[pos] !== ch && /\s/.test(b.text[pos])) {
          pos++;
        }
        const matchIdx = b.text[pos] === ch ? pos : b.text.indexOf(ch, pos);
        if (matchIdx !== -1 && matchIdx - pos <= 64) {
          raw.push(mergeRun(b, charSpans[matchIdx] || null, ch));
          pos = matchIdx + 1;
        } else {
          raw.push(mergeRun(b, null, ch));
        }
      }
      cursor = pos;
      return packRuns(raw);
    });
  };
  const runCssFont = (node, run, fontSize, fallbackFamily = "Inter, -apple-system, sans-serif") =>
    `${run?.italic ? "italic " : ""}${run?.weight ?? 400} ${fontSize}px ${cssFamily(node) || fallbackFamily}`;
  const measureLineRuns = (ctx, node, runs, fontSize, fallbackFamily) => {
    if (!Array.isArray(runs) || !runs.length) return 0;
    const prevFont = ctx.font;
    let total = 0;
    for (const run of runs) {
      if (!run.text) continue;
      const nextFont = runCssFont(node, run, fontSize, fallbackFamily);
      if (ctx.font !== nextFont) ctx.font = nextFont;
      total += ctx.measureText(run.text).width;
    }
    if (ctx.font !== prevFont) ctx.font = prevFont;
    return total;
  };
  const paintStyledLine = (ctx, node, runs, x, y, options = {}) => {
    if (!Array.isArray(runs) || !runs.length) return;
    const align = options.align || "center";
    const fontSize = options.fontSize || 16;
    const lineH = options.lineH || 22;
    const hairline = options.hairline || 1;
    const fallbackColor = options.defaultColor || "#f1f5f9";
    const fallbackFamily = options.fallbackFamily || "Inter, -apple-system, sans-serif";
    const prevFont = ctx.font;
    const prevFill = ctx.fillStyle;
    const prevAlign = ctx.textAlign;
    const measured = runs.map((run) => {
      const font = runCssFont(node, run, fontSize, fallbackFamily);
      if (ctx.font !== font) ctx.font = font;
      return { run, font, width: ctx.measureText(run.text).width };
    });
    const totalWidth = measured.reduce((sum, item) => sum + item.width, 0);
    let curX = x - (align === "right" ? totalWidth : align === "center" ? totalWidth / 2 : 0);
    ctx.textAlign = "left";
    for (let i = 0; i < measured.length; i++) {
      const { run, font, width } = measured[i];
      if (run.highlight && run.text) {
        const prevHl = i > 0 && measured[i - 1].run.highlight;
        const nextHl = i + 1 < measured.length && measured[i + 1].run.highlight;
        const padL = prevHl ? 0 : 2;
        const padR = nextHl ? 0 : 2;
        ctx.save();
        ctx.globalAlpha *= 0.54;
        ctx.fillStyle = run.highlight;
        ctx.fillRect(curX - padL, y - lineH * 0.45, width + padL + padR, lineH * 0.94);
        ctx.restore();
      }
      if (ctx.font !== font) ctx.font = font;
      ctx.fillStyle = run.color || fallbackColor;
      ctx.fillText(run.text, curX, y);
      if (run.strike && run.text) {
        ctx.save();
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = hairline;
        ctx.beginPath();
        ctx.moveTo(curX, y);
        ctx.lineTo(curX + width, y);
        ctx.stroke();
        ctx.restore();
      }
      if (run.underline && run.text) {
        ctx.save();
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = hairline;
        ctx.beginPath();
        ctx.moveTo(curX, y + fontSize * 0.43);
        ctx.lineTo(curX + width, y + fontSize * 0.43);
        ctx.stroke();
        ctx.restore();
      }
      curX += width;
    }
    ctx.font = prevFont;
    ctx.fillStyle = prevFill;
    ctx.textAlign = prevAlign;
  };
  return Object.freeze({
    FONTS,
    family,
    cssFamily,
    svgFamily,
    color,
    highlight,
    sanitizeStyles,
    styleRuns,
    styleRunsForLines,
    runCssFont,
    measureLineRuns,
    paintStyledLine,
  });
});
