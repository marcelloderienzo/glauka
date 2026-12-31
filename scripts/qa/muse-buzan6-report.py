#!/usr/bin/env python3
"""Buzan6: testo estremo, zero collisioni. DOCX con foto incorporate (PDF via LibreOffice)."""
import json, pathlib
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.section import WD_ORIENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[2]
AUDIT = ROOT / 'docs/qa/muse-buzan6-audit'
OUT = pathlib.Path.home() / 'workspace/glauka-audit/glauka-buzan-testo-estremo-prima-dopo.docx'
TMP = pathlib.Path('/tmp/buzan6-report'); TMP.mkdir(exist_ok=True)

def thumb(src, width=1400):
    src = pathlib.Path(src)
    im = Image.open(src).convert('RGB')
    if im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    dst = TMP / (src.parent.name + '-' + src.stem + '.jpg')
    im.save(dst, quality=82)
    return dst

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
    p.add_run().add_picture(str(thumb(img)), width=Inches(width))
    p2 = doc.add_paragraph(); p2.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p2.add_run(cap); r.bold = True; r.font.size = Pt(10)

h('Glauka Buzan — testo estremo, nemmeno una lettera sopra un altro ramo')
para('Missione: con veramente tanto testo (non solo 300 caratteri) le scritte finivano sopra o sotto altri rami. '
     'Mappe estreme fotografate prima/dopo in 4 fasi (before, round1, round2, after; 124 foto), collisioni misurate '
     'a livello glifo contro nastri, etichette, immagini e centro: da centinaia a zero, desktop e Android.', size=12)

h('Diagnosi e correzione')
for line in [
    'Causa: la curva Buzan continuava a salire/scendere sotto tutto il blocco di testo, trascinando le righe fuori dalla lane riservata dal layout, in diagonale attraverso rami e scritte vicine. L’offset immagine di default copriva le etichette multilinea.',
    'Geometria: il ramo completa il viaggio verticale nel varco prima della colonna dell’etichetta (easing quintico, niente gomito), poi corre quasi piatto sotto le parole fino alla giunzione. Baseline sempre 2,2px sopra il nastro, giunzioni esatte.',
    'Paragrafi leggibili: righe multilinea allineate al bordo di lettura; parola singola ancorata alla punta; capsula di selezione sull’intero blocco.',
    'Testo estremo: cap ibrido adattivo (~400px fino a ~500 caratteri, fino a 760/640px oltre): un ramo da 2000 caratteri resta ~20–29 righe riservate. Mai troncamento; parola da 140 caratteri senza spazi si spezza a capo senza overflow.',
    'Immagini agganciate: collocazione effettiva sempre sopra o sotto l’intero blocco etichetta (offset salvato intatto); layout e separazione riservano l’impronta reale, i vicini si spostano. Se la foto del padre sporge oltre la giunzione, il ramo dei figli corre piatto sotto la foto e poi si piega.',
    'Colonna fratelli uniforme e varchi Buzan più generosi: il ventaglio nel varco è morbido e le lane multilinea respirano.',
]:
    doc.add_paragraph(line, style='List Bullet')

h('Collisioni misurate prima → dopo (glifi vs nastri/etichette/immagini/centro)')
rows = [
    ('Mappa ricca italiana (150–620 char/ramo)', '910', '455', '0'),
    ('Singolo ramo 1650 caratteri', '1639', '1269', '0'),
    ('Tutti i rami 300–800 caratteri', '1622', '612', '0'),
    ('Parola 140 caratteri senza spazi', '0', '—', '0'),
    ('Immagini piccole/grandi/verticali + testo lungo', '886', '745', '0'),
    ('Dopo drag mouse / reparent', '1028 / 1047', '—', '0 / 0'),
]
t = doc.add_table(rows=1, cols=4); t.style = 'Light Grid Accent 1'
for i, txt in enumerate(['Mappa', 'Desktop prima', 'Android prima', 'Dopo (entrambe)']):
    c = t.rows[0].cells[i]; r = c.paragraphs[0].add_run(txt); r.bold = True
for row in rows:
    cells = t.add_row().cells
    for i, txt in enumerate(row):
        cells[i].paragraphs[0].add_run(txt)

pair('Mappa ricca italiana con tanto testo (150–620 caratteri per ramo)',
     AUDIT/'before/desktop-rich-full.png', AUDIT/'after/desktop-rich-full.png',
     'PRIMA: 910 collisioni, righe sopra/sotto altri rami', 'DOPO: 0 collisioni, ogni blocco nella sua lane')
pair('Zoom mappa ricca',
     AUDIT/'before/desktop-rich-zoom.png', AUDIT/'after/desktop-rich-zoom.png',
     'PRIMA (zoom)', 'DOPO (zoom): paragrafi allineati, ramo piatto sotto le parole')
pair('Un solo ramo lunghissimo (1650 caratteri) e vicini corti',
     AUDIT/'before/desktop-single-full.png', AUDIT/'after/desktop-single-full.png',
     'PRIMA: 1639 collisioni', 'DOPO: 0 collisioni, vicini spostati')
pair('Tutti i rami lunghi (300–800 caratteri)',
     AUDIT/'before/desktop-allLong-full.png', AUDIT/'after/desktop-allLong-full.png',
     'PRIMA: 1622 collisioni', 'DOPO: 0 collisioni')
pair('Parola singola 140 caratteri senza spazi',
     AUDIT/'before/desktop-word-full.png', AUDIT/'after/desktop-word-full.png',
     'PRIMA', 'DOPO: si spezza a capo senza overflow')
pair('Immagini agganciate a rami con tanto testo',
     AUDIT/'before/desktop-images-full.png', AUDIT/'after/desktop-images-full.png',
     'PRIMA: 886 collisioni (586 contro la propria foto)', 'DOPO: 0, le foto spostano rami e fratelli')
pair('Zoom immagini',
     AUDIT/'before/desktop-images-zoom.png', AUDIT/'after/desktop-images-zoom.png',
     'PRIMA (zoom)', 'DOPO (zoom): foto sopra/sotto l’intero blocco')
pair('Click ed evidenziazione su ramo lungo',
     AUDIT/'after/desktop-select-before.png', AUDIT/'after/desktop-select-click.png',
     'Prima del click', 'Dopo: selezione esatta, capsula sull’intero blocco')
pair('Spostamento ramo lungo con foto: preview e rilascio',
     AUDIT/'after/desktop-drag-preview.png', AUDIT/'after/desktop-drag-after-mouse.png',
     'Durante il drag (ghost in mano)', 'Dopo il rilascio: 0 collisioni')
pair('Reparent e undo',
     AUDIT/'after/desktop-drag-reparented.png', AUDIT/'after/desktop-drag-undo.png',
     'Blocco grande agganciato altrove: 0 collisioni', 'Undo ripristina il padre')
pair('Android: ricca e singolo ramo',
     AUDIT/'after/android-rich-full.png', AUDIT/'after/android-single-full.png',
     'Android mappa ricca: 0 collisioni', 'Android singolo estremo: 0 collisioni', width=3.4)
pair('Android immagini e tema scuro desktop',
     AUDIT/'after/android-images-full.png', AUDIT/'after/desktop-dark-rich-full.png',
     'Android immagini + testo lungo', 'Desktop tema scuro', width=4.2)
pair('Inglese e classica invariata',
     AUDIT/'after/desktop-en-rich-full.png', AUDIT/'after/desktop-classic-full.png',
     'Buzan EN mappa ricca', 'Classica: screenshot byte-identico PRIMA/DOPO (cmp)')

h('Prove eseguite davvero')
for line in [
    'Harness deterministico: 220/220 casi, 0 collisioni (110 desktop + 110 Android): singolo estremo 300–2000 caratteri ×2 lati, alberi casuali tutto-lungo, parola senza spazi 60–300, immagini+testo con offset casuali, reparent blocchi grandi con foto + undo esatto su struttura completa, click reale di selezione. Invarianti: giunzioni esatte, gap 2,2px, angolo zona-etichetta ≤0,12 rad.',
    'Foto: 124 (31 per fase × before/round1/round2/after), desktop 1440×900, Android 390×844, chiaro/scuro, IT/EN, zoom, selezione, drag preview/hover/after, reparent, undo.',
    'npm test: 1809/1834 pass, 25 fail preesistenti (baseline 1805/1830 + 4 nuovi test Buzan verdi). test:structure 51/57 come baseline.',
    'Playwright branch+graphics: 121 pass, 19 fail nelle famiglie già note (top-bar, stroke SVG simple/xmind8, spessore rami, floating island), nessuna Buzan; classica byte-identica in foto.',
]:
    doc.add_paragraph(line, style='List Bullet')

h('Residui onesti')
for line in [
    'Durante il drag il ghost tenuto in mano si sovrappone agli altri; a rilascio/reparent le collisioni tornano 0.',
    'Un nodo trascinato manualmente dall’utente sopra altri può ancora collidere (scelta utente).',
    'Trascinare verticalmente una foto agganciata attraverso l’etichetta la fa agganciare sopra/sotto il blocco (offset salvato intatto); drag interattivo foto non testato.',
    'Etichette con stili/highlight multilinea usano il percorso ruotato centrato sul blocco: non incluse nelle mappe estreme misurate. Marker/badge non misurati.',
    'Con lane enormi il segmento nel varco resta una S ripida; l’etichetta però è piatta e pulita. Su Android i varchi più larghi allargano la mappa.',
    'CLI graphify assente nell’ambiente: graphify update non eseguito.',
]:
    doc.add_paragraph(line, style='List Bullet')

doc.save(OUT)
print('saved', OUT)
