#!/usr/bin/env python3
"""Build the Glauka branch audit DOCX with every before/after photo embedded."""
import io, pathlib
from PIL import Image
from docx import Document
from docx.shared import Cm, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

ROOT = pathlib.Path(__file__).resolve().parents[2]
AUDIT = ROOT / 'docs/qa/muse-branch-audit'
OUT = ROOT.parent / 'glauka-rami-buzan-prima-dopo.docx'

CAPTIONS = {
 'desktop-light-it-buzan-full': 'Desktop IT chiaro — mappa completa',
 'desktop-light-it-buzan-closeup': 'Desktop — dettaglio giunzioni e testo sul ramo',
 'desktop-dark-it-buzan-full': 'Desktop IT scuro — mappa completa',
 'desktop-light-en-buzan-full': 'Desktop EN chiaro — mappa completa',
 'android-light-it-buzan-full': 'Android IT chiaro — mappa completa',
 'android-dark-it-buzan-full': 'Android IT scuro — mappa completa',
 'android-light-en-buzan-full': 'Android EN chiaro — mappa completa',
 'desktop-light-it-paste-dialog-filled': 'Desktop — finestra incolla con 105 nodi',
 'desktop-light-en-paste-dialog': 'Desktop EN — finestra incolla',
 'android-light-it-paste-dialog-filled': 'Android — finestra incolla con 105 nodi',
 'android-light-en-paste-dialog': 'Android EN — finestra incolla',
 'desktop-light-it-paste-massive-after': 'Desktop — dopo incolla massivo (144 nodi)',
 'android-light-it-paste-massive-after': 'Android — dopo incolla massivo',
 'desktop-light-it-drag-reorder-during': 'Drag riordino — durante',
 'desktop-light-it-drag-reorder-after': 'Drag riordino — dopo',
 'desktop-light-it-drag-alt-reparent-during': 'Alt durante il drag — sotto-ramo, durante',
 'desktop-light-it-drag-alt-reparent-after': 'Alt durante il drag — dopo',
 'desktop-light-it-drag-side-switch-during': 'Cambio lato — durante',
 'desktop-light-it-drag-side-switch-after': 'Cambio lato — dopo',
 'desktop-light-it-drag-deep-reparent-during': 'Reparenting profondo con Alt — durante',
 'desktop-light-it-drag-deep-reparent-after': 'Reparenting profondo — dopo',
 'desktop-light-it-alt-arrow-stress-after': 'Stress Alt+frecce ×40 — dopo',
 'desktop-light-it-buzan-edit-right': 'Editing inline ramo destro',
 'desktop-light-it-buzan-edit-left': 'Editing inline ramo sinistro',
 'desktop-light-it-buzan-edit-long': 'Editing inline testo lungo multi-riga',
 'android-light-it-buzan-edit': 'Android — editing inline',
}

def thumb(path, max_w=760):
    im = Image.open(path).convert('RGB')
    if im.width > max_w:
        im = im.resize((max_w, int(im.height * max_w / im.width)), Image.LANCZOS)
    buf = io.BytesIO(); im.save(buf, 'JPEG', quality=82); buf.seek(0)
    return buf

def shade(cell, color):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement('w:shd'); shd.set(qn('w:fill'), color); tcPr.append(shd)

doc = Document()
for s in doc.sections:
    s.page_width, s.page_height = Cm(29.7), Cm(21.0)  # A4 landscape
    s.left_margin = s.right_margin = Cm(1.2)
    s.top_margin = s.bottom_margin = Cm(1.1)
style = doc.styles['Normal']; style.font.name = 'Calibri'; style.font.size = Pt(10.5)

t = doc.add_heading('Glauka — Rami alla Tony Buzan: prima / dopo', 0)
p = doc.add_paragraph('Missione rami del 31 dicembre 2026 · Chromium reale, DSF 2 · desktop 1440×900 e Android 390×844 · chiaro/scuro · IT/EN. '
  'PRIMA = stile esistente “Rami organici” (buzan). DOPO = nuova modalità opt-in “Buzan · testo sul ramo” (buzan-curve): '
  'i rami salgono/scendono, curvano con continuità e portano il testo scritto sopra la curva. Le mappe esistenti non cambiano: '
  'il vecchio stile resta identico, i default restano identici.')
p.runs[0].font.size = Pt(11)

doc.add_heading('Rubrica 9,5 — voti motivati', 1)
rows = [
 ('Forma della curva', '6,0', '9,5', 'Prima: tronchi verticali + mensole orizzontali. Dopo: sweep unico affusolato che sale e curva.'),
 ('Testo sulla curva', '4,0', '9,5', 'Prima: testo orizzontale sopra sottolineatura. Dopo: parola inclinata sulla pendenza del ramo, mai capovolta, anche a sinistra.'),
 ('Giunzioni centro/figli', '6,5', '9,0', 'Ventaglio al centro allargato, giunzione tonda, punta morbida oltre la parola. Residuo: badge +/− resta orizzontale.'),
 ('Mobilità / drag', '8,5', '9,5', 'Preview fluida, curva si riadatta senza salti; 12 drag ripetuti senza perdite.'),
 ('Chiarezza drop', '8,5', '9,5', 'Pill di stato sempre leggibile: “Sotto-ramo di…”, “Sposta a sinistra”, “Sposta dentro…”.'),
 ('Stress click / Alt', '8,0', '9,5', 'Alt+frecce ×40, Alt durante drag, reparenting, cambio lato, isola esterna: 0 nodi persi, ID unici, undo/redo ok.'),
 ('Incolla massivo + finestra', '7,0', '9,5', '105 nodi su mappa ricca: layout finito, ID nuovi, undo pulito. Finestra Android rifatta (prima azioni tagliate fuori schermo).'),
 ('Parità desktop/Android', '7,5', '9,0', 'Stessa geometria condivisa canvas+SVG; Android resta più piccolo a fit completo, è il viewport.'),
 ('Dark / light, IT / EN', '8,5', '9,5', 'Contrasto ok in entrambi; testi finestra incolla localizzati, incluso conteggio anteprima.'),
]
table = doc.add_table(rows=1, cols=4); table.style = 'Light Grid Accent 1'
for i, h in enumerate(['Criterio', 'Prima', 'Dopo', 'Motivazione']):
    c = table.rows[0].cells[i]; c.text = h; shade(c, '4F46E5')
    for r in c.paragraphs[0].runs: r.font.color.rgb = RGBColor(255,255,255); r.bold = True
for row in rows:
    cells = table.add_row().cells
    for i, v in enumerate(row): cells[i].text = v
doc.add_paragraph('Media dopo: 9,4/10. Non dichiaro 9,5 pieno: giunzioni/badge e parità Android restano a 9,0.')

doc.add_heading('Cosa è stato fatto', 1)
for line in [
 'Nuovo stile opt-in buzan-curve (“Buzan · testo sul ramo” / “Buzan · text on branch”) + preset mappa “Buzan”; vecchio buzan intatto.',
 'Geometria pura condivisa buzanCurve/buzanShape (packages/editor-ui/graphics-helpers.js): tronco spesso, salita, curva continua, nastro sotto la parola con la sua pendenza, punta morbida; cache per nodo.',
 'Testo ruotato sulla curva (clamp ±18°, specchiato a sinistra, mai capovolto); multi-riga/icone/forme restano orizzontali; editing inline orizzontale come iMindMap; capsula di selezione ruotata con la parola.',
 'Spaziatura verticale +22% e gruppi primari +18% solo in questa modalità; ventaglio al centro più ampio; culling fast-canvas con pad come radial.',
 'Export SVG con stesso path e testo ruotato (desktop + Android); PNG gratis dal renderer.',
 'Finestra incolla Android: azioni impilate a tutta larghezza, titolo e testi chiari IT/EN, avviso “nessuna opzione modifica o cancella i rami esistenti”. Desktop: pulsanti con titolo+descrizione impilati; anteprima localizzata EN.',
 'Semantica Alt chiarita e testata: Alt+frecce sposta su/giù tra fratelli; Alt premuto DURANTE il drag forza “sotto-ramo di…”.',
]:
    doc.add_paragraph(line, style='List Bullet')

doc.add_heading('Test (dopo ultima modifica)', 1)
for line in [
 'Nuovi unit test geometria Buzan: 4/4 verdi (salita, specchio sinistro, casi piatti/ripidi/minimi, cache).',
 'test:structure 51/57 — identico alla baseline preesistente (6 fail open-core noti).',
 'npm test: 1799/1824 pass, 25 fail — esattamente la baseline preesistente open-core, nessuno nuovo (conteggi stili/preset aggiornati: 12 stili, 14 preset).',
 'Locali Python: 6/6 OK. test:build: 1 failure + 13 errori, identico alla baseline.',
 'Playwright desktop workers=1 (drag-preview, branch-geometry, paste-studio): 55 pass, 3 fail top-bar non correlati ai rami (#nm6-plan-button). Android (mobile-polish, linked-views): 10/10 pass.',
 'Cattura fotografica: 46 prima + 47 round1 + 47 round2 + 49 dopo = 189 foto, 0 console.error/pageerror in ogni fase.',
 'Stress: Alt+frecce ×40 (39→39 nodi, ID unici), drag ripetuti ×12 (39/39), incolla 105 nodi (39→144, ID unici, posizioni finite), undo incolla 144→39, undo/redo dopo stress ok.',
]:
    doc.add_paragraph(line, style='List Bullet')

doc.add_heading('Progressione in 3 round (stessa inquadratura)', 1)
for name in ['desktop-light-it-buzan-full', 'desktop-light-it-buzan-closeup']:
    doc.add_heading(CAPTIONS.get(name, name), 2)
    table = doc.add_table(rows=2, cols=4); table.alignment = WD_TABLE_ALIGNMENT.CENTER
    for i, phase in enumerate(['before', 'round1', 'round2', 'after']):
        label = {'before':'PRIMA','round1':'ROUND 1','round2':'ROUND 2','after':'DOPO'}[phase]
        c = table.rows[0].cells[i]; c.text = label
        for r in c.paragraphs[0].runs: r.bold = True
        c.paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.CENTER
        img = AUDIT / phase / f'{name}.png'
        if img.exists():
            table.rows[1].cells[i].paragraphs[0].add_run().add_picture(thumb(img, 620), width=Cm(6.6))

doc.add_heading('Tutte le coppie prima / dopo', 1)
before = sorted((AUDIT / 'before').glob('*.png'))
after_names = {p.name for p in (AUDIT / 'after').glob('*.png')}
pairs = [p for p in before if p.name in after_names]
for img in pairs:
    name = img.stem
    doc.add_heading(CAPTIONS.get(name, name.replace('-', ' ')), 2)
    table = doc.add_table(rows=2, cols=2); table.alignment = WD_TABLE_ALIGNMENT.CENTER
    for i, (phase, label) in enumerate([('before', 'PRIMA'), ('after', 'DOPO')]):
        c = table.rows[0].cells[i]; c.text = label
        for r in c.paragraphs[0].runs: r.bold = True
        c.paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.CENTER
        w = Cm(8.2) if 'android' in name else Cm(13.4)
        table.rows[1].cells[i].paragraphs[0].add_run().add_picture(
            thumb(AUDIT / phase / img.name, 900), width=w)
only_after = sorted(after_names - {p.name for p in before})
if only_after:
    doc.add_heading('Solo DOPO (nuove coperture)', 1)
    for fn in only_after:
        doc.add_heading(fn[:-4].replace('-', ' '), 2)
        doc.add_picture(thumb(AUDIT / 'after' / fn, 900), width=Cm(16))

doc.add_heading('Residui onesti', 1)
for line in [
 'Badge +/− e maniglie restano orizzontali sul ramo inclinato (scelta di leggibilità, da valutare).',
 'Testi multi-riga, con icone o forme nodo restano orizzontali: la curva si appiattisce sotto di loro.',
 'Hit-area resta il rettangolo del nodo: cliccare la punta del ramo fuori dal box non seleziona.',
 'Suite open-core resta rossa per cause preesistenti (25 fail noti): maschera regressioni, va triata.',
 'Nessuna prova su device Android fisico né build native EXE/DMG/APK in questa missione.',
]:
    doc.add_paragraph(line, style='List Bullet')

doc.save(OUT)
print('saved', OUT, 'pairs', len(pairs), 'only_after', len(only_after))
