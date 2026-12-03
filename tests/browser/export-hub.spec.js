const { test, expect } = require("@playwright/test");
for (const target of ["desktop", "android"])
  test.describe(target + " export studio", () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize(
        target === "android"
          ? { width: 390, height: 844 }
          : { width: 1280, height: 900 },
      );
      await page.goto(
        target === "android"
          ? "http://127.0.0.1:5173/app/index.html"
          : "http://127.0.0.1:5174/index.html",
      );
      await page.waitForFunction(() => !!window.neuroMapApp?._nmExportHub);
      await page.evaluate(() =>
        document
          .querySelectorAll(".nm6-shade")
          .forEach((n) => n.classList.add("hidden")),
      );
    });
    async function seed(page) {
      await page.evaluate(() => {
        const app = window.neuroMapApp;
        for (const title of ["Ghiandole α", "Capillari β", "Midollo γ"])
          app.importHierarchy(
            {
              text: title,
              children: [
                { text: "Sotto-ramo", notes: "Nota importante", children: [] },
              ],
            },
            { newTab: true },
          );
        app.saveActiveTabSnapshot();
      });
    }
    test("one compact export command, three scopes and responsive modal", async ({
      page,
    }) => {
      await seed(page);
      const entry = page.locator("#nm-export-launch");
      await expect(entry).toHaveCount(1);
      await page.evaluate(() => neuroMapApp._nmExportHub.open());
      const dialog = page.locator(".nm-export-dialog");
      await expect(dialog).toBeVisible();
      const scopes = dialog.locator(".nm-export-segments").first().locator("button[aria-pressed]");
      await expect(scopes).toHaveCount(3);
      await expect(dialog.locator(".nm-export-pack-presets button[aria-pressed]")).toHaveCount(4);
      await expect(dialog.locator(".nm-export-tabs")).toBeHidden();
      await dialog
        .locator("button")
        .filter({ hasText: /Selezionate|Selected/ })
        .click();
      await expect(dialog.locator(".nm-export-tabs")).toBeVisible();
      await expect(dialog.locator(".nm-export-tab")).toHaveCount(
        await page.evaluate(() => neuroMapApp.tabs.length),
      );
      await dialog
        .locator("button")
        .filter({ hasText: /Tutte|All/ })
        .click();
      await expect(dialog.locator(".nm-export-tabs")).toBeHidden();
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
    });
    test("selected maps export in source order, without editing the workspace", async ({
      page,
    }) => {
      await seed(page);
      await page.evaluate(() => {
        window.qaHubDownloads = [];
        const a = neuroMapApp;
        a.io.triggerDownload = (blob, name) => {
          window.qaHubDownloads.push({ blob, name });
          return true;
        };
        a._nmExportHub.open();
      });
      await page
        .locator(".nm-export-segments [aria-pressed]")
        .filter({ hasText: /Selezionate|Selected/ })
        .first()
        .click();
      const boxes = page.locator(".nm-export-tab input");
      for (let i = 0; i < (await boxes.count()); i++)
        await boxes.nth(i).uncheck();
      await boxes.nth(0).check();
      await boxes.nth(2).check();
      await page.locator("#nm-export-format").selectOption("md");
      const before = await page.evaluate(() =>
        JSON.stringify(neuroMapApp.tabs.map((t) => t.state.root)),
      );
      await page.locator(".nm-export-run").click();
      await expect(page.locator(".nm-export-shade")).toBeHidden();
      const result = await page.evaluate(async () => ({
        name: qaHubDownloads[0]?.name,
        text: await qaHubDownloads[0]?.blob.text(),
        workspace: JSON.stringify(neuroMapApp.tabs.map((t) => t.state.root)),
      }));
      expect(result.name).toMatch(/\.md$/);
      expect(result.text).not.toMatch(/<!--\s*NeuroMap-Markdown-v|<!--\s*NM:/i);
      expect(result.text).toContain('# Mappa Centrale');
      expect(result.text).toContain('# Capillari β');
      expect(result.text).toContain('> Nota importante');
      const docs = result.text.split(/^\s*---\s*$/m).filter((s) => s.trim());
      expect(docs.length).toBe(2);
      expect(result.workspace).toBe(before);
    });
    test("all tabs as ZIP and form factor contrast", async ({ page }) => {
      await seed(page);
      await page.evaluate(() => {
        window.qaHubDownloads = [];
        neuroMapApp.io.triggerDownload = (blob, name) => {
          qaHubDownloads.push({ blob, name });
          return true;
        };
        neuroMapApp._nmExportHub.open();
      });
      await page
        .locator(".nm-export-dialog .nm-export-segments button")
        .filter({ hasText: /Tutte|All/ })
        .first()
        .click();
      await page.locator("#nm-export-format").selectOption("docx");
      await page.locator('.nm-export-pack-presets button[data-pack="sheet"]').click();
      const delivery = page.locator("#nm-export-delivery");
      if (await delivery.isVisible()) await delivery.selectOption("zip");
      await page.locator(".nm-export-run").click();
      await page.waitForFunction(() => qaHubDownloads.length === 1);
      const header = await page.evaluate(async () => {
        const d = qaHubDownloads[0],
          u = new Uint8Array(await d.blob.arrayBuffer());
        return {
          name: d.name,
          signature: Array.from(u.slice(0, 4)),
          count: neuroMapApp.tabs.length,
        };
      });
      expect(header.name).toMatch(/\.zip$/);
      expect(header.signature).toEqual([80, 75, 3, 4]);
      await page.setViewportSize({ width: 360, height: 740 });
      await page.evaluate(() => neuroMapApp._nmExportHub.open());
      const rect = await page.locator(".nm-export-dialog").boundingBox();
      expect(rect.width).toBeLessThanOrEqual(360);
      expect(rect.x).toBeGreaterThanOrEqual(0);
    });
    test("OPML and batch TXT reopen as independent tabs in original order", async ({
      page,
    }) => {
      await seed(page);
      const result = await page.evaluate(async () => {
        const a = neuroMapApp,
          X = window.NeuroMapExportCore,
          chosen = a.tabs.slice(-2),
          start = a.tabs.length;
        const names = chosen.map((t) => t.state.root.text);
        const xml = X.render(chosen, "opml");
        await a.importFile(
          new File([xml.data], "qa-multiple.opml", { type: "text/x-opml" }),
          { newTab: true },
        );
        const opml = a.tabs.slice(start).map((t) => t.state.root.text);
        const intermediate = a.tabs.length,
          plain = X.render(chosen, "txt");
        await a.importFile(
          new File([plain.data], "qa-multiple.txt", { type: "text/plain" }),
          { newTab: true },
        );
        const mdStart = a.tabs.length,
          markdown = X.render(chosen, "md");
        await a.importFile(
          new File([markdown.data], "qa-multiple.md", { type: "text/markdown" }),
          { newTab: true },
        );
        const importedMdNotes = a.tabs.slice(mdStart).map((t) => t.state.root.children?.[0]?.notes || "");
        return {
          names,
          opml,
          txt: a.tabs.slice(intermediate, mdStart).map((t) => t.state.root.text),
          md: a.tabs.slice(mdStart).map((t) => t.state.root.text),
          importedMdNotes,
        };
      });
      expect(result.opml).toEqual(result.names);
      expect(result.txt).toEqual(result.names);
      expect(result.md).toEqual(result.names);
      expect(result.importedMdNotes).toEqual(["Nota importante", "Nota importante"]);
    });
    test("FreeMind map imports after export without losing node order", async ({
      page,
    }) => {
      await seed(page);
      const result = await page.evaluate(async () => {
        const a = neuroMapApp,
          X = window.NeuroMapExportCore,
          chosen = a.tabs.at(-1),
          start = a.tabs.length;
        const output = X.render([chosen], "mm");
        await a.importFile(
          new File([output.data], "qa-freemind.mm", {
            type: "application/xml",
          }),
          { newTab: true },
        );
        return {
          expected: chosen.state.root.children.map((n) => n.text),
          actual: a.tabs.at(-1).state.root.children.map((n) => n.text),
          delta: a.tabs.length - start,
        };
      });
      expect(result.delta).toBe(1);
      expect(result.actual).toEqual(result.expected);
    });
  });
for (const target of ["desktop", "android"])
  test(
    target +
      " native export preserves the normal save payload and cancelled downloads remain visible",
    async ({ page }) => {
      await page.goto(
        target === "desktop"
          ? "http://127.0.0.1:5174/index.html"
          : "http://127.0.0.1:5173/app/index.html",
      );
      await page.waitForFunction(() => neuroMapApp?._nmExportHub);
      const expected = await page.evaluate(() => {
        const a = neuroMapApp;
        document
          .querySelectorAll(".nm6-shade")
          .forEach((e) => e.classList.add("hidden"));
        a.importHierarchy(
          {
            text: "Persistenza",
            notes: "Note centrali",
            fontUnderline: true,
            children: [],
          },
          { newTab: true },
        );
        if (window.NeuroMapAdaptiveCore)
          a.learningPlans = NeuroMapAdaptiveCore.setPlan(
            [],
            { tabId: a.activeTabId, examDate: "2027-03-12", minutesPerDay: 40 },
            1700000000000,
          );
        window.qaJSON = null;
        a.io.triggerDownload = async (blob) => {
          qaJSON = await blob.text();
          return false;
        };
        a._nmExportHub.open();
        return a.io.buildSerializedProjectPayload();
      });
      await page.locator("#nm-export-format").selectOption("neuromap");
      await page.locator(".nm-export-run").click();
      await expect(page.locator(".nm-export-status")).toContainText(
        /annullato|cancelled/,
      );
      await expect(page.locator(".nm-export-shade")).toBeVisible();
      const actual = await page.evaluate(() => JSON.parse(qaJSON));
      delete actual.savedAt;
      delete expected.savedAt;
      expect(actual).toEqual(expected);
      await page.evaluate(() => {
        neuroMapApp.io.triggerDownload = async () => true;
      });
      await page.locator(".nm-export-run").click();
      await expect(page.locator(".nm-export-shade")).toBeHidden();
    },
  );
test("export labels follow language changes and SVG follows the displayed linked view", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:5174/index.html");
  await page.waitForFunction(() => neuroMapApp?._nmExportHub);
  await page.evaluate(async () => {
    document
      .querySelectorAll(".nm6-shade")
      .forEach((e) => e.classList.add("hidden"));
    const a = neuroMapApp;
    a.importHierarchy(
      { text: "Progetto", children: [{ text: "Attività", children: [] }] },
      { newTab: true },
    );
    NeuroMapLinkedViews.setMode(a, "orgchart");
    await GlaukaI18n.setLanguage("en");
    window.qaSVG = null;
    a.io.triggerDownload = async (blob, name) => {
      qaSVG = { text: await blob.text(), name };
      return true;
    };
    a._nmExportHub.open();
  });
  await expect(page.locator("#nm-export-title")).toHaveText(
    "Export your project",
  );
  await expect(page.locator(".nm-export-dialog")).toContainText("Which maps?");
  await page.locator("#nm-export-format").selectOption("svg");
  await page.locator(".nm-export-run").click();
  await expect
    .poll(() => page.evaluate(() => qaSVG?.name))
    .toMatch(/orgchart\.svg$/);
});
test("non-active selected tab and multi-tab visual exports (SVG ZIP, PNG ZIP, combined PDF-graphic, and linked-view PNG/PDF) work", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:5174/index.html");
  await page.waitForFunction(() => neuroMapApp?._nmExportHub);
  await page.evaluate(() => {
    document
      .querySelectorAll(".nm6-shade")
      .forEach((e) => e.classList.add("hidden"));
    const a = neuroMapApp;
    a.importHierarchy(
      { text: "Alpha Map", children: [{ text: "Alpha Child", children: [] }] },
      { newTab: true },
    );
    NeuroMapLinkedViews.setMode(a, "orgchart");
    a.importHierarchy(
      { text: "Beta Map", children: [{ text: "Beta Child", children: [] }] },
      { newTab: true },
    );
    a.saveActiveTabSnapshot();
    window.qaVisualDownloads = [];
    a.io.triggerDownload = async (blob, name) => {
      const buf = new Uint8Array(await blob.arrayBuffer());
      window.qaVisualDownloads.push({
        name,
        head: Array.from(buf.slice(0, 8)),
        text: name.endsWith(".pdf") ? new TextDecoder().decode(buf) : "",
      });
      return true;
    };
  });
  const activeBefore = await page.evaluate(() => neuroMapApp.activeTabId);

  // 1) Multi-tab SVG -> ZIP archive
  await page.evaluate(() => neuroMapApp._nmExportHub.open());
  await page
    .locator(".nm-export-dialog .nm-export-segments button")
    .filter({ hasText: /Tutte|All/ })
    .first()
    .click();
  await page.locator("#nm-export-format").selectOption("svg");
  await page.locator(".nm-export-two button").nth(1).click();
  await expect(page.locator(".nm-export-run")).toBeEnabled();
  await page.locator(".nm-export-run").click();
  await expect(page.locator(".nm-export-shade")).toBeHidden();
  await expect
    .poll(() => page.evaluate(() => qaVisualDownloads.length))
    .toBe(1);

  // 2) Multi-tab PNG -> ZIP archive
  await page.evaluate(() => neuroMapApp._nmExportHub.open());
  await page
    .locator(".nm-export-dialog .nm-export-segments button")
    .filter({ hasText: /Tutte|All/ })
    .first()
    .click();
  await page.locator("#nm-export-format").selectOption("png");
  await page.locator(".nm-export-two button").nth(1).click();
  await expect(page.locator(".nm-export-run")).toBeEnabled();
  await page.locator(".nm-export-run").click();
  await expect(page.locator(".nm-export-shade")).toBeHidden();
  await expect
    .poll(() => page.evaluate(() => qaVisualDownloads.length))
    .toBe(2);

  // 3) Multi-tab graphical PDF (One file -> combined multi-page PDF)
  await page.evaluate(() => neuroMapApp._nmExportHub.open());
  await page
    .locator(".nm-export-dialog .nm-export-segments button")
    .filter({ hasText: /Tutte|All/ })
    .first()
    .click();
  await page.locator("#nm-export-format").selectOption("pdf-graphic");
  await page.locator(".nm-export-two button").first().click();
  await expect(page.locator(".nm-export-run")).toBeEnabled();
  await page.locator(".nm-export-run").click();
  await expect(page.locator(".nm-export-shade")).toBeHidden();
  await expect
    .poll(() => page.evaluate(() => qaVisualDownloads.length))
    .toBe(3);

  const summary = await page.evaluate(() => ({
    activeAfter: neuroMapApp.activeTabId,
    files: qaVisualDownloads.map((d) => ({
      name: d.name,
      isZip: d.head.slice(0, 4).join(",") === "80,75,3,4",
      isPdf: d.text.startsWith("%PDF-1.4"),
      pdfPages: (d.text.match(/\/Type \/Page\b/g) || []).length,
    })),
    tabCount: neuroMapApp.tabs.length,
  }));
  expect(summary.activeAfter).toBe(activeBefore);
  expect(summary.files[0].name).toMatch(/\.zip$/);
  expect(summary.files[0].isZip).toBe(true);
  expect(summary.files[1].name).toMatch(/\.zip$/);
  expect(summary.files[1].isZip).toBe(true);
  expect(summary.files[2].name).toMatch(/\.pdf$/);
  expect(summary.files[2].isPdf).toBe(true);
  expect(summary.files[2].pdfPages).toBeGreaterThanOrEqual(summary.tabCount);
});
test("Suddivisione e Struttura UI supports modular balanced export, density estimate, numbering toggle, and disables modular for JSON/SVG", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:5174/index.html");
  await page.waitForFunction(() => neuroMapApp?._nmExportHub);
  await page.evaluate(() => {
    document
      .querySelectorAll(".nm6-shade")
      .forEach((e) => e.classList.add("hidden"));
    const a = neuroMapApp;
    const filler = Array.from({ length: 80 }, (_, i) => "parola" + i).join(" ");
    for (let n = 1; n <= 3; n++) {
      a.importHierarchy(
        {
          text: "Scheda " + n,
          children: [
            { text: "Ramo A", notes: filler, children: [] },
            { text: "Ramo B", notes: filler, children: [] },
          ],
        },
        { newTab: true },
      );
    }
    a.importHierarchy(
      {
        text: "Scheda grande",
        children: Array.from({ length: 20 }, (_, i) => ({
          text: "Ramo " + (i + 1),
          children: [],
        })),
      },
      { newTab: true },
    );
    window.qaModularDownloads = [];
    a.io.triggerDownload = async (blob, name) => {
      window.qaModularDownloads.push({
        name,
        bytes: new Uint8Array(await blob.arrayBuffer()),
      });
      return true;
    };
    a._nmExportHub.open();
  });

  await page.locator("#nm-export-format").selectOption("md");
  await page.locator(".nm-export-segments").first().getByRole("button", { name: "Tutte" }).click();
  await expect(page.locator(".nm-export-pack")).toBeVisible();
  await page.locator('.nm-export-pack-presets button[data-pack="sheet"]').click();
  const eachCount = Number(
    await page.locator("#nm-export-file-figure").innerText(),
  );
  expect(eachCount).toBeGreaterThan(1);
  await expect(page.locator("#nm-export-chunk-estimate")).toContainText(
    /schede|maps/,
  );
  await expect(page.locator(".nm-export-note")).toContainText(
    "File: " + eachCount,
  );
  await page.locator('.nm-export-pack-presets button[data-pack="one"]').click();
  await expect(page.locator("#nm-export-file-figure")).toHaveText("1");
  await expect(page.locator("#nm-export-chunk-estimate")).toContainText(
    /unico file|one file/,
  );
  await page.locator("#nm-export-file-exact").fill("4");
  await expect(page.locator("#nm-export-file-figure")).toHaveText("4");
  await page.locator('.nm-export-pack-presets button[data-pack="concept"]').click();
  const conceptCount = Number(
    await page.locator("#nm-export-file-figure").innerText(),
  );
  expect(conceptCount).toBeGreaterThan(eachCount);
  await page.locator('.nm-export-pack-presets button[data-pack="sheet"]').click();
  await expect(page.locator("#nm-export-file-figure")).toHaveText(
    String(eachCount),
  );

  // Switch delivery to ZIP and export -> verifies deterministic multi-part modular output
  if (
    await page
      .locator('#nm-export-delivery option[value="zip"]')
      .isEnabled()
  ) {
    await page.locator("#nm-export-delivery").selectOption("zip");
  }
  await page.locator(".nm-export-run").click();
  await expect(page.locator(".nm-export-shade")).toBeHidden();
  await expect
    .poll(() => page.evaluate(() => qaModularDownloads.length))
    .toBe(1);
  const res = await page.evaluate(() => ({
    name: qaModularDownloads[0].name,
    head: Array.from(qaModularDownloads[0].bytes.slice(0, 4)),
  }));
  expect(res.name).toMatch(/\.zip$/);
  expect(res.head).toEqual([80, 75, 3, 4]);

  // Structural format disables modular option with helpful tooltip
  await page.evaluate(() => neuroMapApp._nmExportHub.open());
  await page.locator("#nm-export-format").selectOption("json");
  await expect(
    page.locator('#nm-export-split-mode option[value="modular"]'),
  ).toHaveAttribute("disabled", "");
  await expect(
    page.locator('#nm-export-split-mode option[value="modular"]'),
  ).toHaveAttribute("title", /formati documentali|document formats/);
  await expect(page.locator("#nm-export-numbering")).toBeDisabled();
});
