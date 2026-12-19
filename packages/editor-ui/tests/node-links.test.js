const test = require("node:test");
const assert = require("node:assert/strict");
require("../node-links.js");
const api = globalThis.GlaukaNodeLinks;

test("web links stay web and unsafe schemes are refused", () => {
  assert.equal(api.classify("https://example.com/a").value, "https://example.com/a");
  assert.equal(api.classify("javascript:alert(1)").ok, false);
  assert.equal(api.classify("data:text/html,x").ok, false);
  assert.equal(api.classify("vbscript:run").ok, false);
  assert.equal(api.classify("notes.txt").ok, false);
});

test("a note or link icon fits inside the right padding and keeps empty nodes unchanged", () => {
  const emptyMetrics = { x: 100, y: 80, width: 120, height: 40, depth: 1 };
  assert.deepEqual(api.reserve({ text: "Ramo", notes: "", linkUrl: "" }), { count: 0, width: 0, gap: 0, total: 0 });
  assert.deepEqual(api.marks({ text: "Ramo", notes: "", linkUrl: "" }, emptyMetrics), []);

  const markedNode = { text: "Ramo", notes: " Promemoria ", linkUrl: "https://example.com/m" };
  const reserved = api.reserve(markedNode);
  assert.deepEqual(reserved, { count: 2, width: 31, gap: 8, total: 39 });

  const marked = api.marks(markedNode, emptyMetrics);
  assert.equal(marked.length, 2);
  assert.equal(marked[0].kind, "note");
  assert.equal(marked[1].kind, "link");
  for (const box of marked) {
    assert.equal(box.s, 14);
    assert.ok(box.x >= emptyMetrics.x, "badge sits on right side of node");
    assert.ok(box.x + box.s <= emptyMetrics.x + emptyMetrics.width / 2 - 8, "badge stays inside right capsule edge");
    assert.ok(box.y >= emptyMetrics.y - emptyMetrics.height / 2);
    assert.ok(box.y + box.s <= emptyMetrics.y + emptyMetrics.height / 2);
  }
  assert.ok(marked[1].x >= marked[0].x + marked[0].s, "note and link badges do not overlap");
  assert.equal(marked[0].y, emptyMetrics.y - 2 - 7);

  const rootMetrics = { x: 0, y: 0, width: 200, height: 54, depth: 0 };
  const rootMarks = api.marks({ text: "Idea", notes: "Nota" }, rootMetrics);
  assert.equal(rootMarks.length, 1);
  assert.equal(rootMarks[0].y, rootMetrics.y - 7);
  assert.ok(rootMarks[0].x + rootMarks[0].s <= rootMetrics.x + rootMetrics.width / 2 - 14);
});

test("programs are marked so a click can ask before opening", () => {
  const file = api.classify("C:\\mappe\\setup.exe");
  assert.equal(file.ok, true);
  assert.equal(file.executable, true);
  const page = api.classify("C:\\mappe\\appunti.txt");
  assert.equal(page.executable, false);
});

test("hit distinguishes note badge from link badge inside node capsule", () => {
  const node = { id: "n1", text: "Studio", notes: "Appunto", linkUrl: "obsidian://open?vault=Main" };
  const metrics = { x: 200, y: 120, width: 160, height: 36, depth: 1 };
  const boxes = api.marks(node, metrics);
  assert.equal(boxes.length, 2);
  const app = {
    renderer: { camera: { zoom: 1 }, screenToWorld: (x, y) => ({ x, y }) },
    layout: {
      nodeLayoutMap: new Map([["view_n1", metrics]]),
      viewNodes: new Map([["view_n1", { id: "view_n1", logicalId: "n1" }]]),
    },
    state: { findNode: (id) => (id === "n1" ? node : null) },
  };
  const noteHit = api.hit(app, boxes[0].x + boxes[0].s / 2, boxes[0].y + boxes[0].s / 2);
  assert.deepEqual(noteHit, { type: "note", item: node });
  const linkHit = api.hit(app, boxes[1].x + boxes[1].s / 2, boxes[1].y + boxes[1].s / 2);
  assert.deepEqual(linkHit, { type: "link", item: node });
  const textHit = api.hit(app, metrics.x - 20, metrics.y);
  assert.equal(textHit, null);
});
