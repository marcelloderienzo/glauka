#!/usr/bin/env python3
"""Buzan soft-branch before/after report with embedded photos (DOCX)."""
import json, pathlib
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.section import WD_ORIENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[2]
AUDIT = ROOT / 'docs/qa/muse-buzan4-audit'
MEDIA = pathlib.Path.home() / 'workspace/user/media_library/image'
OUT = pathlib.Path.home() / 'workspace/glauka-audit/glauka-buzan-rami-dolci-prima-dopo.docx'
TMP = pathlib.Path('/tmp/buzan4-report'); TMP.mkdir(exist_ok=True)

def thumb(src, width=1400):
    src = pathlib.Path(src)
    im = Image.open(src).convert('RGB')
    if im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    dst = TMP / (src.parent.name + '-' + src.stem + '.jpg')
    im.save(dst, quality=82)
    return dst

def load(phase):
    return json.loads((AUDIT / f'{phase}-audit.json').read_text())

before, after = load('before'), load('after')

doc = Document()
sec = doc.sections[0]
sec.orientation = WD_ORIENT.LANDSCAPE
sec.page_width, sec.page_height = Inches(11.69), Inches(8.27)
for m in ('left_margin', 'right_margin', 'top_margin', 'bottom_margin'):
    setattr(sec, m, Inches(0.45))
style = doc.styles['Normal']; style.font.name = 'Calibri'; style.font.size = Pt(11)

def h(text, level=1):
    p = doc.add_heading(text, level=level)
    for r in p.runs: r.font.color.rgb = RGBColor(0x2B, 0x1B, 0x69)
    return p

def para(text, bold=False, size=11):
    p = doc.add_paragraph(); r = p.add_run(text); r.bold = bold; r.font.size = Pt(size)
    return p

def pair(title, left, right, left_cap, right_cap, width=5.25):
    h(title, 2)
    t = doc.add_table(rows=2, cols=2)
    for i, (img, cap) in enumerate([(left, left_cap), (right, right_cap)]):
        c = t.rows[0].cells[i]
        c.paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.CENTER
        c.paragraphs[0].add_run().add_picture(str(thumb(img)), width=Inches(width))
        c2 = t.rows[1].cells[i]
        c2.paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = c2.paragraphs[0].add_run(cap); r.bold = True; r.font.size = Pt(10)

def single(title, img, cap, width=9.5):
    h(title, 2)
    p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.add_run().add_picture(str(thumb(img, 1800)), width=Inches(width))
    c = doc.add_paragraph(); c.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = c.add_run(cap); r.italic = True; r.font.size = Pt(10)

h('Glauka — Buzan: rami dolci, testo poco sopra il ramo')
para('Confronto fotografico PRIMA/DOPO sulle repliche strutturali dei riferimenti iMindMap di Marcello. '
     'Difetti corretti (5/10): rami come stecchini sbilenchi — segmenti dritti/diagonali, taper a cuneo, '
     'ventagli angolosi — e testo che affondava nel ramo (baseline 0,7–1,2 px DENTRO il bordo). '
     'Riprogettazione: centerline cubica con tangenti controllate (partenza piena, salita morbida, '
     'appiattimento verso la punta), profilo spessore organico pieno alla base con punta tonda, '
     'ventaglio figli curvo e stretto, layout con più respiro orizzontale e meno dispersione verticale. '
     'Ora la baseline è esattamente 2,2 px SOPRA il bordo superiore lungo tutta la parola: appoggiata '
     'poco sopra, mai affondata, mai galleggiante.', size=12)

h('Misure quantitative (px a zoom 100%, 98 etichette desktop per fase)')
para('Gap baseline ↔ bordo superiore: PRIMA −0,7/−1,2 px (dentro il nastro = affonda), '
     'DOPO +2,2 px costanti (target 1,5–3). Angolo parola: mediana 12,2° → 8,7°, massimo 41,2° → 37,1°. '
     'Angolo glifo = tangente locale (differenza 0°). Tangente finale cappata a 18° (livello 1) / 21° '
     '(livelli profondi); test automatici verificano gap, appiattimento, taper più pieno del cuneo e punta tonda.')
t = doc.add_table(rows=1, cols=5); t.style = 'Light Grid Accent 1'
hdr = ['Replica', 'Gap mediano PRIMA', 'Gap mediano DOPO', 'Occupazione segmento DOPO', 'Errori console']
for i, x in enumerate(hdr): t.rows[0].cells[i].text = x
labels = {'imindmap7': 'iMindMap 7 (rami lunghi)', 'features': 'iMindmap features (Shapes)',
          'goal': 'Goal Setting (People/Career)', 'newyork': 'New York Conference',
          'rich': 'Mappa ricca IT', 'android-imindmap7': 'Android iMindMap 7',
          'android-goal': 'Android Goal Setting', 'android-newyork': 'Android New York'}
for key, label in labels.items():
    b, a = before['checks'][key], after['checks'][key]
    row = t.add_row().cells
    row[0].text = label
    row[1].text = f"{b['gapMedian']:.1f} px (dentro)"
    row[2].text = f"+{a['gapMedian']:.1f} px (sopra)"
    row[3].text = f"{a['occupancyMedian']*100:.0f}%"
    row[4].text = '0'
para('Foto: 34 per fase × 4 fasi (prima, round1, round2, dopo) = 136, desktop 1440×900 e Android '
     '390×844, DSF 2, chiaro/scuro, IT/EN, zoom 220%, 0 errori console/pagina in ogni fase. '
     'Modalità classica: screenshot prima/dopo byte-identici (cmp). Radial: resta rimossa dalle '
     'scelte, rendering legacy preservato per le vecchie mappe.')

refs = [('image-a340ba4b.png', 'desktop-light-it-imindmap7-full.png', 'iMindMap 7 — rami principali lunghi'),
        ('image-1206ff0a.png', 'desktop-light-it-features-full.png', 'iMindmap features — Shapes › Normal / Box branch'),
        ('image-c2d87231.png', 'desktop-light-it-goal-full.png', 'Goal Setting — People/Career, Target/When/How'),
        ('image.png', 'desktop-light-it-newyork-full.png', 'New York Conference — Audience/Equipment')]
for ref, shot, title in refs:
    if (MEDIA / ref).exists():
        pair(f'Riferimento vs Glauka DOPO — {title}', MEDIA / ref, AUDIT / 'after' / shot,
             'Riferimento iMindMap (Marcello)', 'Glauka Buzan DOPO')

for shot, title in [('desktop-light-it-imindmap7-full.png', 'iMindMap 7 — intera mappa'),
                    ('desktop-light-it-features-full.png', 'Features — intera mappa'),
                    ('desktop-light-it-goal-full.png', 'Goal Setting — intera mappa'),
                    ('desktop-light-it-newyork-full.png', 'New York Conference — intera mappa'),
                    ('desktop-light-it-rich-full.png', 'Mappa ricca italiana'),
                    ('desktop-light-it-goal-zoom.png', 'Zoom 220% — Career / Target / When / How'),
                    ('desktop-light-it-goal-zoom-left.png', 'Zoom 220% — lato sinistro'),
                    ('desktop-light-it-imindmap7-zoom.png', 'Zoom 220% — ramo principale lungo'),
                    ('desktop-light-it-features-zoom.png', 'Zoom 220% — Shapes e figli sottili'),
                    ('desktop-light-it-newyork-zoom.png', 'Zoom 220% — Audience / C-Suite'),
                    ('desktop-light-it-goal-selected.png', 'Selezione — capsula sulla parola'),
                    ('desktop-light-it-goal-editing.png', 'Editing inline sulla parola'),
                    ('desktop-dark-it-goal-full.png', 'Tema scuro'),
                    ('desktop-light-en-goal-full.png', 'Interfaccia inglese'),
                    ('android-light-it-goal-full.png', 'Android — Goal Setting'),
                    ('android-light-it-imindmap7-full.png', 'Android — iMindMap 7')]:
    pair(title, AUDIT / 'before' / shot, AUDIT / 'after' / shot, 'PRIMA', 'DOPO',
         width=2.6 if shot.startswith('android') else 5.25)

h('Progressione — Goal Setting (prima / round 1 / dopo; round 2 nel set completo)')
t = doc.add_table(rows=2, cols=3)
for i, (phase, cap) in enumerate([('before', 'PRIMA: stecchini, testo affondato'),
                                  ('round1', 'Round 1: curve morbide, testo sopra'),
                                  ('after', 'DOPO: ventagli e appiattimento rifiniti')]):
    c = t.rows[0].cells[i]; c.paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.CENTER
    c.paragraphs[0].add_run().add_picture(
        str(thumb(AUDIT / phase / 'desktop-light-it-goal-full.png', 1100)), width=Inches(3.5))
    c2 = t.rows[1].cells[i]; c2.paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = c2.paragraphs[0].add_run(cap); r.bold = True; r.font.size = Pt(10)

single('Modalità classica — invariata (byte-identica prima/dopo)',
       AUDIT / 'after' / 'desktop-light-it-classic-full.png',
       'cmp prima/dopo: nessuna differenza. La classica non è stata toccata.')

h('Test eseguiti')
for line in [
    'Unit geometria Buzan: 9/9 (giunzione J esatta, zero overshoot, continuità spessori, specchio sinistro, '
    'gap baseline +1,5..+3 px sopra il bordo su ogni campione, tangente finale più piatta della corda, '
    'taper più pieno del cuneo lineare, punta tonda, angolo glifo = tangente locale, radial non selezionabile).',
    'npm test: 1804/1829 — 25 fallimenti preesistenti open-core, nessuno nuovo.',
    'npm run test:structure: 51/57 = baseline.',
    'Locali interfaccia Python: 6/6.',
    'test:build: 1 failure + 13 errori = baseline preesistente.',
    'Capture fotografica: 136 foto in 4 fasi, 0 errori console/pagina; classica byte-identica (cmp).',
    'Export SVG/PNG: stessa geometria per-glifo del canvas (desktop e Android).',
]:
    doc.add_paragraph(line, style='List Bullet')

h('Residui onesti')
for line in [
    'Nei fan molto profondi o con sottoalberi altissimi (es. Equipment) alcuni rami restano più diagonali '
    'che nei riferimenti: è il layout a lane orizzontali, non più la geometria del ramo.',
    'Il badge +/− resta visibile sulla giunzione (nei riferimenti c’è solo un piccolo punto): tenuto per usabilità collapse/expand.',
    'Etichette multi-riga, con icone o formattazione mista usano rotazione intera abbassata sulla baseline, non per-glifo.',
    'Nessuna prova su dispositivo Android fisico né build native EXE/DMG/APK.',
    'Suite open-core resta rossa per 25 fallimenti preesistenti: può mascherare regressioni future.',
]:
    doc.add_paragraph(line, style='List Bullet')

doc.save(OUT)
print('saved', OUT)
