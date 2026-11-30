    function drawTabs() {
      tabs.replaceChildren();
      for (const tab of all()) {
        const lab = el("label", "nm-export-tab"),
          cb = el("input"),
          name = el(
            "span",
            null,
            tab.title || tab.state?.root?.text || "Mappa",
          );
        cb.type = "checkbox";
        cb.checked = selectedIds.has(tab.id);
        cb.addEventListener("change", () => {
          if (cb.checked) selectedIds.add(tab.id);
          else selectedIds.delete(tab.id);
          update();
        });
        lab.append(cb, name);
        tabs.append(lab);
      }
    }
    function paintRange(input) {
      const min = Number(input.min) || 0;
      const max = Number(input.max) || 0;
      const value = Number(input.value) || 0;
      const span = Math.max(1, max - min);
      input.style.setProperty(
        "--nm-export-fill",
        Math.round(((value - min) / span) * 100) + "%",
      );
    }
    function update() {
      try {
        if (app.editorNodeId) app.closeEditor?.(true);
        app.saveActiveTabSnapshot?.();
      } catch {
        /* The count still uses the last saved map. */
      }
      if (densitySelect.value) densityPreset = densitySelect.value;
      for (const [id, b] of scopes)
        b.setAttribute("aria-pressed", String(scope === id));
      tabs.hidden = scope !== "selected";
      const fmt = format.value,
        isDocModular = Core.MODULAR_FORMATS?.includes(fmt),
        targets = (() => {
          try {
            return chosen();
          } catch {
            return [];
          }
        })(),
        n =
          scope === "current"
            ? 1
            : scope === "all"
              ? all().length
              : selectedIds.size,
        zipOnly = ["mm", "svg", "png"].includes(fmt) && n > 1;

      optModular.disabled = !isDocModular;
      optModular.title = isDocModular
        ? ""
        : t(
            "La suddivisione in blocchi di parole si applica ai formati documentali (.md, .txt, .html, .docx, .pdf).",
            "Word-based splitting applies to document formats (.md, .txt, .html, .docx, .pdf).",
          );
      optTabs.disabled = n <= 1;
      optSingle.disabled = zipOnly;

      if (isDocModular) {
        splitMode = "pack";
        separate = false;
      } else if (splitMode === "modular" || splitMode === "pack") {
        splitMode = zipOnly ? "tabs" : userSeparate && n > 1 ? "tabs" : "single";
      }
      if (!isDocModular && zipOnly) {
        splitMode = "tabs";
        separate = true;
      } else if (!isDocModular && splitMode === "tabs" && n <= 1) {
        splitMode = "single";
        separate = false;
      } else if (!isDocModular && splitMode === "modular") {
        separate = false;
      } else if (!isDocModular && n <= 1) {
        separate = false;
      } else if (!isDocModular) {
        separate = splitMode === "tabs" || userSeparate;
        if (separate) splitMode = "tabs";
      }

      if (!isDocModular && splitSelect.value !== splitMode) splitSelect.value = splitMode;
      modeRow.hidden = isDocModular;
      densityRow.hidden = true;
      densitySelect.disabled = true;
      packCard.hidden = !isDocModular;
      numberingCheck.disabled = !isDocModular;
      numberingWrap.title = isDocModular
        ? ""
        : t(
            "La numerazione gerarchica dei titoli è disponibile per i formati documentali.",
            "Hierarchical heading numbering is available for document formats.",
          );
      numberingCheck.checked = isDocModular && numberingEnabled;

      let est = {
        files: zipOnly || (separate && n > 1) ? n : targets.length ? 1 : 0,
        totalWords: 0,
        avgWords: 0,
      };
      let plan = null;
      if (isDocModular) {
        try {
          plan = Core.TreeChunker.plan(targets, {
            mode: packMode,
            fileCount: packFileCount,
            hierarchicalNumbering: numberingEnabled,
            extension: fmt === "pdf" ? "pdf" : fmt,
          });
          est = {
            files: plan.files,
            totalWords: plan.totalWords,
            avgWords: plan.avgWords,
          };
          const ceiling = Math.max(1, plan.concepts || 1);
          packFileCount =
            packMode === "manual"
              ? Math.max(1, Math.min(ceiling, packFileCount || 1))
              : plan.files || 1;
        } catch (error) {
          est = { files: 0, totalWords: 0, avgWords: 0, error };
        }
      }

      const showMultiDelivery =
        n > 0 && ((isDocModular && est.files > 1) || (!isDocModular && splitMode === "tabs" && n > 1));
      deliveryRow.hidden = !showMultiDelivery;
      if (deliverySelect.value !== deliveryMode) deliverySelect.value = deliveryMode;

      filesGroup.hidden = n <= 1 || isDocModular;
      one.disabled = zipOnly;
      one.setAttribute("aria-pressed", String(!separate));
      zip.setAttribute("aria-pressed", String(separate));

      if (!targets.length) {
        chunkEstimate.textContent = "";
      } else if (est.error) {
        chunkEstimate.textContent = String(est.error.message || est.error);
      } else if (isDocModular && plan) {
        const num = (value) =>
          new Intl.NumberFormat(
            document.documentElement.lang === "en" ? "en" : "it",
          ).format(value || 0);
        const files = plan.files;
        const concepts = plan.concepts || 0;
        const sheets = plan.sheets || 0;
        const sheetWord =
          sheets === 1 ? t("scheda", "map") : t("schede", "maps");
        const conceptWord =
          concepts === 1 ? t("concetto", "concept") : t("concetti", "concepts");
        const outcome =
          files <= 1
            ? t("Escono in un unico file.", "They come out as one file.")
            : files === concepts
              ? t(
                  "Un file per ogni concetto.",
                  "One file for each concept.",
                )
              : t(
                  "Escono " +
                    num(files) +
                    " file, circa " +
                    num(plan.avgNodes) +
                    " concetti ciascuno.",
                  "That makes " +
                    num(files) +
                    " files, about " +
                    num(plan.avgNodes) +
                    " concepts each.",
                );
        chunkEstimate.textContent =
          num(sheets) +
          " " +
          sheetWord +
          ", " +
          num(concepts) +
          " " +
          conceptWord +
          ". " +
          outcome;
        fileFigure.textContent = String(files || 0);
        fileUnit.textContent = files === 1 ? t("file", "file") : t("file", "files");
        manualChip.hidden = packMode !== "manual";
        const sliderMax = Math.max(1, concepts || 1);
        const stops = sliderMax > 40 ? fileStops(sliderMax) : null;
        fileSlider.dataset.stops = stops ? stops.join(",") : "";
        if (stops) {
          fileSlider.min = "0";
          fileSlider.max = String(stops.length - 1);
          fileSlider.step = "1";
          fileSlider.value = String(nearestStopIndex(stops, packFileCount));
        } else {
          fileSlider.min = "1";
          fileSlider.max = String(sliderMax);
          fileSlider.step = "1";
          fileSlider.value = String(Math.min(sliderMax, Math.max(1, packFileCount)));
        }
        fileSlider.disabled = sliderMax <= 1;
        fileMinLabel.textContent = "1";
        fileMaxLabel.textContent = String(sliderMax);
        paintRange(fileSlider);
        fileExact.min = "1";
        fileExact.max = String(sliderMax);
        fileExact.disabled = sliderMax <= 1;
        if (document.activeElement !== fileExact || Number(fileExact.value) !== packFileCount)
          fileExact.value = String(packFileCount);
        for (const [id, button] of packButtons) {
          const on =
            (id === "sheet" && packMode === "each") || packMode === id;
          button.setAttribute("aria-pressed", String(on));
          button.disabled =
            (id === "sheet" && sheets < 2) ||
            (id === "concept" && concepts < 2) ||
            (id === "listen" && concepts < 2);
        }
      } else if (est.files > 1) {
        chunkEstimate.textContent =
          t("Output stimato: ", "Estimated output: ") +
          est.files +
          t(" file", " files") +
          (est.avgWords ? " (~" + est.avgWords + t(" parole medie/file)", " avg words/file)") : "");
      } else {
        chunkEstimate.textContent = isDocModular
          ? t(
              "Mappa compatta: verrà esportato 1 solo file",
              "Compact map: 1 single file will be exported",
            ) + (est.totalWords ? " (~" + est.totalWords + t(" parole)", " words)") : "")
          : "";
      }

      hint.textContent =
        translated(descriptions[fmt]) +
        " · " +
        t("Schede: ", "Maps: ") +
        n +
        "/" +
        all().length +
        (isDocModular && targets.length
          ? t(" · File: ", " · Files: ") + est.files
          : "") +
        (zipOnly
          ? t(" · Esportate come archivio ZIP", " · Exported as ZIP archive")
          : "");
      renderPreview();
      run.disabled = busy || n === 0;
      status.setAttribute("role", lastError ? "alert" : "status");
      status.textContent =
        lastError ||
        (n === 0
          ? t("Seleziona almeno una scheda.", "Choose at least one map.")
          : "");
    }
    splitSelect.addEventListener("change", () => {
      splitMode = splitSelect.value;
      if (splitMode === "modular") {
        userSeparate = false;
        if (!numberingTouched) numberingEnabled = true;
      } else if (splitMode === "tabs") {
        userSeparate = true;
      } else {
        userSeparate = false;
        if (!numberingTouched) numberingEnabled = false;
      }
      update();
    });
    densitySelect.addEventListener("change", () => {
      densityPreset = densitySelect.value;
      update();
    });
    for (const [id, button] of packButtons) {
      button.addEventListener("click", () => {
        packMode = id;
        update();
      });
    }
    function fileStops(max) {
      const stops = [];
      for (let step = 0; step <= 10; step++) {
        const value =
          step === 0
            ? 1
            : step === 10
              ? max
              : Math.max(1, Math.round((max * step) / 10));
        if (!stops.length || stops[stops.length - 1] !== value) stops.push(value);
      }
      return stops;
    }
    function nearestStopIndex(stops, value) {
      let best = 0;
      let distance = Infinity;
      stops.forEach((stop, index) => {
        const gap = Math.abs(stop - value);
        if (gap < distance) {
          distance = gap;
          best = index;
        }
      });
      return best;
    }
    fileSlider.addEventListener("input", () => {
      packMode = "manual";
      const stops = fileSlider.dataset.stops
        ? fileSlider.dataset.stops.split(",").map(Number)
        : null;
      packFileCount = stops
        ? stops[Number(fileSlider.value)] || 1
        : Number(fileSlider.value) || 1;
      update();
    });
    fileExact.addEventListener("input", () => {
      if (fileExact.value === "") return;
      const typed = Math.round(Number(fileExact.value));
      if (!Number.isFinite(typed)) return;
      packMode = "manual";
      packFileCount = Math.max(1, typed);
      update();
    });
    numberingCheck.addEventListener("change", () => {
      numberingTouched = true;
      numberingEnabled = numberingCheck.checked;
      update();
    });
    deliverySelect.addEventListener("change", () => {
      deliveryMode = deliverySelect.value;
      update();
    });
    one.addEventListener("click", () => {
      userSeparate = false;
      separate = false;
      splitMode = "single";
      update();
    });
    zip.addEventListener("click", () => {
      userSeparate = true;
      separate = true;
      splitMode = "tabs";
      deliveryMode = "zip";
      update();
    });
    format.addEventListener("change", update);
    const focusables = () =>
      [
        ...panel.querySelectorAll(
          "button:not([disabled]),input:not([disabled]),select:not([disabled])",
        ),
      ].filter((x) => x.getClientRects().length);
    function keys(ev) {
      if (ev.key === "Escape") {
        ev.preventDefault();
        hide();
      }
      if (ev.key === "Tab") {
        const a = focusables(),
          first = a[0],
          last = a.at(-1);
        if (!first || !last) return;
        // Focus can leave the dialog when an active control becomes disabled
        // during export. Bring keyboard navigation back inside the modal.
        if (!a.includes(document.activeElement)) {
          ev.preventDefault();
          (ev.shiftKey ? last : first).focus();
          return;
        }
        if (ev.shiftKey && document.activeElement === first) {
          ev.preventDefault();
          last.focus();
        }
        if (!ev.shiftKey && document.activeElement === last) {
          ev.preventDefault();
          first.focus();
        }
      }
    }
    function hide() {
      if (busy) return;
      shade.hidden = true;
      previewVersion++;
      document.removeEventListener("keydown", keys, true);
      const back = oldFocus?.getClientRects?.().length
        ? oldFocus
        : document.getElementById("btn-menu-file");
      back?.focus?.();
    }
    function localize() {
      lastError = translated(lastError);
      const walk = document.createTreeWalker(panel, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walk.nextNode())) {
        if (node.parentElement.closest(".nm-export-tabs,.nm-export-status"))
          continue;
        const value = translated(node.nodeValue);
        if (value !== node.nodeValue) node.nodeValue = value;
      }
      close.setAttribute("aria-label", t("Chiudi", "Close"));
      segments.setAttribute("aria-label", t("Quali schede?", "Which maps?"));
      tabs.setAttribute("aria-label", t("Scegli le schede", "Choose maps"));
      button.textContent = t("Esporta…", "Export…");
      update();
    }
    function open() {
      lastError = "";
      localize();
      oldFocus = document.activeElement;
      selectedIds = new Set([app.activeTabId]);
      scope = "current";
      packMode = "one";
      packFileCount = 1;
      separate = false;
      format.value = "md";
      drawTabs();
      update();
      status.style.color = "";
      shade.hidden = false;
      document.addEventListener("keydown", keys, true);
      scopes.get("current").focus();
    }
    close.addEventListener("click", hide);
    cancel.addEventListener("click", hide);
    shade.addEventListener("pointerdown", (ev) => {
      if (ev.target === shade) hide();
    });
