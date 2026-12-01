'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('OCR line overlay and selection stay translucent over PDF preview images', () => {
  const css = fs.readFileSync(path.join(__dirname, '../interface-theme.css'), 'utf8');
  const ocrUi = fs.readFileSync(path.join(__dirname, '../../../apps/desktop-shared/editor/ocr-ui.js'), 'utf8');

  assert.match(ocrUi, /b\.className='ocr-line-box';/);
  assert.match(css, /\.ocr-boxes,\s*\n\s*\.ocr-boxes \*,\s*\n\s*\.ocr-selection,/);
  assert.match(css, /:not\([^)]*\.ocr-line-box\)/);

  const match = css.match(/body\.nm-workspace-v2\[data-nm-skin\]\s+#nm-ocr\s+\.ocr-pane\s+\.ocr-image\s+\.ocr-boxes\s+button\s*\{([^}]*)\}/);
  assert.ok(match, 'Expected translucent selector for #nm-ocr .ocr-boxes button');
  assert.match(match[1], /background:\s*rgba\(/i);
  assert.doesNotMatch(match[1], /var\(--nm-skin-top\)/i);
});
