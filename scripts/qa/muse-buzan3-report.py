#!/usr/bin/env python3
"""Buzan text-on-branch before/after report with embedded photos (DOCX)."""
import json, pathlib
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.section import WD_ORIENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[2]
AUDIT = ROOT / 'docs/qa/muse-buzan3-audit'
MEDIA = pathlib.Path.home() / 'workspace/user/media_library/image'
OUT = pathlib.Path.home() / 'workspace/glauka-audit/glauka-buzan-scritte-sul-ramo-prima-dopo.docx'
TMP = pathlib.Path('/tmp/buzan3-report'); TMP.mkdir(exist_ok=True)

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

h('Glauka — Buzan: le parole poggiano sul ramo')
para('Confronto fotografico PRIMA/DOPO sulle repliche strutturali dei riferimenti iMindMap di Marcello. '
     'Difetto corretto: le etichette galleggiavano sopra i rami (baseline staccata dal nastro). '
     'Ora la baseline del testo è il bordo superiore del nastro stesso, glifo per glifo lungo la curva, '
     'come in iMindMap: la parola è scritta sul ramo, la punta finisce appena oltre la parola e la '
     'giunzione J è subito dopo.', size=12)

h('Misure quantitative (gap baseline ↔ bordo del ramo, px a zoom 100%)')
para('PRIMA: gap mediano positivo = parola staccata sopra il ramo. DOPO: gap negativo = baseline '
     'appoggiata 0,7–1,2 px dentro il bordo superiore (descendenti a contatto col nastro), '
     'entro il target 0–2 px. Angolo glifo = tangente locale della curva (differenza 0° per costruzione, '
     'verificata da test automatici).')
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
    row[1].text = f"+{b['gapAbsMedian']:.1f} px (max {b['gapMax']:.0f})"
    row[2].text = f"{a['gapMedian']:.1f} px"
    row[3].text = f"{a['occupancyMedian']*100:.0f}%"
    row[4].text = '0'
para('Foto: 34 per fase × 4 fasi (prima, round1, round2, dopo) = 136, desktop 1440×900 e Android '
     '390×844, DSF 2, chiaro/scuro, IT/EN, 0 errori console/pagina in ogni fase. '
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

h('Progressione in 3 round — Goal Setting')
t = doc.add_table(rows=2, cols=3)
for i, (phase, cap) in enumerate([('before', 'PRIMA: parole galleggianti'),
                                  ('round1', 'Round 1: baseline sul nastro'),
                                  ('after', 'DOPO: angoli/gap rifiniti')]):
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
    'Unit geometria Buzan: 8/8 (giunzione J esatta, zero overshoot, continuità spessori, specchio sinistro, '
    'gap baseline-bordo ≤2 px su ogni campione, angolo glifo = tangente locale, punta appena oltre la parola, radial non selezionabile).',
    'npm test: 1803/1828 — 25 fallimenti preesistenti open-core, nessuno nuovo.',
    'npm run test:structure: 51/57 = baseline.',
    'Locali interfaccia Python: 6/6.',
    'test:build: 1 failure + 13 errori = baseline preesistente.',
    'Capture fotografica: 136 foto, 0 errori console/pagina.',
    'Export SVG: testo per-glifo sulla stessa baseline del canvas (desktop e Android); PNG dal renderer.',
]:
    doc.add_paragraph(line, style='List Bullet')

h('Residui onesti')
for line in [
    'Il badge +/− resta visibile sulla giunzione (nei riferimenti c’è solo un piccolo punto): tenuto per usabilità collapse/expand.',
    'Etichette multi-riga, con icone o formattazione mista usano rotazione intera abbassata sulla baseline, non per-glifo.',
    'Nei fan molto profondi le etichette restano più diagonali che nei riferimenti (layout a lane orizzontali).',
    'Nessuna prova su dispositivo Android fisico né build native EXE/DMG/APK.',
    'Suite open-core resta rossa per 25 fallimenti preesistenti: può mascherare regressioni future.',
]:
    doc.add_paragraph(line, style='List Bullet')

doc.save(OUT)
print('saved', OUT)
