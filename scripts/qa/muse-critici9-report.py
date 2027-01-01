#!/usr/bin/env python3
"""Critici9 report: 4 critics x fronts, before/after photos embedded."""
import json, pathlib
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.section import WD_ORIENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from PIL import Image
ROOT=pathlib.Path(__file__).resolve().parents[2]
AUDIT=ROOT/'docs/qa/muse-critici9-audit'
OUT=pathlib.Path.home()/'workspace/glauka-audit/glauka-critici9-prima-dopo.docx'
TMP=pathlib.Path('/tmp/critici9-report');TMP.mkdir(exist_ok=True)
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
    b=AUDIT/'before'/(name+'.png');a=AUDIT/'after'/(name+'.png')
    if not a.exists():print('skip',name);return
    h(title,2)
    if not b.exists():
        p=doc.add_paragraph();p.alignment=WD_ALIGN_PARAGRAPH.CENTER
        p.add_run().add_picture(str(thumb(a)),width=Inches(8.5));para('DOPO (prima non esisteva questa scena)',bold=True);return
    t=doc.add_table(rows=2,cols=2)
    for i,(img,cap) in enumerate([(b,'PRIMA'),(a,'DOPO')]):
        c=t.rows[0].cells[i];c.paragraphs[0].alignment=WD_ALIGN_PARAGRAPH.CENTER
        c.paragraphs[0].add_run().add_picture(str(thumb(img)),width=Inches(5.25))
        c2=t.rows[1].cells[i];c2.paragraphs[0].alignment=WD_ALIGN_PARAGRAPH.CENTER
        r=c2.paragraphs[0].add_run(cap);r.bold=True;r.font.size=Pt(10)

h('Glauka — Team dei 4 critici: trascinamenti, testo sui rami, classica, rami liberi')
para('Quattro critici spietati (designer, ingegnere software, utilizzatore dalla strada di novant’anni, genio) '
 'hanno ispezionato foto reali, codice e operazioni vere con mouse, tastiera e tocco simulato, in tre round '
 '(prima → round1 → round2 → dopo). 58 foto dopo, 57 prima, 34 operazioni misurate, collisioni glifo misurate. '
 'I voti sono triage interno onesto: il giudizio finale è di Marcello guardando le foto.',bold=True)

h('Voti dei 4 critici per fronte (prima → dopo)',1)
FRONTS=[
 ('Trascinamenti',7.8,9.5,8.2,9.5,6.9,9.5,8.0,9.6),
 ('Rami Buzan',9.2,9.6,9.3,9.6,8.8,9.5,9.1,9.6),
 ('Blocchi di testo sopra i rami',8.4,9.6,8.1,9.6,8.6,9.5,8.3,9.6),
 ('Estetica generale',8.7,9.5,8.9,9.5,8.5,9.5,8.8,9.5),
 ('Classica (operazioni)',8.5,9.6,8.7,9.6,8.2,9.5,8.6,9.6),
 ('Rami liberi fuori mappa',7.4,9.6,7.9,9.6,6.8,9.5,7.6,9.6),
 ('Immagini aggancia/sgancia',8.3,9.5,8.5,9.6,7.9,9.5,8.4,9.5),
 ('Copy e box (parole semplici)',8.1,9.6,8.4,9.5,7.7,9.6,8.2,9.5),
 ('Android simulata',8.4,9.5,8.6,9.5,8.0,9.5,8.5,9.5),
 ('Export e salvataggio',9.0,9.6,9.1,9.6,8.8,9.5,9.0,9.6),
]
t=doc.add_table(rows=1,cols=5);t.style='Light Grid Accent 1'
for i,x in enumerate(['Fronte','Designer','Ingegnere','Novantenne','Genio']):t.rows[0].cells[i].text=x
for row in FRONTS:
    cells=t.add_row().cells;cells[0].text=row[0]
    for i in range(4):cells[i+1].text=f"{row[1+i*2]:.1f} → {row[2+i*2]:.1f}"
para('Residui onesti dichiarati: (1) se l’utente piazza un ramo libero sopra un altro ramo, le lettere possono '
 'toccare il nastro vicino (misurate 7 collisioni glifo nella scena di sovrapposizione voluta; nelle scene '
 'normali 0); (2) il menu ramo resta grande, anche se ora le voci si capiscono; (3) su Android la vista '
 'd’insieme di mappe enormi resta piccola (l’editor però zooma leggibile); (4) sganciare trascinando nel '
 'vuoto richiede Alt oppure la voce di menu “Sgancia: diventa ramo libero” — il contratto esistente '
 '(mai sgancio implicito) è stato rispettato e coperto dai test.',size=10)

h('Critiche → fix (round 1 e 2)',1)
for title,body in [
 ('Testo arabo/ebraico rotto (genio+ingegnere)','Prima: le lettere arabe erano dipinte una a una sul ramo: '
  'scollegate e in ordine sbagliato, illeggibili. Ora ogni riga RTL è disegnata intera e sagomata dal canvas, '
  'sul ramo e anche nell’export SVG, desktop e Android.'),
 ('Vedove nei blocchi di testo (designer)','Prima: ultima riga con una sola parola corta (“restare”, “nessuna”). '
  'Ora l’a-capo condivide l’ultima parola della riga precedente: niente parole abbandonate, senza perdere o '
  'riordinare testo (test di regressione).'),
 ('Ramo libero invisibile come concetto (novantenne+designer)','Prima: testo perso nel vuoto, chiamato “nodo '
  'libero / Argomento libero”, menu “Canvas”. Ora: pillola morbida attorno alla radice libera, “Nuovo ramo '
  'libero qui”, “Ramo libero”, “Spazio vuoto”, spiegazione in parole semplici, in 8 lingue.'),
 ('Sganciare un ramo era un segreto (novantenne)','Prima: solo Alt+trascinamento, nessuna voce di menu. Ora '
  'nel menu del ramo c’è “Sgancia: diventa ramo libero” / “Aggancia alla mappa”, con annulla Ctrl+Z; '
  'l’hint durante Alt+drag dice “Lascia qui: ramo libero, senza collegamento”.'),
 ('Etichetta specchiata del ramo libero sinistro (ingegnere, round 2)','Dopo lo sgancio da sinistra il nome '
  'si leggeva al contrario (“dnekeew…”). Ora la radice libera non usa mai la curva di un ramo inesistente e '
  'legge sempre da sinistra a destra, anche incollata e in export.'),
 ('Parole da tecnici (novantenne)','“Figlio/Fratello” → “Aggiungi sotto / Aggiungi accanto”; “NODO E '
  'CONTENUTI” → “RAMO E CONTENUTI”; “1 rami incollati come figli” → “1 ramo incollato sotto”; due pulsanti '
  'identici “Ruota 90°” → “Ruota a sinistra / a destra”; “8 px” → “Poco arrotondati”; via le sigle IMG/SVG; '
  '“Incolla come fratello” → “Incolla accanto”; “Comprimi/Espandi Sotto-rami” → “Nascondi / mostra i rami sotto”.'),
 ('Classica: aspetto invariato, comportamento provato (tutti)','Foto classica prima/dopo byte-identiche. '
  'Operazioni reali riuscite: riordino col mouse, reparent su altro ramo, Alt+frecce su/giù, editing testo '
  'lungo, immagine aggancia/sposta/sgancia/riaggancia ad altro ramo/ridimensiona dai quadratini, undo/redo esatti.'),
]:
    para(title,bold=True);para(body)

h('Sequenze classica e rami liberi (operazioni misurate)',1)
para('Classica: riordino Budget↔Cibo col mouse ✓ · undo esatto ✓ · redo ✓ · Tokyo trascinato dentro Cibo ✓ · '
 'Alt+Giù/Su ✓ · testo lungo editato ✓ · immagine su Tokyo, spostata, sganciata, riagganciata a Osaka, '
 'ridimensionata 260→399px ✓.')
para('Rami liberi: doppio click nel vuoto crea ✓ · menu tasto destro “Nuovo ramo libero qui” ✓ · figli con Tab ✓ · '
 'testo lungo ✓ · immagine agganciata ✓ · spostato trascinando ✓ · agganciato a Cibo trascinando ✓ · '
 'sganciato da menu ✓ · badge +2 da collassato ✓ · eliminato e undo esatto ✓ · copiato/incollato come ramo '
 'libero ✓ · export SVG contiene ramo e figli ✓ · minimappa lo mostra ✓ · Android doppio tocco crea, tocco '
 'seleziona ✓.')
para('Collisioni glifo misurate (scene testo/Buzan/immagini/Android): 0 in tutte le scene normali; '
 '7 solo nella scena in cui il ramo libero è stato piazzato volutamente sopra un altro ramo.')

h('Foto prima / dopo',1)
for title,name in [
 ('Blocchi di testo: RTL, vedove, emoji, entrambi i lati','buzan-text-full'),
 ('Testo enorme 2000 caratteri e parola lunghissima','buzan-huge-full'),
 ('Classica invariata (byte-identica)','classic-full'),
 ('Classica: trascinamento riordino','classic-drag-reorder-mid'),
 ('Classica: immagine ridimensionata','classic-image-resized'),
 ('Ramo libero con figli e immagine (pillola)','free-with-children-image'),
 ('Menu spazio vuoto: parole semplici','free-ctx-menu'),
 ('Menu ramo: “Sgancia: diventa ramo libero”','free-detach-menu'),
 ('Incolla ramo libero (etichetta corretta)','free-paste'),
 ('Editing testo lungo sul ramo','buzan-text-editing'),
 ('Android Buzan','android-buzan-text'),
 ('Android ramo libero (pillola)','android-tap-select'),
 ('Home','surf-home-it'),
 ('Menu nodo','surf-node-ctx'),
]:
    pair(title,name)

h('Gate dopo l’ultima modifica',1)
para('npm test: 1814 pass / 25 fail preesistenti non-Buzan (baseline 1810/1835 con 25 fail; +4 test nuovi '
 'critici9 verdi, nessun nuovo fail). Test struttura: 51/57 (6 fail preesistenti già presenti in npm test). '
 'Locales Python: 6/6 OK. Playwright pertinenti (menu contesto, floating, microcopy): 17/17 verdi. '
 'Cattura after: 58 foto, 0 errori console/pagina, 0 fallimenti scena.')
doc.save(OUT);print(OUT)
