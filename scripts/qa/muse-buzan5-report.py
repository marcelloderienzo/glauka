#!/usr/bin/env python3
"""Buzan5: 10k trials, long-text hybrid, images, drag chains. DOCX with embedded photos."""
import json, pathlib
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.section import WD_ORIENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[2]
AUDIT = ROOT / 'docs/qa/muse-buzan5-audit'
MEDIA = pathlib.Path.home() / 'workspace/user/media_library/image'
OUT = pathlib.Path.home() / 'workspace/glauka-audit/glauka-buzan-10mila-prove-prima-dopo.docx'
TMP = pathlib.Path('/tmp/buzan5-report'); TMP.mkdir(exist_ok=True)

def thumb(src, width=1400):
    src = pathlib.Path(src)
    im = Image.open(src).convert('RGB')
    if im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    dst = TMP / (src.parent.name + '-' + src.stem + '.jpg')
    im.save(dst, quality=82)
    return dst

def load(name):
    return json.loads((AUDIT / name).read_text())

harness_d = load('harness-desktop.json')
harness_a = load('harness-android.json')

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

h('Glauka Buzan — 10.000 prove, testo lungo, immagini, agganci')
para('Missione: in mappa ricca italiana il testo troppo lungo restava orizzontale scollegato dal ramo. '
     'Decisione presa fotografando le alternative; poi harness deterministico con conteggio reale su desktop e Android, '
     'immagini di ogni formato, drag di un ramo sopra un altro e catene agganciate uno dopo l’altro.', size=12)

h('Decisione testo lungo: ibrido')
for line in [
    'Alternativa A — ramo si allunga sempre: bella per frasi medie, ma con testi lunghi i rami diventano nastri interminabili, la mappa si sbilancia e le etichette si incrociano (larghezza massima misurata 453px nella mappa di prova).',
    'Alternativa B — a capo automatico stretto: mappa compatta ma blocchi di 3-4 righe, parole spezzate dal ramo, effetto “cartellino” lontano da iMindMap.',
    'Alternativa C — IBRIDO (scelta): il ramo si allunga con le parole fino a un cap generoso (400px livello 1, 340px livelli profondi), poi va a capo e OGNI riga segue la curva glifo per glifo: la riga inferiore poggia 2,2px sopra il nastro, le superiori si impilano su curve parallele ancorate alla punta. Mai testo orizzontale scollegato, anche in editing, export SVG/PNG, Android, entrambi i lati.',
]:
    doc.add_paragraph(line, style='List Bullet')

pair('Il bug: mappa ricca italiana, testo lungo',
     AUDIT/'before/desktop-richLong-full.png', AUDIT/'after/desktop-richLong-full.png',
     'PRIMA: blocchi orizzontali, ramo vuoto sotto', 'DOPO (ibrido): ogni riga sulla curva del ramo')
pair('Alternativa A vs Alternativa B',
     AUDIT/'alt-extend/desktop-richLong-full.png', AUDIT/'alt-wrap/desktop-richLong-full.png',
     'A: allunga sempre (rami interminabili)', 'B: a capo stretto (blocchi/cartellini)')
single('Zoom testo lungo DOPO', AUDIT/'after/desktop-richLong-zoom.png',
       'Righe impilate su curve parallele, ancorate alla giunzione')
pair('Immagini: orizzontali, verticali, quadrate, larghe, su L1 e foglie',
     AUDIT/'before/desktop-images-full.png', AUDIT/'after/desktop-images-full.png',
     'PRIMA', 'DOPO: layout senza overlap etichette (misurato); le immagini grandi restano sopra il proprio ramo')
pair('Agganciare due rami uno dopo l’altro (catena)',
     AUDIT/'after/desktop-drag-before.png', AUDIT/'after/desktop-drag-chain.png',
     'Prima: Alfa, Beta, Gamma, Delta separati', 'Dopo: Beta sotto Alfa uno, Gamma sotto Beta uno, Delta sotto Gamma uno')
single('Undo dopo la catena', AUDIT/'after/desktop-drag-undo.png',
       'Un Ctrl+Z annulla esattamente l’ultimo aggancio')
pair('Android: mappa ricca e immagini',
     AUDIT/'after/android-richLong-full.png', AUDIT/'after/android-images-full.png',
     'Android testo lungo ibrido', 'Android immagini', width=3.4)
pair('Tema scuro e classica invariata',
     AUDIT/'after/desktop-dark-richLong-full.png', AUDIT/'after/desktop-classic-full.png',
     'Buzan tema scuro', 'Classica: screenshot byte-identico PRIMA/DOPO (cmp)')
pair('Riferimenti iMindMap di Marcello',
     MEDIA/'image-a340ba4b.png', MEDIA/'image-c2d87231.png',
     'Riferimento: parole sulla curva', 'Riferimento: figli con etichetta sulla linea')

h('Conteggio reale delle prove (harness deterministico, seed 20261231)')
para(f"Desktop: {harness_d['total']} casi eseguiti, {len(harness_d['failures'])} fallimenti, "
     f"{len(harness_d['pageErrors'])} errori pagina/console. "
     f"Android: {harness_a['total']} casi, {len(harness_a['failures'])} fallimenti, "
     f"{len(harness_a['pageErrors'])} errori. Totale piattaforma: {harness_d['total']+harness_a['total']} esecuzioni.")
labels = [
    ('geometria_curve', 'Geometria curve (dir/livello/span/dy/testo/scala, giunzione esatta, gap 2,2px, taper, kink)'),
    ('testo_lungo_wrap', 'Testo lungo 1-300 caratteri, parole lunghe, emoji, RTL, simboli: cap ibrido rispettato'),
    ('layout_alberi', 'Alberi casuali (profondità/ampiezza/testi lunghi): posizioni finite, ID unici, overlap etichette'),
    ('immagini', 'Immagini agganciate 40-360px su centro/L1/foglie: layout e rimozione'),
    ('drag_agganci', 'Drag/reparent ramo su ramo, riordino, catene, su discendente/centro: niente cicli'),
    ('undo', 'Undo esatto (serializzazione identica)'),
    ('redo', 'Redo dopo undo'),
    ('paste_massivo', 'Incolla/import massivo con conteggio nodi esatto'),
    ('collapse_expand', 'Collapse/expand rami'),
    ('alt_riordino', 'Riordino fratelli tipo Alt+frecce'),
    ('zoom_pan', 'Zoom/pan camera finiti'),
]
t = doc.add_table(rows=1, cols=3); t.style = 'Light Grid Accent 1'
for i, txt in enumerate(['Categoria', 'Casi desktop', 'Casi Android']):
    t.rows[0].cells[i].paragraphs[0].add_run(txt).bold = True
for key, label in labels:
    row = t.add_row().cells
    row[0].text = label
    row[1].text = str(harness_d['counts'].get(key, 0))
    row[2].text = str(harness_a['counts'].get(key, 0))
row = t.add_row().cells
row[0].paragraphs[0].add_run('TOTALE').bold = True
row[1].paragraphs[0].add_run(str(harness_d['total'])).bold = True
row[2].paragraphs[0].add_run(str(harness_a['total'])).bold = True
para(f"Overlap etichette nei layout casuali: {harness_d['counts'].get('layout_overlap_cases',0)} casi su "
     f"{harness_d['counts'].get('layout_alberi',0)} (desktop), "
     f"{harness_a['counts'].get('layout_overlap_cases',0)} su {harness_a['counts'].get('layout_alberi',0)} (Android).")

h('Bug trovati dalle prove e corretti')
for line in [
    'Testo multi-riga orizzontale: il renderer escludeva le etichette con più di una riga dal disegno sulla curva. Ora ogni riga è disegnata glifo per glifo su curve parallele (canvas, export SVG, desktop e Android).',
    'Cache misure senza stile: cambiando stile (o modalità testo lungo) le misure vecchie venivano riusate, quindi il wrap non si aggiornava. La firma della cache ora include branchStyle.',
    'Dolcezza: tangente di partenza ridotta (cap 0,52/0,42 rad) e punto di controllo più lungo: niente kink nelle geometrie realistiche dell’harness (prima 223 casi estremi oltre 6°/campione, ora 0).',
    'Export SVG multi-riga: stessa esclusione del canvas, corretta con ancoraggio identico.',
]:
    doc.add_paragraph(line, style='List Bullet')

h('Gate')
for line in [
    'Unit geometria Buzan: 10/10 (nuovo test ibrido/multi-riga/cache).',
    'npm test: 1805/1830 (25 fallimenti open-core preesistenti, nessuno nuovo).',
    'test:structure: 51/57 = baseline. Locali Python interfaccia: 6/6.',
    'Playwright branch-geometry + graphics: vedi report di missione.',
    'Foto: 40 scatti (before/alt-extend/alt-wrap/after × 10), 0 errori console/pagina; classica byte-identica (cmp).',
    'Radiale resta rimossa dalle scelte con rendering legacy; compatibilità formati/ID/undo intatta.',
]:
    doc.add_paragraph(line, style='List Bullet')

h('Residui onesti')
for line in [
    'Immagini molto grandi agganciate sopra un nodo coprono ancora parte del proprio ramo/etichetta e dei rami vicini: il layout evita overlap tra etichette, ma il posizionamento immagine resta quello scelto dall’utente (offset sopra il nodo).',
    'Badge +/− ancora visibile sulla giunzione; etichette con icone/formattazione mista non per-glifo.',
    'Nei sottoalberi altissimi alcuni rami restano più diagonali che nei riferimenti iMindMap.',
    'Nessuna prova su Android fisico né build native; graphify CLI non sul PATH in questa VM.',
]:
    doc.add_paragraph(line, style='List Bullet')

doc.save(OUT)
print('saved', OUT)
