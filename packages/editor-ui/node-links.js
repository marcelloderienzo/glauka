/* Note and link marks on a node. They sit inside the right padding of the
   label box, aligned with the text line, so collapse badges and child branches
   never overlap them; maps without notes or links keep identical geometry. */
(function (root) {
  "use strict";
  const EXEC = /\.(exe|bat|cmd|ps1|vbs|msi|sh|app|command|com|scr)$/i;
  const tr = (it, en) => root.GlaukaI18n?.pair?.(it, en) ?? (document.documentElement.lang === "en" ? en : it);
  function reserve(node) {
    if (!node) return { count: 0, width: 0, gap: 0, total: 0 };
    const notes = String(node.notes || "").trim();
    const link = classify(node.linkUrl);
    const count = (notes ? 1 : 0) + (link.ok ? 1 : 0);
    if (!count) return { count: 0, width: 0, gap: 0, total: 0 };
    const hasArt = Boolean(
      node.objectArt &&
        (root.NeuroMapCreativeCore ? root.NeuroMapCreativeCore.objectArt(node.objectArt) : node.objectArt.id),
    );
    if (hasArt) return { count, width: 0, gap: 0, total: 0 };
    const size = 14;
    const innerGap = 3;
    const gap = 8;
    const width = count * size + (count - 1) * innerGap;
    return { count, width, gap, total: width + gap };
  }
  function marks(node, metrics) {
    if (!node || !metrics) return [];
    const notes = String(node.notes || "").trim();
    const link = classify(node.linkUrl);
    const count = (notes ? 1 : 0) + (link.ok ? 1 : 0);
    if (!count) return [];
    const size = 14;
    const innerGap = 3;
    const totalW = count * size + (count - 1) * innerGap;
    const artGeom = (node.objectArt || metrics.objectArtSize)
      ? root.NeuroMapCreativeCore?.objectGeometry?.(node, metrics)
      : null;
    let x;
    let y;
    if (artGeom) {
      x = artGeom.labelX + artGeom.labelWidth + 6;
      y = artGeom.labelY + artGeom.labelHeight / 2 - size / 2;
    } else if (metrics.objectArtSize > 0) {
      x = metrics.x + metrics.width / 2 - 8 - totalW;
      y = metrics.y + metrics.height / 2 - 14 - size / 2;
    } else {
      const isRoot = metrics.depth === 0 || node.side === "root";
      const rightPad = isRoot ? 14 : 8;
      x = metrics.x + metrics.width / 2 - rightPad - totalW;
      const centerY = isRoot ? metrics.y : metrics.y - 2;
      y = centerY - size / 2;
    }
    const out = [];
    if (notes) {
      out.push({ kind: "note", x, y, s: size });
      x += size + innerGap;
    }
    if (link.ok) out.push({ kind: "link", x, y, s: size, file: link.kind === "file" });
    return out;
  }
  function classify(raw) {
    const text = String(raw || "").trim();
    if (!text || text.length > 2048 || text.includes("\0")) return { ok: false };
    if (/^(javascript|data|vbscript):/i.test(text)) return { ok: false };
    if (/^https?:\/\//i.test(text)) {
      try {
        const url = new URL(text);
        if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || !url.host) return { ok: false };
        return { ok: true, kind: "web", value: url.href, executable: false };
      } catch {
        return { ok: false };
      }
    }
    if (/^obsidian:\/\//i.test(text)) {
      if (/[\u0000-\u001f\u007f\s]/.test(text)) return { ok: false };
      const after = text.slice("obsidian://".length);
      const authority = after.split(/[/?#]/, 1)[0];
      if (!/^[a-z0-9-]+$/.test(authority)) return { ok: false };
      try {
        const url = new URL(text);
        if (url.protocol !== "obsidian:" || url.username || url.password || url.port || url.host !== authority) {
          return { ok: false };
        }
        return { ok: true, kind: "app", value: text, executable: false };
      } catch {
        return { ok: false };
      }
    }
    let path = text;
    if (/^(?:[a-zA-Z]:[\\/]|\\\\)/.test(text)) {
      path = text;
    } else if (/^file:/i.test(text)) {
      try {
        const url = new URL(text);
        if (url.protocol !== "file:" || (url.hostname && url.hostname !== "localhost")) return { ok: false };
        path = decodeURIComponent(url.pathname || "");
        if (/^\/[a-zA-Z]:/.test(path)) path = path.slice(1);
      } catch {
        return { ok: false };
      }
    } else if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(text)) return { ok: false };
    const absolute = /^(?:[a-zA-Z]:[\\/]|\\\\|\/)/.test(path);
    if (!absolute || path.includes("..")) return { ok: false };
    return { ok: true, kind: "file", value: path, executable: EXEC.test(path) };
  }
  function isLightTheme(renderer) {
    if (typeof renderer?.plainSelectionOnLight === "function") return !!renderer.plainSelectionOnLight();
    const body = root.document?.body;
    const skin = body?.dataset?.nmSkin;
    if (skin === "prisma" || skin === "minimal") return true;
    if (body?.classList?.contains("nm615-light") || body?.classList?.contains("nm-android-light")) return true;
    return !!root.NeuroMapGraphics?.light?.();
  }
  function badgePalette(light, hovered) {
    if (light) {
      return hovered
        ? {
            fill: "rgba(248,250,252,0.98)",
            svgFill: "#f8fafc",
            svgFillOpacity: "0.98",
            stroke: "rgba(99,102,241,0.58)",
            svgStroke: "#6366f1",
            svgStrokeOpacity: "0.58",
            ink: "#1e293b",
            borderWidth: 1.05,
          }
        : {
            fill: "rgba(255,255,255,0.92)",
            svgFill: "#ffffff",
            svgFillOpacity: "0.92",
            stroke: "rgba(15,23,42,0.18)",
            svgStroke: "#0f172a",
            svgStrokeOpacity: "0.18",
            ink: "#334155",
            borderWidth: 0.95,
          };
    }
    return hovered
      ? {
          fill: "rgba(51,65,85,0.96)",
          svgFill: "#334155",
          svgFillOpacity: "0.96",
          stroke: "rgba(165,180,252,0.72)",
          svgStroke: "#a5b4fc",
          svgStrokeOpacity: "0.72",
          ink: "#ffffff",
          borderWidth: 1.05,
        }
      : {
          fill: "rgba(30,41,59,0.88)",
          svgFill: "#1e293b",
          svgFillOpacity: "0.88",
          stroke: "rgba(226,232,240,0.22)",
          svgStroke: "#e2e8f0",
          svgStrokeOpacity: "0.22",
          ink: "#e2e8f0",
          borderWidth: 0.95,
        };
  }
  function roundedRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }
  function paint(renderer, node, metrics) {
    const ctx = renderer?.ctx;
    const boxes = marks(node, metrics);
    if (!ctx || !boxes.length) return;
    const light = isLightTheme(renderer);
    const exporting = !!(renderer?._nmNavExport || renderer?._nmMotionExport);
    const hoverKey = exporting ? "" : String(renderer?._nmMarkHoverKey || "");
    const nodeId = node?.logicalId || node?.id || "";
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.shadowColor = "transparent";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const box of boxes) {
      const hovered = !!hoverKey && hoverKey === `${nodeId}:${box.kind}`;
      const pal = badgePalette(light, hovered);
      roundedRectPath(ctx, box.x, box.y, box.s, box.s, 4);
      ctx.fillStyle = pal.fill;
      ctx.fill();
      ctx.lineWidth = pal.borderWidth;
      ctx.strokeStyle = pal.stroke;
      ctx.stroke();
      ctx.strokeStyle = pal.ink;
      if (box.kind === "note") {
        ctx.beginPath();
        ctx.lineWidth = 1.1;
        ctx.moveTo(box.x + 3.6, box.y + 2.7);
        ctx.lineTo(box.x + 8.1, box.y + 2.7);
        ctx.lineTo(box.x + 10.4, box.y + 5.0);
        ctx.lineTo(box.x + 10.4, box.y + 11.3);
        ctx.lineTo(box.x + 3.6, box.y + 11.3);
        ctx.closePath();
        ctx.moveTo(box.x + 8.1, box.y + 2.7);
        ctx.lineTo(box.x + 8.1, box.y + 5.0);
        ctx.lineTo(box.x + 10.4, box.y + 5.0);
        ctx.stroke();
        ctx.beginPath();
        ctx.lineWidth = 1.05;
        ctx.moveTo(box.x + 5.3, box.y + 7.3);
        ctx.lineTo(box.x + 8.7, box.y + 7.3);
        ctx.moveTo(box.x + 5.3, box.y + 9.2);
        ctx.lineTo(box.x + 7.9, box.y + 9.2);
        ctx.stroke();
      } else {
        ctx.save();
        ctx.translate(box.x + box.s / 2, box.y + box.s / 2);
        ctx.rotate(-Math.PI / 4);
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        ctx.moveTo(-1.25, -1.8);
        ctx.lineTo(-2.5, -1.8);
        ctx.arc(-2.5, 0, 1.8, -Math.PI / 2, Math.PI / 2, true);
        ctx.lineTo(-1.25, 1.8);
        ctx.moveTo(1.25, -1.8);
        ctx.lineTo(2.5, -1.8);
        ctx.arc(2.5, 0, 1.8, -Math.PI / 2, Math.PI / 2, false);
        ctx.lineTo(1.25, 1.8);
        ctx.moveTo(-1.45, 0);
        ctx.lineTo(1.45, 0);
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  }
  function svgMarks(node, metrics) {
    const pal = badgePalette(isLightTheme(null), false);
    return marks(node, metrics).map((box) => {
      const body = box.kind === "note"
        ? `<path d="M${(box.x + 3.6).toFixed(2)} ${(box.y + 2.7).toFixed(2)} H${(box.x + 8.1).toFixed(2)} L${(box.x + 10.4).toFixed(2)} ${(box.y + 5.0).toFixed(2)} V${(box.y + 11.3).toFixed(2)} H${(box.x + 3.6).toFixed(2)} Z M${(box.x + 8.1).toFixed(2)} ${(box.y + 2.7).toFixed(2)} V${(box.y + 5.0).toFixed(2)} H${(box.x + 10.4).toFixed(2)}" fill="none" stroke="${pal.ink}" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"/><path d="M${(box.x + 5.3).toFixed(2)} ${(box.y + 7.3).toFixed(2)} H${(box.x + 8.7).toFixed(2)} M${(box.x + 5.3).toFixed(2)} ${(box.y + 9.2).toFixed(2)} H${(box.x + 7.9).toFixed(2)}" fill="none" stroke="${pal.ink}" stroke-width="1.05" stroke-linecap="round" stroke-linejoin="round"/>`
        : `<g transform="translate(${(box.x + box.s / 2).toFixed(2)} ${(box.y + box.s / 2).toFixed(2)}) rotate(-45)"><path d="M-1.25 -1.8 H-2.5 A1.8 1.8 0 0 0 -2.5 1.8 H-1.25 M1.25 -1.8 H2.5 A1.8 1.8 0 0 1 2.5 1.8 H1.25 M-1.45 0 H1.45" fill="none" stroke="${pal.ink}" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round"/></g>`;
      return `<g><rect x="${box.x.toFixed(2)}" y="${box.y.toFixed(2)}" width="${box.s}" height="${box.s}" rx="4" fill="${pal.svgFill}" fill-opacity="${pal.svgFillOpacity}" stroke="${pal.svgStroke}" stroke-opacity="${pal.svgStrokeOpacity}" stroke-width="${pal.borderWidth}"/>${body}</g>`;
    }).join("");
  }
  function hit(app, clientX, clientY) {
    const point = app.renderer?.screenToWorld?.(clientX, clientY);
    const map = app.layout?.nodeLayoutMap;
    if (!point || !map) return null;
    const zoom = Math.max(0.05, app.renderer.camera?.zoom || 1);
    const slop = 2 / zoom;
    const entries = [...map];
    for (let i = entries.length - 1; i >= 0; i--) {
      const [id, metrics] = entries[i];
      if (!metrics) continue;
      const logicalId = metrics.logicalId || app.layout?.viewNodes?.get?.(id)?.logicalId || id;
      const node = app.state.findNode?.(logicalId) || app.state.findNode?.(id);
      if (!node) continue;
      for (const box of marks(node, metrics)) {
        if (point.x >= box.x - slop && point.x <= box.x + box.s + slop && point.y >= box.y - slop && point.y <= box.y + box.s + slop)
          return { type: box.kind, item: node };
      }
    }
    return null;
  }
  function tip(node, kind) {
    const title = String(node?.text || "").trim();
    if (kind === "note") {
      const preview = String(node.notes || "").trim().replace(/\s+/g, " ").slice(0, 140);
      return (title ? title + " — " : "") + preview;
    }
    return String(node?.linkUrl || "");
  }
  function ensureDialog() {
    let dialog = document.getElementById("nm-node-link-dialog");
    if (dialog) return dialog;
    dialog = document.createElement("dialog");
    dialog.id = "nm-node-link-dialog";
    dialog.className = "nm6-skiptranslate";
    const form = document.createElement("form");
    form.method = "dialog";
    const title = document.createElement("h2");
    title.id = "nm-node-link-title";
    const field = document.createElement("input");
    field.id = "nm-node-link-input";
    field.type = "text";
    field.autocomplete = "off";
    field.spellcheck = false;
    const pick = document.createElement("button");
    pick.type = "button";
    pick.id = "nm-node-link-pick";
    const note = document.createElement("p");
    note.id = "nm-node-link-note";
    const row = document.createElement("div");
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.value = "cancel";
    const save = document.createElement("button");
    save.type = "submit";
    save.value = "save";
    row.append(cancel, save);
    form.append(title, field, pick, note, row);
    dialog.append(form);
    const style = document.createElement("style");
    style.textContent = "#nm-node-link-dialog{border:1px solid var(--nm-skin-stroke,#334155);border-radius:14px;padding:18px;max-width:460px;width:min(460px,calc(100vw - 32px));background:var(--nm-skin-surface,#10182b);color:var(--nm-skin-ink,#e8eefc);box-shadow:var(--nm-skin-shadow,0 24px 60px rgba(0,0,0,.45))}#nm-node-link-dialog::backdrop{background:rgba(5,10,20,.58)}#nm-node-link-dialog h2{margin:0 0 10px;font-size:16px;font-weight:700}#nm-node-link-input{width:100%;box-sizing:border-box;margin:0 0 8px;padding:9px 11px;border-radius:9px;border:1px solid var(--nm-skin-stroke,#475569);background:var(--nm-skin-top,#1e293b);color:var(--nm-skin-ink,#f8fafc);font:13px system-ui}#nm-node-link-dialog p{font-size:12px;line-height:1.45;color:var(--nm-skin-muted,#94a3b8);margin:8px 0 0}#nm-node-link-dialog div{display:flex;justify-content:flex-end;gap:8px;margin-top:14px}#nm-node-link-dialog button{padding:7px 12px;border-radius:9px;border:1px solid var(--nm-skin-stroke,#475569);background:var(--nm-skin-top,#1e293b);color:var(--nm-skin-ink,#e2e8f0);font:600 12.5px system-ui;cursor:pointer}#nm-node-link-dialog button[type=submit]{background:#6366f1;border-color:#6366f1;color:#fff}#nm-node-link-panel{margin:12px 0 8px;padding:12px;border:1px solid var(--nm-skin-stroke,rgba(129,140,248,.22));background:var(--nm-skin-top,rgba(12,20,39,.5));border-radius:13px;display:flex;flex-direction:column;gap:8px}#nm-node-link-panel[hidden]{display:none}#nm-node-link-panel h3{margin:0;font-size:12px;font-weight:700;color:var(--nm-skin-ink,#dce5fa)}#nm-node-link-current{font-size:11.5px;color:var(--nm-skin-muted,#94a3b8);overflow-wrap:anywhere;line-height:1.35}#nm-node-link-panel .nm-node-link-actions{display:flex;flex-wrap:wrap;gap:6px}#nm-node-link-panel button{padding:7px 10px;border-radius:9px;border:1px solid var(--nm-skin-stroke,rgba(126,147,203,.27));background:var(--nm-skin-surface,#19253d);color:var(--nm-skin-ink,#dae3fa);font:600 11.5px system-ui;cursor:pointer}#nm-node-link-panel button:disabled{opacity:.48;cursor:default}";
    document.head.append(style);
    document.body.append(dialog);
    return dialog;
  }
  function apply(app, node, raw) {
    const next = String(raw || "").trim() ? classify(raw) : { ok: true, value: "" };
    if (!next.ok) {
      app.showToast?.(tr("Indirizzo non consentito. Usa https://, http://, obsidian:// o un file del computer.", "That address is not allowed. Use https://, http://, obsidian://, or a file on this computer."), tr("Collegamento", "Link"));
      return false;
    }
    const value = next.value || "";
    if (String(node.linkUrl || "") === value) return true;
    app.state.pushHistory?.();
    if (value) node.linkUrl = value;
    else delete node.linkUrl;
    app.markChanged?.();
    app.requestRender?.();
    refreshInspector(app);
    return true;
  }
  async function edit(app, node) {
    const logical = app.state.findNode?.(node?.logicalId || node?.id) || node;
    if (!logical) return;
    const dialog = ensureDialog();
    dialog.querySelector("#nm-node-link-title").textContent = tr("Collega link o file", "Link a page or file");
    dialog.querySelector("#nm-node-link-note").textContent = tr(
      "Accetta link web (https://…), note Obsidian (obsidian://…) o file locali. Sul ramo compare solo l’icona; programmi e script chiedono conferma.",
      "Accepts web links (https://…), Obsidian URIs (obsidian://…), or local files. The branch shows only the icon; programs and scripts ask for confirmation.",
    );
    const field = dialog.querySelector("#nm-node-link-input");
    const pick = dialog.querySelector("#nm-node-link-pick");
    const cancel = dialog.querySelector("button[value=cancel]");
    const save = dialog.querySelector("button[value=save]");
    field.value = logical.linkUrl || "";
    field.placeholder = "https://… | obsidian://open?…";
    pick.textContent = tr("Scegli un file sul computer…", "Choose a file on this computer…");
    cancel.textContent = tr("Annulla", "Cancel");
    save.textContent = tr("Salva collegamento", "Save link");
    pick.onclick = async () => {
      if (!root.neuromapDesktop?.pickLinkFile) {
        app.showToast?.(tr("La scelta del file è disponibile nell’app Desktop.", "Choosing a file is available in the desktop app."), tr("Collegamento", "Link"));
        return;
      }
      try {
        const result = await root.neuromapDesktop.pickLinkFile();
        if (result && !result.cancelled && result.path) field.value = result.path;
      } catch (error) {
        app.showToast?.(error.message || tr("File non scelto", "File not chosen"), tr("Collegamento", "Link"));
      }
    };
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.hidden = false;
    field.focus();
    const form = dialog.querySelector("form");
    form.onsubmit = (event) => {
      event.preventDefault();
      if (apply(app, logical, field.value)) dialog.close();
    };
    cancel.onclick = () => dialog.close();
  }
  async function open(app, node) {
    const logical = app.state.findNode?.(node?.logicalId || node?.id) || node;
    const info = classify(logical?.linkUrl);
    if (!info.ok) return;
    if (!root.neuromapDesktop?.openLinkedTarget) {
      if (info.kind === "web") window.open(info.value, "_blank", "noopener,noreferrer");
      else app.showToast?.(tr("I link ad app esterne e i file del computer si aprono dall’app Desktop.", "External app links and local files open from the desktop app."), tr("Collegamento", "Link"));
      return;
    }
    let confirm = false;
    if (info.executable) {
      const answer = await app.nmAsk?.({
        title: tr("Aprire questo file?", "Open this file?"),
        message: tr("Questo file può essere un programma o uno script. Si apre solo se lo confermi adesso.", "This file may be a program or a script. It opens only if you confirm now."),
        choices: [
          { value: "cancel", text: tr("Annulla", "Cancel") },
          { value: "open", text: tr("Apri", "Open"), primary: true },
        ],
      });
      if (answer !== "open") return;
      confirm = true;
    }
    try {
      const result = await root.neuromapDesktop.openLinkedTarget({ target: info.value, confirm });
      if (result?.needsConfirm) app.showToast?.(tr("Conferma necessaria prima di aprire il file.", "Confirmation is required before opening the file."), tr("Collegamento", "Link"));
    } catch (error) {
      app.showToast?.(error.message || tr("Impossibile aprire il collegamento", "The link could not be opened"), tr("Collegamento", "Link"));
    }
  }
  function refreshInspector(app) {
    const host = document.getElementById("nm-node-link-panel");
    if (!host) return;
    const node = app.state.findNode?.(app.state.selectedNodeId);
    host.hidden = !node;
    const info = classify(node?.linkUrl);
    const shown = host.querySelector("output");
    if (shown) shown.textContent = info.ok ? String(node.linkUrl) : tr("Nessun collegamento", "No link");
    const openBtn = host.querySelector("#nm-node-link-open");
    if (openBtn) openBtn.disabled = !info.ok;
    const clearBtn = host.querySelector("#nm-node-link-clear");
    if (clearBtn) clearBtn.disabled = !info.ok;
  }
  function ensureContextLinkButton(app) {
    const group = document.getElementById("ctx-group-node");
    if (!group) return;
    let button = document.getElementById("ctx-node-link");
    if (!button) {
      button = document.createElement("button");
      button.type = "button";
      button.id = "ctx-node-link";
      button.className = "ctx-item";
      if (typeof document.createElementNS === "function") {
        const NS = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(NS, "svg");
        svg.setAttribute("viewBox", "0 0 24 24");
        svg.setAttribute("fill", "none");
        svg.setAttribute("stroke", "currentColor");
        svg.setAttribute("stroke-width", "1.9");
        svg.setAttribute("stroke-linecap", "round");
        svg.setAttribute("stroke-linejoin", "round");
        svg.setAttribute("aria-hidden", "true");
        svg.classList.add("nm-ctx-svg");
        for (const d of [
          "M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71",
          "M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71",
        ]) {
          const path = document.createElementNS(NS, "path");
          path.setAttribute("d", d);
          svg.append(path);
        }
        button.append(svg);
      }
      const label = document.createElement("span");
      const badge = document.createElement("span");
      badge.className = "counter-pill";
      badge.textContent = "LINK";
      button.append(label, badge);
      button.addEventListener("click", () => {
        app.hideMenus?.();
        app.editNodeLink?.();
      });
    }
    const labelSpan = button.querySelector("span:not(.counter-pill)");
    if (labelSpan) labelSpan.textContent = tr("Collega link o file…", "Link or file…");
    button.hidden = false;
    const notes = document.getElementById("nm67-notes-context");
    if (notes?.parentElement && group.contains(notes)) {
      if (notes.nextElementSibling !== button) notes.after(button);
    } else {
      const contentSection = [...group.querySelectorAll(".nm70-menu-group")].find((sec) =>
        /Contenut|Content|Media/i.test(sec.querySelector(":scope > summary, summary")?.textContent || ""),
      );
      const host = contentSection?.querySelector(".nm70-menu-items") || contentSection || group;
      if (button.parentElement !== host) host.append(button);
    }
  }
  function install(App) {
    if (!App || App.prototype._nmNodeLinks) return;
    App.prototype._nmNodeLinks = true;
    App.prototype.openNodeLink = function (node) { return open(this, node); };
    App.prototype.editNodeLink = function (node) {
      return edit(this, node || this.state.findNode(this.state.selectedNodeId));
    };
    const find = App.prototype.findHit;
    if (find) {
      App.prototype.findHit = function (x, y) {
        const mark = hit(this, x, y);
        if (mark) return mark;
        return find.apply(this, arguments);
      };
    }
    const bind = App.prototype.bindUI;
    if (bind) {
      App.prototype.bindUI = function (...args) {
        const result = bind.apply(this, args);
        this.canvas?.addEventListener("pointerdown", (event) => {
          if (event.button !== 0 || event.altKey || event.shiftKey || event.ctrlKey || event.metaKey || this._nmDraw?.active) return;
          const mark = hit(this, event.clientX, event.clientY);
          if (!mark) return;
          event.preventDefault();
          event.stopPropagation();
          event.stopImmediatePropagation();
          this.closeEditor?.(true);
          this.hideMenus?.();
          const id = mark.item.logicalId || mark.item.id;
          if (this.state?.selectedNodeId !== id) this.selectNode?.(id);
          if (mark.type === "note") this.nm67OpenNotes?.();
          else this.openNodeLink?.(mark.item);
        }, true);
        for (const type of ["click", "dblclick"]) {
          this.canvas?.addEventListener(type, (event) => {
            if (this._nmDraw?.active) return;
            if (!hit(this, event.clientX, event.clientY)) return;
            event.preventDefault();
            event.stopPropagation();
            event.stopImmediatePropagation();
          }, true);
        }
        this.canvas?.addEventListener("pointermove", (event) => {
          const mark = hit(this, event.clientX, event.clientY);
          const next = mark ? tip(mark.item, mark.type) : "";
          if (this.canvas.title !== next) this.canvas.title = next;
          if (mark) {
            this._nmMarkCursorActive = true;
            if (this.canvas.style.cursor !== "pointer") this.canvas.style.cursor = "pointer";
          } else if (this._nmMarkCursorActive) {
            this._nmMarkCursorActive = false;
            this.canvas.style.cursor = "";
          }
          const hoverKey = mark ? `${mark.item.logicalId || mark.item.id}:${mark.type}` : "";
          if (this.renderer && this.renderer._nmMarkHoverKey !== hoverKey) {
            this.renderer._nmMarkHoverKey = hoverKey;
            this.requestRender?.();
          }
        }, true);
        this.canvas?.addEventListener("pointerleave", () => {
          if (this.canvas?.title) this.canvas.title = "";
          if (this._nmMarkCursorActive) {
            this._nmMarkCursorActive = false;
            if (this.canvas) this.canvas.style.cursor = "";
          }
          if (this.renderer?._nmMarkHoverKey) {
            this.renderer._nmMarkHoverKey = "";
            this.requestRender?.();
          }
        });
        ensureContextLinkButton(this);
        return result;
      };
    }
    const select = App.prototype.selectNode;
    if (select) {
      App.prototype.selectNode = function (...args) {
        const result = select.apply(this, args);
        refreshInspector(this);
        return result;
      };
    }
    const show = App.prototype.showContextMenu;
    if (show) {
      App.prototype.showContextMenu = function (...args) {
        const result = show.apply(this, args);
        ensureContextLinkButton(this);
        return result;
      };
    }
  }
  root.GlaukaNodeLinks = { install, classify, reserve, marks, paint, svgMarks, hit };
})(typeof globalThis === "object" ? globalThis : this);
