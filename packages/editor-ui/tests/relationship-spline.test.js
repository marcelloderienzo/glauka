"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
require("../canvas-geometry.js");
const geo = globalThis.NeuroMapCanvasGeometry;

function finiteCurve(curve) {
  for (const key of ["x1", "y1", "cp1x", "cp1y", "cp2x", "cp2y", "x2", "y2", "labelX", "labelY", "tangentX", "tangentY"])
    assert.equal(Number.isFinite(curve[key]), true, key);
}

test("smart splines leave the facing edge and keep a real midpoint", () => {
  const left = { x: 0, y: 0, w: 40, h: 20 };
  const right = { x: 180, y: 30, w: 40, h: 20 };
  const curve = geo.computeSmartSpline(left, right);
  finiteCurve(curve);
  assert.equal(curve.sourceSide, "right");
  assert.ok(curve.x1 >= left.x + left.w);
  assert.ok(curve.x2 <= right.x);
  const mid = geo.bezierPoint(curve, 0.5);
  assert.ok(Math.abs(mid.x - curve.labelX) < 0.001);
  assert.ok(Math.abs(mid.y - curve.labelY) < 0.001);
  const tangent = geo.bezierTangent(curve, 0.78);
  assert.ok(Math.abs(tangent.x - curve.tangentX) < 0.001);
  const back = geo.computeSmartSpline(right, left);
  assert.equal(back.sourceSide, "left");
  const close = geo.computeSmartSpline({ x: 0, y: 0, w: 10, h: 10 }, { x: 2, y: 1, w: 10, h: 10 });
  finiteCurve(close);
  const far = geo.computeSmartSpline({ x: 0, y: 0, w: 20, h: 10 }, { x: 4000, y: -20, w: 20, h: 10 });
  finiteCurve(far);
  assert.ok(Math.hypot(far.cp1x - far.x1, far.cp1y - far.y1) < 200);
  assert.equal(left.w, 40);
});

test("custom controlPoints sculpt the curve, switch anchor sides and keep degenerate tangents finite", () => {
  const from = { x: 0, y: 0, w: 100, h: 40 }; // center (50, 20)
  const to = { x: 300, y: 0, w: 100, h: 40 }; // center (350, 20)
  const auto = geo.computeSmartSpline(from, to);
  assert.equal(auto.isCustom, false);
  assert.ok(Number.isFinite(auto.tangentStart.x) && Number.isFinite(auto.tangentStart.y));
  assert.ok(Number.isFinite(auto.tangentEnd.x) && Number.isFinite(auto.tangentEnd.y));

  // Pulling cp1 far above from switches sourceSide to "top" and cp2 below to switches targetSide to "bottom".
  const custom = geo.computeSmartSpline(from, to, {
    controlPoints: {
      cp1: { dx: 0, dy: -160 },
      cp2: { dx: 0, dy: 160 },
    },
  });
  finiteCurve(custom);
  assert.equal(custom.isCustom, true);
  assert.equal(custom.sourceSide, "top");
  assert.equal(custom.targetSide, "bottom");
  assert.equal(custom.cp1x, 50);
  assert.equal(custom.cp1y, -140);
  assert.equal(custom.cp2x, 350);
  assert.equal(custom.cp2y, 180);
  assert.equal(custom.bounds.minY, -140);
  assert.equal(custom.bounds.maxY, 180);

  // Degenerate control points placed directly on anchor endpoints still produce finite unit tangents.
  const degenerate = geo.computeSmartSpline(from, to, {
    controlPoints: {
      cp1: { dx: 56, dy: 0 }, // exact right anchor (106, 20)
      cp2: { dx: -56, dy: 0 }, // exact left anchor (294, 20)
    },
  });
  finiteCurve(degenerate);
  assert.ok(Math.abs(Math.hypot(degenerate.tangentStart.x, degenerate.tangentStart.y) - 1) < 1e-6);
  assert.ok(Math.abs(Math.hypot(degenerate.tangentEnd.x, degenerate.tangentEnd.y) - 1) < 1e-6);

  // Helper roundtrip: relationshipControlOffsets converts absolute auto controls into center-relative offsets.
  const offsets = geo.relationshipControlOffsets(from, to, auto);
  const rebuilt = geo.computeSmartSpline(from, to, { controlPoints: offsets });
  assert.equal(rebuilt.isCustom, true);
  assert.ok(Math.abs(rebuilt.cp1x - auto.cp1x) <= 0.1);
  assert.ok(Math.abs(rebuilt.cp1y - auto.cp1y) <= 0.1);
  assert.ok(Math.abs(rebuilt.cp2x - auto.cp2x) <= 0.1);
  assert.ok(Math.abs(rebuilt.cp2y - auto.cp2y) <= 0.1);

  assert.deepEqual(geo.relationshipDash("solid"), []);
  assert.deepEqual(geo.relationshipDash("dotted"), [2, 4]);
  assert.deepEqual(geo.relationshipDash("dashed"), [6, 4]);
  assert.deepEqual(geo.relationshipDash("long-dash"), [12, 6]);
  assert.deepEqual(geo.relationshipDash(undefined), [6, 4]);

  assert.equal(geo.relationshipArrowStyle("none"), "none");
  assert.equal(geo.relationshipArrowStyle("end"), "end");
  assert.equal(geo.relationshipArrowStyle("both"), "both");
  assert.equal(geo.relationshipArrowStyle("invalid"), "end");
});
