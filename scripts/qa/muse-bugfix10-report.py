#!/usr/bin/env python3
"""Bugfix10 report: shared text, -> gap, re-expand, Buzan compactness."""
import pathlib
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.section import WD_ORIENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from PIL import Image
ROOT = pathlib.Path(__file__).resolve().parents[2]
QA = ROOT / 'docs/qa/muse-bugfix10-audit'
OUT = pathlib.Path.home() / 'workspace/glauka-audit/glauka-bugfix10-prima-dopo.docx'
TMP = pathlib.Path('/tmp/bugfix10-report'); TMP.mkdir(exist_ok=True)
def thumb(src, width=1300):
    src = pathlib.Path(src); im = Image.open(src).convert('RGB')
    if im.width > width: im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    dst = TMP / (src.parent.name + '-' + src.stem + '.jpg'); im.save(dst, quality=82); return dst
doc = Document(); sec = doc.sections[0]
sec.orientation = WD_ORIENT.LANDSCAPE; sec.page_width, sec.page_height = Inches(11.69), Inches(8.27)
for m in ('left_margin','right_margin','top_margin','bottom_margin'): setattr(sec, m, Inches(0.45))
st = doc.styles['Normal']; st.font.name = 'Calibri'; st.font.size = Pt(11)
def h(t, l=1):
    p = doc.add_heading(t, level=l)
    for r in p.runs: r.font.color.rgb = RGBColor(0x2B, 0x1B, 0x69)
    return p
def para(t, bold=False, size=11):
    p = doc.add_paragraph(); r = p.add_run(t); r.bold = bold; r.font.size = Pt(size); return p
def bullets(items):
    for it in items: doc.add_paragraph(it, style='List Bullet')
def pair(title, name, note=''):
    h(title, 2)
    if note: para(note)
    t = doc.add_table(rows=2, cols=2)
    for i, phase in enumerate(['before', 'after']):
        img = QA / phase / (name + '.png')
        c = t.rows[0].cells[i]; c.paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.CENTER
        if img.exists(): c.paragraphs[0].add_run().add_picture(str(thumb(img)), width=Inches(5.25))
        c2 = t.rows[1].cells[i]; c2.paragraphs[0].alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = c2.paragraphs[0].add_run('PRIMA' if phase == 'before' else 'DOPO'); r.bold = True; r.font.size = Pt(10)
def single(title, phase, name, note=''):
    h(title, 2)
    if note: para(note)
    p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.add_run().add_picture(str(thumb(QA / phase / (name + '.png'))), width=Inches(8.5))

h('Glauka — bug dalle foto di Marcello (1 gennaio 2027, 13:23) + Buzan compatta')
para('Tre bug dichiarati, una sola famiglia di cause, più la compattezza Buzan. '
     'Ogni foto DOPO è stata aperta e ispezionata; ogni riespansione è stata provata con click/tocco veri.', bold=True)

h('1) Testo condiviso destra/sinistra tutto a sinistra')
para('Causa radice: quando un sottoalbero è alto, la distribuzione lo divide tra destra e sinistra e '
     'l’antenato comune viene disegnato due volte (due “viste”, stesso nodo logico). La geometria del testo '
     'Buzan era salvata con chiave = id logico: la vista sinistra sovrascriveva quella destra. Risultato: '
     'a sinistra due testi sovrapposti illeggibili, a destra ramo spesso senza testo — esattamente la foto 1.')
para('Fix: geometria testo, angoli e badge salvati per vista (id vista), mai per id logico, in renderer, '
     'export SVG, capsula di selezione ed editor inline, desktop e Android. Mappe di geometria azzerate a ogni frame/export.')
para('Misura: vuoto testo→giunzione vista destra 600px → 9px; sinistra 9px; direzione etichetta coerente col lato.', bold=True)
pair('Mappa isl_2 condivisa', 'shared-full')
pair('Antenati condivisi a più livelli (Tessuto, cell. si allontanano ->)', 'deep-shared-full',
     'Vuoto peggiore prima: 918px (“cell. si allontanano ->” a destra). Dopo: 7px.')

h('2) Spazio enorme con “->”: non è il simbolo, è la condivisione')
para('Varianti provate in mappa normale — ->, =>, - >, → unicode, “3)”, “4)”, entrambi i lati: vuoto normale 7–9px, '
     'desktop e Android. Lo spazio enorme capita “a volte” solo quando quel nodo è un antenato condiviso '
     'destro/sinistro: la geometria dell’altra vista lasciava un lungo segmento vuoto prima della giunzione. '
     'Nella mappa di Marcello “cell. si allontanano ->” è in quella condizione. Stessa fix del punto 1.')
pair('Simboli in mappa normale', 'arrows-full')
pair('Simboli, tema chiaro', 'arrows-light')

h('3) Ramo ridotto che non si riesce a riespandere')
para('Causa radice: in distribuzione il nodo collassato è una foglia nel piano, la sua vista ha zero figli: '
     'la pillola +N non veniva mai disegnata. Nessun controllo evidente per tornare indietro.')
para('Fix, giudicata dai 4 critici (designer, ingegnere, novantenne, genio):')
bullets([
 'La vista collassata porta con sé il conteggio dei rami nascosti: la pillola esiste sempre.',
 'La pillola dice cosa fa: “+5 apri” / “+60 apri” (EN “+5 open”), non solo un numero.',
 'Doppio clic sul ramo ridotto lo riapre (metafora cartella); rinomina resta su Spazio/menu.',
 'Menu contestuale: “Mostra i N rami nascosti” in prima fila, con conteggio esatto; scheda azioni Android idem.',
 'Freccia verso l’esterno sul ramo ridotto lo riapre, lato della vista cliccata.',
 'Dopo aver ridotto, un messaggio insegna: “tocca «+5 apri» per rivedere i 5 rami nascosti”.',
 'Area di tocco pillola generosa (16px schermo) e pillola più vicina vince a zoom piccolo.',
 'Radice collassata da import non lascia più la mappa vuota senza uscita.',
])
para('Click veri provati: badge desktop, zoom 45%, condiviso destra e sinistra, doppio clic, tocco Android '
     'a zoom 17%, ramo libero, classica, EN. Tutti riespandono.', bold=True)
pair('Ramo ridotto: pillola “+5 apri” + messaggio guida', 'collapse-collapsed')
pair('Condiviso collassato: prima nessuna pillola, dopo “+60 apri”', 'shared-collapsed')
pair('Profondo collassato', 'deep-shared-collapsed')
pair('Menu contestuale', 'collapse-context-menu')
pair('Android: ridotto e riaperto col tocco', 'android-collapsed')
single('Ramo libero ridotto', 'after', 'free-collapsed')
single('Classica ridotta (aspetto invariato, pillola più chiara)', 'after', 'classic-collapsed')
single('Classica EN: “+5 open”', 'after', 'classic-collapsed-en')
single('Condivisa tema chiaro DOPO', 'after', 'shared-light')

h('4) Buzan compatta: stessa mappa, ingombro misurato')
para('Stessa mappa ricca (115 rami), stessa scala nelle foto. Prima: Buzan 2321×2232px, area 5180k; '
     'classica 2259×2236, area 5051k — e lo slider esistente era morto oltre ~95 (tetti interni) e moltiplicato '
     '1,8–2× in Buzan: impreciso al dettaglio, come temeva Marcello.')
para('Decisione dei 4 critici: niente nuovo slider. Quello esistente diventa “Lunghezza dei rami” '
     '(Corti/Lunghi, parole non pixel), mappa su tutto il suo percorso senza zone morte, e il default Buzan '
     'è compatto: vuoti livello 170→93px, primario 214→122px, verticale 24→20px. La preferenza si salva come prima '
     '(per mappa + predefinito per le nuove), export coerente, classica invariata.')
para('Dopo, default: Buzan 1829×2088px, area 3819k = −24% di area e −19% di larghezza rispetto alla classica; '
     'zero sovrapposizioni etichette a ogni valore dello slider (30/60/90/120/150/180/220), desktop e Android identici.', bold=True)
pair('Classica default, stessa scala', 'compact-classic-default')
pair('Buzan default', 'compact-buzan-default')
pair('Slider al minimo (rami molto corti)', 'compact-buzan-gap30')
pair('Slider 90 (corti)', 'compact-buzan-gap90')
pair('Slider 180 (lunghi)', 'compact-buzan-gap180')
pair('Slider al massimo (molto lunghi)', 'compact-buzan-gap220')
single('Android Buzan compatta', 'after', 'compact-android-buzan')

h('Altri bug trovati e risolti nella caccia')
bullets([
 'Badge condiviso: una sola geometria per due viste, click sulla giunzione sbagliata — ora per vista, seleziona e ancora la vista cliccata.',
 'Geometrie etichetta stale tra frame/export — azzerate.',
 'Immagine agganciata e relazioni saltavano lato cambiando selezione — ancorate alla vista stabile; chiavi logiche corrette in layout.',
 'Testo in editing spariva su entrambe le copie condivise — resta leggibile sulla copia non in modifica.',
 'Vista preferita stale/morta dopo relayout — validata con fallback.',
 'Menu multi-selezione: “Mostra” ricollassava — ora espande come promette l’etichetta.',
 'Scheda Android long-press senza voce Mostra e badge che agiva sul nodo sbagliato — corretti.',
 'Freccia tastiera usava il lato logico, non quello della vista — corretta.',
])
h('Prove')
bullets([
 'Harness bugfix10: 22 foto DOPO, 0 fallimenti, 0 errori console/pagina; click/tocco veri di riespansione.',
 'Export SVG condiviso 667.586 byte, PNG 4322×2036; undo esatto; salvataggio/riapertura conserva collasso e figli, nessun hiddenCount salvato.',
 'Test mirati nuovi: 4 regressioni condiviso/collasso + canvas-premium aggiornato, verdi.',
 'npm test privata: 3051/3056 prima della correzione menu; i 2 fail menu corretti e riverificati 5/5; restano 3 fail preesistenti di copia locale (origin/main assente, file website mancanti).',
 'test:structure 54/57 (stessi 3 preesistenti); locali Python 6/6.',
 'Classica: formule invariate; cambia solo la pillola collassata, più chiara.',
 'Limiti onesti: nessun device fisico; immagine/relazione su nodo condiviso ancorata a una copia stabile, non duplicata; selezione accende entrambe le copie (stesso nodo).',
])
doc.save(OUT)
print('saved', OUT)
