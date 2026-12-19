const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  parseMarkdownOutline,
  parseMarkdownInline,
  serializeMarkdownInline,
  serializeMarkdown,
  parseMarkdownExport,
  sanitizeTextStyles,
} = require("..");

test("parseMarkdownInline parses partial bold, italic, both, strike and nested spans", () => {
  const res = parseMarkdownInline("ciao io sono **gemini** e sono qui per aiutarti");
  assert.equal(res.text, "ciao io sono gemini e sono qui per aiutarti");
  assert.deepEqual(res.styles, [{ start: 13, end: 19, bold: true }]);

  const multi = parseMarkdownInline("un *corsivo*, ***entrambi*** e ~~barrato~~");
  assert.equal(multi.text, "un corsivo, entrambi e barrato");
  assert.deepEqual(multi.styles, [
    { start: 3, end: 10, italic: true },
    { start: 12, end: 20, bold: true, italic: true },
    { start: 23, end: 30, strike: true },
  ]);

  const under = parseMarkdownInline("parola __forte__ e _leggera_");
  assert.equal(under.text, "parola forte e leggera");
  assert.deepEqual(under.styles, [
    { start: 7, end: 12, bold: true },
    { start: 15, end: 22, italic: true },
  ]);

  const nested = parseMarkdownInline("testo **grassetto *anche corsivo*** fine");
  assert.equal(nested.text, "testo grassetto anche corsivo fine");
  assert.deepEqual(nested.styles, [
    { start: 6, end: 16, bold: true },
    { start: 16, end: 29, bold: true, italic: true },
  ]);
});

test("parseMarkdownInline avoids false positives on math, snake_case, code, links, escapes and Windows paths", () => {
  for (const literal of [
    "2 * 3 * 4",
    "foo_bar_baz",
    "usa `**code**` qui",
    "vedi [Link](https://example.com/path_a/*x*)",
    "C:\\notes\\file",
  ]) {
    const parsed = parseMarkdownInline(literal);
    assert.equal(parsed.text, literal);
    assert.deepEqual(parsed.styles, []);
  }

  const escaped = parseMarkdownInline(String.raw`\*non grassetto\*, \_no\_ e \~no\~`);
  assert.equal(escaped.text, "*non grassetto*, _no_ e ~no~");
  assert.deepEqual(escaped.styles, []);

  const winMixed = parseMarkdownInline("apri C:\\notes\\file con **gemini**");
  assert.equal(winMixed.text, "apri C:\\notes\\file con gemini");
  assert.deepEqual(winMixed.styles, [{ start: 23, end: 29, bold: true }]);
});

test("parseMarkdownOutline promotes whole-topic emphasis without textStyles and keeps partial spans", () => {
  const [root] = parseMarkdownOutline(
    "# Mappa\n## **Bold**\n- ***Both***\n- *Italic*\n- ~~Strike~~\n- ciao io sono **gemini** e sono qui per aiutarti\n- foo_bar_baz and 2 * 3 * 4",
  );
  const section = root.children[0];
  assert.equal(section.text, "Bold");
  assert.equal(section.fontWeight, 700);
  assert.equal(section.textStyles, undefined);

  const [both, italic, strike, partial, literal] = section.children;
  assert.equal(both.text, "Both");
  assert.equal(both.fontWeight, 700);
  assert.equal(both.fontItalic, true);
  assert.equal(both.textStyles, undefined);

  assert.equal(italic.text, "Italic");
  assert.equal(italic.fontItalic, true);
  assert.equal(italic.textStyles, undefined);

  assert.equal(strike.text, "Strike");
  assert.equal(strike.fontStrike, true);
  assert.equal(strike.textStyles, undefined);

  assert.equal(partial.text, "ciao io sono gemini e sono qui per aiutarti");
  assert.deepEqual(partial.textStyles, [{ start: 13, end: 19, bold: true }]);

  assert.equal(literal.text, "foo_bar_baz and 2 * 3 * 4");
  assert.equal(literal.textStyles, undefined);
});

test("Markdown v2 serializes and round-trips partial textStyles including explicit false overrides", () => {
  const root = {
    text: "Root",
    children: [
      {
        text: "ciao io sono gemini e sono qui per aiutarti",
        textStyles: [{ start: 13, end: 19, bold: true }],
        children: [],
      },
      {
        text: "tutto bold tranne parola",
        fontWeight: 700,
        textStyles: [
          { start: 18, end: 24, bold: false, italic: true, color: "#ff5500", highlight: "#ffee00" },
        ],
        children: [],
      },
    ],
  };

  assert.equal(
    serializeMarkdownInline(root.children[0].text, root.children[0].textStyles),
    "ciao io sono **gemini** e sono qui per aiutarti",
  );

  const exported = serializeMarkdown(root);
  assert.match(exported, /^<!-- NeuroMap-Markdown-v2 -->/);
  assert.match(exported, /ciao io sono \*\*gemini\*\* e sono qui per aiutarti/);

  const [reimported] = parseMarkdownExport(exported);
  assert.deepEqual(reimported, root);

  assert.deepEqual(
    sanitizeTextStyles("abc", [
      { start: 0, end: 2, bold: true },
      { start: 1, end: 3, italic: true },
    ]),
    [
      { start: 0, end: 1, bold: true },
      { start: 1, end: 2, bold: true, italic: true },
      { start: 2, end: 3, italic: true },
    ],
  );
});
