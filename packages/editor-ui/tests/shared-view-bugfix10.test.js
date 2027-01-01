"use strict";
/* Bugfix10 (Marcello 2027-01-01): shared left/right ancestor text,
   "->" phantom gap, collapsed branch that could not be reopened. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { planContinuation } = require("../../map-core");

const read = (rel) => fs.readFileSync(path.join(__dirname, rel), "utf8");

test("collapsed view in distribution carries hiddenCount for the +N apri pill", () => {
  const kids = Array.from({ length: 30 }, (_, i) => ({
    id: "k" + i, text: "k" + i,
    children: [{ id: "g" + i, text: "g" + i, children: [] }],
  }));
  const root = { id: "root", text: "isl_2", children: [
    { id: "shared", text: "Cartilagine condivisa", collapsed: true, children: kids },
    { id: "other", text: "Altro", children: [] },
  ] };
  const plan = planContinuation(root, () => 40, { height: 480, gap: 10, primaryGap: 20, bias: 50 });
  const views = [];
  const walk = (n) => { views.push(n); (n.children || []).forEach(walk); };
  plan.pages.forEach((p) => p.roots.forEach(walk));
  const shared = views.filter((v) => v.logicalId === "shared");
  assert.ok(shared.length >= 1);
  for (const v of shared) {
    assert.equal(v.children.length, 0, "collapsed view is a leaf in the plan");
    assert.equal(v.hiddenCount, 60, "every hidden descendant is counted");
  }
  assert.equal(root.children[0].hiddenCount, undefined, "logical tree untouched");
});

test("root.collapsed from an import does not blank the map", () => {
  const root = { id: "root", text: "isl_2", collapsed: true, children: [
    { id: "a", text: "A", children: [{ id: "b", text: "B", children: [] }] },
  ] };
  const plan = planContinuation(root, () => 40, { height: 480 });
  assert.ok(plan.pages.length >= 1);
  assert.ok(plan.pages.flatMap((p) => p.units).includes("b"));
});

test("Buzan label and badge geometry are keyed by view, never logicalId", () => {
  for (const rel of [
    "../../../apps/desktop-shared/editor/renderer.js",
    "../../../apps/android/editor/renderer.js",
    "../../../apps/desktop-shared/editor/io.js",
    "../../../apps/android/editor/io.js",
  ]) {
    const src = read(rel);
    assert.doesNotMatch(src, /_buzanLabels[^\n]*logicalId/, rel);
    assert.doesNotMatch(src, /_buzanAngles[^\n]*logicalId/, rel);
  }
  const premium = read("../canvas-premium.js");
  assert.match(premium, /const id = node\.id;/);
  assert.doesNotMatch(premium, /_nmBadgeGeom\.set\(logicalId/);
  assert.match(premium, /this\._buzanLabels = new Map\(\);/);
  for (const rel of ["../../../apps/desktop-shared/editor/io.js", "../../../apps/android/editor/io.js"])
    assert.match(read(rel), /exportSVG\(options=\{\}\) \{\s+this\._buzanLabels=new Map\(\);/);
});

test("reopening is discoverable: pill word, double-click, menu, arrow, mobile sheet", () => {
  assert.match(read("../canvas-premium.js"), /" apri"/);
  for (const rel of ["../../../apps/desktop-shared/editor/app-bind-ui.js",
                     "../../../apps/android/editor/app-bind-ui.js"])
    assert.match(read(rel), /h\.item\.collapsed&&\(h\.item\.children\|\|\[\]\)\.length&&this\.state\.toggleCollapse/);
  assert.match(read("../../../apps/desktop-shared/editor/context-menu-refresh.js"),
    /Mostra i \$\{hidden\} rami nascosti/);
  assert.match(read("../continuation-layout.js"), /selView\?\.side/);
  assert.match(read("../../../apps/android/native/app/src/main/assets/assets/mobile-app.js"),
    /Mostra i \$\{hidden\} rami nascosti/);
});
