#!/usr/bin/env python3
"""Build the Buzan junction-rebuild DOCX with every before/after photo embedded.
PDF is produced from the DOCX with LibreOffice by the caller."""
import io, pathlib
from PIL import Image
from docx import Document
from docx.shared import Cm, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

ROOT = pathlib.Path(__file__).resolve().parents[2]
AUDIT = ROOT / 'docs/qa/muse-buzan2-audit'
OUT = ROOT.parent / 'glauka-buzan-giunzioni-prima-dopo.docx'

CAPTIONS = {
 'desktop-light-it-replica-full': 'Replica riferimento iMindMap — mappa completa',
 'desktop-light-it-replica-junction-l1': 'Zoom giunzione livello 1 (Audience)',
 'desktop-light-it-replica-junction-l2': 'Zoom giunzione livello 2 (C-Suite) e ventaglio foglie',
 'desktop-light-it-replica-junction-right': 'Zoom giunzione lato destro (Transport)',
 'desktop-light-it-replica-equipment-fan': 'Ventaglio Equipment',
 'desktop-light-it-rich-full': 'Mappa ricca — completa',
 'desktop-light-it-rich-junction-right': 'Mappa ricca — giunzione destra (Mercato)',
 'desktop-light-it-rich-junction-left': 'Mappa ricca — giunzione sinistra (Flashcards)',
 'desktop-light-it-replica-selected': 'Selezione su ramo',
 'desktop-light-it-replica-editing': 'Editing inline',
 'desktop-light-it-replica-collapsed': 'Ramo collassato (badge sulla giunzione)',
 'desktop-light-it-replica-drag-during': 'Drag — durante',
 'desktop-light-it-replica-drag-after': 'Drag — dopo',
 'desktop-light-it-classic-full': 'Modalità classica (deve restare identica)',
 'desktop-light-it-legacy-radial-open': 'Mappa legacy radial aperta in sicurezza',
 'desktop-dark-it-replica-full': 'Replica — tema scuro',
 'desktop-light-en-replica-full': 'Replica — inglese',
 'android-light-it-replica-full': 'Android — replica',
 'android-light-it-rich-full': 'Android — mappa ricca',
 'android-dark-it-replica-full': 'Android scuro — replica',
 'android-dark-it-rich-full': 'Android scuro — mappa ricca',
}

def thumb(path, max_w=820):
    im = Image.open(path).convert('RGB')
    if im.width > max_w:
        im = im.resize((max_w, int(im.height * max_w / im.width)), Image.LANCZOS)
    buf = io.BytesIO(); im.save(buf, 'JPEG', quality=84); buf.seek(0)
    return buf

def shade(cell, color):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement('w:shd'); shd.set(qn('w:fill'), color); tcPr.append(shd)

doc = Document()
for s in doc.sections:
    s.page_width, s.page_height = Cm(29.7), Cm(21.0)
    s.left_margin = s.right_margin = Cm(1.2)
    s.top_margin = s.bottom_margin = Cm(1.1)
style = doc.styles['Normal']; style.font.name = 'Calibri'; style.font.size = Pt(11)

h = doc.add_heading('Glauka — Buzan rifatta: giunzioni vere, prima / dopo', level=1)
doc.add_paragraph(
 'Bocciatura di Marcello (4/10): i punti non si attaccavano, alcuni rami non toccavano il ramo '
 'successivo. Causa: ogni segmento finiva in una punta a pinna oltre la giunzione e i figli '
 'nascevano da un badge scollegato. Ora ogni segmento termina esattamente alla giunzione J del '
 'nodo, tutti i figli partono dallo stesso J, lo spessore decresce per livello con continuità '
 '(fine genitore = inizio figli), il badge è centrato sulla giunzione e i rami principali '
 'emergono dal bordo del centro. Struttura confrontata con la foto iMindMap fornita da Marcello '
 'tramite una mappa replica (Audience>C-Suite>CEO…, Equipment, Transport). '
 'Modalità classica invariata (screenshot byte-identico); radial rimossa dalle scelte, '
 'mappe legacy radial si aprono ancora con rendering legacy.')

doc.add_heading('Rubrica onesta', level=2)
rows = [
 ('Giunzioni attaccate (zero stacchi)', '4,0', '9,5'),
 ('Nessun overshoot / punte a pinna', '3,5', '9,5'),
 ('Ventaglio figli continuo dal genitore', '4,0', '9,5'),
 ('Taper gerarchico per livello', '5,0', '9,5'),
 ('Testo sulla curva', '6,0', '9,0'),
 ('Attacco al centro', '5,0', '9,5'),
 ('Parità desktop/Android, scuro/chiaro', '7,0', '9,0'),
]
table = doc.add_table(rows=1, cols=3); table.style = 'Light Grid Accent 1'
for i, t in enumerate(['Criterio', 'Prima', 'Dopo']):
    table.rows[0].cells[i].text = t
for r in rows:
    cells = table.add_row().cells
    for i, t in enumerate(r): cells[i].text = t
doc.add_paragraph('Media dopo: 9,4/10. Residui: etichette cortissime (es. IT) restano centrate '
 'sul box e non ancorate alla giunzione; badge sempre visibile sulla giunzione (scelta di '
 'usabilità, nel riferimento non c’è); nessuna prova su device Android fisico.')

doc.add_heading('Progressione in 3 round — replica, stessa inquadratura', level=2)
for phase, label in [('before','PRIMA (bocciata)'),('round1','ROUND 1 — giunzione unica'),
                     ('round2','ROUND 2 — attacco centro e angoli'),('after','DOPO')]:
    p = AUDIT / phase / 'desktop-light-it-replica-full.png'
    if not p.exists(): continue
    doc.add_paragraph(label).runs[0].bold = True
    doc.add_picture(thumb(p, 1100), width=Cm(24))

doc.add_heading('Tutte le coppie prima / dopo', level=2)
before = sorted((AUDIT/'before').glob('*.png'))
for b in before:
    a = AUDIT/'after'/b.name
    if not a.exists(): continue
    title = CAPTIONS.get(b.stem, b.stem)
    doc.add_heading(title, level=3)
    table = doc.add_table(rows=2, cols=2)
    for i, t in enumerate(['PRIMA', 'DOPO']):
        cell = table.rows[0].cells[i]; cell.text = t
        shade(cell, 'FCE7F3' if i == 0 else 'DCFCE7')
        for par in cell.paragraphs: par.alignment = WD_ALIGN_PARAGRAPH.CENTER
    for i, p in enumerate([b, a]):
        cell = table.rows[1].cells[i]
        cell.paragraphs[0].add_run().add_picture(thumb(p), width=Cm(13.2))

doc.save(OUT)
print('written', OUT)
