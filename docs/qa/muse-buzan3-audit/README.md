# Buzan text-on-branch audit (scritte sul ramo)

Marcello's verdict on the junction rebuild: the words above the branches did
not rest on the branch. This round redesigns Buzan label anchoring against
his four iMindMap references (iMindMap 7 long primaries, iMindmap features,
Goal Setting, New York Conference).

## What changed

- The label baseline **is** the ribbon's upper edge: `buzanCurve` samples a
  baseline path 0.7–1.2 px inside the upper edge, and plain single-line
  labels are drawn glyph by glyph along it, each glyph rotated by the local
  tangent — the word is written on the branch and follows its curve.
- Label ends 5–7 px before junction J; the tip ends just beyond the word.
- Segment length is label-driven: Buzan-only layout gaps and label padding
  reduced, primary ribbon thicker (18→4.0) with gentler taper.
- Selection capsule, inline editor and SVG export (per-glyph `<text>`) use
  the same baseline geometry on desktop and Android. PNG comes from the
  canvas renderer.
- Classic style untouched: before/after classic screenshots byte-identical.
- Radial stays removed from choices; legacy rendering preserved.

## Measurements (gap baseline ↔ branch edge, px at 100% zoom)

| Replica | Before (median) | After (median) |
| --- | ---: | ---: |
| iMindMap 7 | +22.6 | −1.2 |
| Features | +15.8 | −0.7 |
| Goal Setting | +12.3 | −0.7 |
| New York | +16.3 | −0.7 |
| Android Goal | +12.2 | −0.7 |

Negative = baseline seated inside the upper edge (target 0–2 px).
136 photos (34 × before/round1/round2/after), desktop + Android,
light/dark, IT/EN, 0 console/page errors. Capture:
`node scripts/qa/muse-buzan3-capture.cjs before|round1|round2|after`
(before regenerated from the previous commit with identical seeds).
Report with embedded photos: `scripts/qa/muse-buzan3-report.py`.

## Residuals

- +/− badge stays visible on the junction (reference has a small point).
- Multi-line/icon/mixed-format labels use whole-label rotation lowered onto
  the baseline, not per-glyph.
- Deep fans stay more diagonal than the references.
- No physical Android device or native build proof.
