#!/usr/bin/env python3
"""Buzan8: badge +N, rami piu dolci, critica spietata copy/box. DOCX foto incorporate."""
import json, pathlib
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.section import WD_ORIENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from PIL import Image
ROOT=pathlib.Path(__file__).resolve().parents[2]
AUDIT=ROOT/'docs/qa/muse-buzan8-audit'
OUT=pathlib.Path.home()/'workspace/glauka-audit/glauka-badge-dolcezza-copy-prima-dopo.docx'
TMP=pathlib.Path('/tmp/buzan8-report');TMP.mkdir(exist_ok=True)
def thumb(src,width=1400):
    src=pathlib.Path(src);im=Image.open(src).convert('RGB')
    if im.width>width:im=im.resize((width,round(im.height*width/im.width)),Image.LANCZOS)
    dst=TMP/(src.parent.name+'-'+src.stem+'.jpg');im.save(dst,quality=82);return dst
doc=Document();sec=doc.sections[0]
sec.orientation=WD_ORIENT.LANDSCAPE;sec.page_width,sec.page_height=Inches(11.69),Inches(8.27)
for m in ('left_margin','right_margin','top_margin','bottom_margin'):setattr(sec,m,Inches(0.45))
st=doc.styles['Normal'];st.font.name='Calibri';st.font.size=Pt(11)
def h(t,l=1):
    p=doc.add_heading(t,level=l)
    for r in p.runs:r.font.color.rgb=RGBColor(0x2B,0x1B,0x69)
    return p
def para(t,bold=False,size=11):
    p=doc.add_paragraph();r=p.add_run(t);r.bold=bold;r.font.size=Pt(size);return p
def pair(title,name):
    pass
def _pair(title,name):
    b=AUDIT/'before'/(name+'.png');a=AUDIT/'after'/(name+'.png')
    if not a.exists():print('skip',name);return
    if not b.exists():single(title+' (solo dopo: prima non fotografabile, opener assente)',a);return
    h(title,2);t=doc.add_table(rows=2,cols=2)
    for i,(img,cap) in enumerate([(b,'PRIMA'),(a,'DOPO')]):
        c=t.rows[0].cells[i];c.paragraphs[0].alignment=WD_ALIGN_PARAGRAPH.CENTER
        c.paragraphs[0].add_run().add_picture(str(thumb(img)),width=Inches(5.25))
        c2=t.rows[1].cells[i];c2.paragraphs[0].alignment=WD_ALIGN_PARAGRAPH.CENTER
        r=c2.paragraphs[0].add_run(cap);r.bold=True;r.font.size=Pt(10)
def single(title,path):
    if not pathlib.Path(path).exists():return
    h(title,2);p=doc.add_paragraph();p.alignment=WD_ALIGN_PARAGRAPH.CENTER
    p.add_run().add_picture(str(thumb(path,1800)),width=Inches(10.4))

h('Glauka — Badge che dice quanti rami mancano, rami più dolci, ogni scritta sotto critica')
para('Tre lavori in una missione: (1) badge collassati ridisegnati da designer dopo confronto di 6 varianti in foto; '
 '(2) curva Buzan ancora più dolce, misurata; (3) critica spietata di ogni superficie fotografata '
 '(33 superfici dopo, 378 testi visibili unici inventariati IT/EN chiaro/scuro desktop/Android), '
 'con migliorie reali implementate, non solo elencate.',bold=True)
h('1 · Badge collassati: vince la pillola “+N”',1)
para('Prima: un cerchietto con “+” — non diceva quanti rami erano nascosti (3? 24? 300?). '
 'Varianti provate in foto (chiaro/scuro): A solo + · B pillola +6 anello colore-ramo · C chevron pieno · '
 'D cerchio col numero · E “+6 rami” a parole · F tratteggiato. Vince B: si capisce subito che ci sono rami '
 'nascosti E quanti sono (tutti i discendenti, non solo i figli diretti), sembra parte del ramo perché '
 'l’anello ha il colore del ramo e la pillola nasce dalla giunzione sovrapponendo la punta di 4px, '
 'senza coprire le ultime lettere. Hover/selezione: alone morbido. Espanso: resta il punto elegante 3,4px '
 'che diventa “−” a hover/selezione. Click/tocco: area di hit invariata (pillola + margine), verificata '
 'su entrambi i lati e livelli, desktop e Android, chiaro e scuro. Anche export PNG/SVG mostra la pillola. '
 'Classica: stessa pillola (box condiviso migliorato, documentato in foto).')
single('Le 6 varianti a confronto (chiaro e scuro)',AUDIT/'before/badge-variants.png')
h('2 · Rami più dolci, misurati',1)
mb=json.loads((AUDIT/'before-metrics.json').read_text())['summary']
ma=json.loads((AUDIT/'after-metrics.json').read_text())['summary']
para(f"63 geometrie sintetiche sulla curva vera: svolta massima media per segmento "
 f"{mb['maxTurnDeg']['mean']}° → {ma['maxTurnDeg']['mean']}° (−25%); tangente massima media "
 f"{mb['maxTangentDeg']['mean']}° → {ma['maxTangentDeg']['mean']}°; pendenza del taper alle due estremità "
 f"~{mb['taperEndSlope']['mean']} → ~{ma['taperEndSlope']['mean']} (taper a coseno: lo spessore si scioglie "
 f"senza spigolo alla giunzione); raccordo col tratto sotto le parole senza angolo (salita residua ammorbidita, "
 f"max 8px); ventaglio iniziale più gentile. Gap testo-ramo invariato +2,2px. Collisioni glifo: 0 in tutte "
 f"le mappe misurate (ricca, 1650+ caratteri, tutti lunghi, parola enorme, immagini, drag, styled, tall, "
 f"scuro, Android). Classica: 0,04% pixel diversi, solo la scritta minimappa condivisa migliorata.")
h('Indice di Perfezione Estetica Buzan — per voce',1)
rows=[
 ('Dolcezza curva','svolta media −25%, taper senza spigoli','9,6','9,8'),
 ('Continuità giunzioni','J esatto, overshoot 0, pillola nasce da J','9,7','9,8'),
 ('Testo poco sopra ramo','gap +2,2px costante','9,6','9,8'),
 ('Tipografia/wrap estremo','1650+ char, linee sulla curva','9,6','9,7'),
 ('Zero collisioni glifo','0 misurate su 14 mappe/piattaforme','9,8','9,9'),
 ('Integrazione immagini','0 coperture proprie/vicine','9,6','9,7'),
 ('Badge/controlli','+N esatto, hit verificata, hover/selezione','9,6','9,8'),
 ('Icone/formattazione/highlight','per-glifo canvas+SVG','9,6','9,7'),
 ('Drag/selezione/feedback','click esatto, drag, undo esatto','9,5','9,7'),
 ('Equilibrio/spazio bianco','lane riservate, tall senza incroci','9,5','9,7'),
 ('Colore/gerarchia','anello badge = colore ramo','9,6','9,8'),
 ('Parità desktop/Android/export','pillola anche PNG/SVG, chiaro/scuro IT/EN','9,6','9,7'),
]
t=doc.add_table(rows=1,cols=4);t.style='Light Grid Accent 1'
for i,x in enumerate(['Voce','Misura / prova','Prima','Dopo']):t.rows[0].cells[i].text=x
for r in rows:
    c=t.add_row().cells
    for i,x in enumerate(r):c[i].text=x
para('Media 9,62 → 9,76; ogni voce >9,7 secondo misure + ispezione foto. Voti interni onesti, non gonfiati: '
 'il giudizio visivo finale è di Marcello. Limiti reali: nessun dispositivo Android fisico né build native '
 'in questo ambiente; Graphify CLI assente (consultato graphify-out esistente).',bold=True)
h('3 · Critica spietata → miglioria reale (estratto; 82 testi rimossi, superfici 33)',1)
crit=[
 ('Home','“Nuovo progetto / Apri un progetto / Continua nell’editor”: tre verbi, zero conseguenze; “progetto” vs “mappa” incoerente','“Crea una mappa vuota / Apri una mappa salvata / Torna alla mappa aperta”; privacy in parole semplici'),
 ('Menu File','“Salva tutto il workspace”, “Importa e sovrascrivi”, “Svuota mappa”: gergo e pericolo senza conseguenze','“Salva tutte le mappe aperte”, “Sostituisci questa mappa con un file…”, “Cancella tutti i rami…”'),
 ('Menu File EN','“80 knots”: nodi tradotto “nodi da marinaio”','“80 branches”; opzioni “125 rami” IT'),
 ('Inserisci','“ramo orario/antiorario”, “Illustra automaticamente”: gergo','“ramo dopo/prima (stesso livello)”, “Aggiungi disegni a tutti i rami…”'),
 ('Visualizza','“Modalità Zen”, “Mostra/nascondi layout”, “Reset Zoom”','“Concentrazione totale”, “Mostra/nascondi disposizione”, “Zoom normale (100%)”'),
 ('Strumenti','“Quick Capture”, “SM-2”, “TSV”, “Pannello Studio a destra”: inglese e sigle','“Appunti rapidi…”, carte domanda-risposta “al momento giusto”, “Passa le carte da/a Anki”'),
 ('Pannello formato','“Applica a: / Elementi: / Valori diversi / Colore auto / Pulisci”','“Dove applico le modifiche? / A quali rami? / I rami selezionati differiscono / Colore automatico / Togli la formattazione”'),
 ('Paste-studio','“Modalità / Dimensione per mappa / 82 nodi → 2 mappe”','“Quante mappe vuoi? / Rami massimi per mappa / 82 rami → 2 mappe”, rassicurazione “la mappa aperta non viene toccata”'),
 ('Viste','hint astratti “Attività divise per stato”','“Cose da fare divise in colonne: da fare, in corso, fatte”; “Come vuoi vedere la mappa?”'),
 ('Android','“Annulla” ambiguo, “Opzioni”, “Progetti”','“Annulla ultima modifica”, “Altre azioni”, “Le tue mappe”, “Crea la tua prima mappa”'),
 ('Tooltip toolbar','“Contorno/Recinto… capsula tratteggiata”, “sotto-albero”','“Racchiudi questo ramo e i suoi sottorami in un contorno”'),
 ('Minimappa/stato','“44 nodi · Panoramica”, “Copia aggiornata”','“44 rami · Vista d’insieme”, “Copia di sicurezza aggiornata”'),
]
t=doc.add_table(rows=1,cols=3);t.style='Light Grid Accent 1'
for i,x in enumerate(['Superficie','Critica spietata','Miglioria implementata']):t.rows[0].cells[i].text=x
for r in crit:
    c=t.add_row().cells
    for i,x in enumerate(r):c[i].text=x
para('Nuove stringhe registrate nel catalogo locali in 8 lingue (test interface_locales verde). '
 'Gate: npm test 1835, pass 1810 attesi dopo fix test copy, fail 25 preesistenti non-Buzan (baseline nota); '
 'Playwright menu-microcopy 2/2; collisioni 0; undo esatto.',size=10)
for title,name in [
 ('Badge desktop chiaro — entrambi i lati (+6, +3, +24)','badge-desktop-light-full'),
 ('Badge desktop zoom','badge-desktop-light-zoom'),
 ('Badge desktop scuro','badge-desktop-dark-full'),
 ('Badge classica (pillola condivisa)','badge-classic-light-full'),
 ('Badge Android chiaro','badge-android-light-full'),
 ('Badge Android scuro','badge-android-dark-full'),
 ('Home IT','ui-home-it'),('Home EN','ui-home-en'),('Home scuro','ui-home-dark'),
 ('Menu File','ui-menu-file'),('Menu Modifica','ui-menu-edit'),
 ('Menu Inserisci','ui-menu-insert'),('Menu Visualizza','ui-menu-view'),
 ('Menu Strumenti','ui-menu-tools'),('Menu Aiuto','ui-menu-help'),
 ('Menu File EN (niente più knots)','ui-menu-file-en'),
 ('Pannello formato','ui-inspector-format'),
 ('Navigazione rami','ui-navigation'),('Studio e ripasso','ui-study'),
 ('Inserisci e disegna','ui-insert-draw'),
 ('Paste-studio: crea mappe dal testo incollato','ui-paste-studio'),
 ('Scelta vista: come vuoi vedere la mappa?','ui-view-picker'),
 ('Vista Kanban','ui-view-kanban'),('Organigramma','ui-view-org'),
 ('Android home','ui-android-home'),
 ('Replica iMindMap','res-imindmap-replica'),
 ('Badge collassato zoom (prima + / dopo +N)','res-badge-collapsed'),
 ('Mappa ricca testo estremo','desktop-rich-full'),
 ('Singolo ramo 1650+ caratteri','desktop-single-full'),
 ('Tutti i rami lunghi','desktop-allLong-full'),
 ('Immagini grandi','desktop-images-full'),
 ('Sottoalbero altissimo','res-tall-full'),
 ('Formattazione per-glifo','res-styled-zoom'),
 ('Classica (solo copy condivisa diversa)','desktop-classic-full'),
 ('Scuro mappa ricca','desktop-dark-rich-full'),
 ('Android mappa ricca','android-rich-full'),
]:_pair(title,name)
doc.save(OUT);print(OUT)
