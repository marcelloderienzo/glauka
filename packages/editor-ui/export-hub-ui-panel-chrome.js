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
            maxNodes,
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
          if (packMode !== "manual" || plan.raised) packFileCount = plan.files || 1;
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
        const head = plan.raised
          ? t(
              "Con questo tetto servono almeno " + files + " file. ",
              "This limit needs at least " +
                files +
                (files === 1 ? " file. " : " files. "),
            )
          : "";
        const order =
          files <= 1
            ? t(
                "Tutto il testo scelto sta insieme, in ordine. ",
                "Everything you chose stays together, in order. ",
              )
            : t("Le schede restano in ordine. ", "The maps stay in order. ");
        const size =
          files <= 1
            ? t(
                "Circa " + num(plan.totalNodes) + " concetti e " + num(plan.totalWords) + " parole.",
                "About " + num(plan.totalNodes) + " concepts and " + num(plan.totalWords) + " words.",
              )
            : t(
                "Ogni file ha circa " + num(plan.avgNodes) + " concetti e " + num(plan.avgWords) + " parole.",
                "Each file has about " + num(plan.avgNodes) + " concepts and " + num(plan.avgWords) + " words.",
              );
        const split = plan.splitTabs
          ? plan.splitTabs === 1
            ? t(
                " Una scheda è stata divisa perché supera il tetto.",
                " One map was split because it passes the limit.",
              )
            : t(
                " " + plan.splitTabs + " schede sono state divise perché superano il tetto.",
                " " + plan.splitTabs + " maps were split because they pass the limit.",
              )
          : "";
        chunkEstimate.textContent = head + order + size + split;
        fileFigure.textContent = String(files || 0);
        fileUnit.textContent = files === 1 ? t("file", "file") : t("file", "files");
        manualChip.hidden = packMode !== "manual";
        const sliderMin = Math.max(1, plan.minFiles || 1);
        const sliderMax = Math.max(sliderMin, plan.maxFiles || sliderMin);
        fileSlider.min = String(sliderMin);
        fileSlider.max = String(sliderMax);
        fileSlider.value = String(Math.min(sliderMax, Math.max(sliderMin, files || sliderMin)));
        fileSlider.disabled = sliderMin === sliderMax;
        fileMinLabel.textContent = fileSlider.min;
        fileMaxLabel.textContent = fileSlider.max;
        paintRange(fileSlider);
        for (const [id, button] of packButtons)
          button.setAttribute("aria-pressed", String(packMode === id));
        capValue.textContent =
          maxNodes + t(" concetti", " concepts");
        nodeSlider.value = String(maxNodes);
        paintRange(nodeSlider);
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
    fileSlider.addEventListener("input", () => {
      packMode = "manual";
      packFileCount = Number(fileSlider.value) || 1;
      update();
    });
    nodeSlider.addEventListener("input", () => {
      maxNodes = Number(nodeSlider.value) || 80;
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
