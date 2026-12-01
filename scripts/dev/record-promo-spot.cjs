/* Glauka commercial spot (~56-62s, Glauka Studio 3D + Prisma UI, silent, 1920x1080@30fps).
 * Uses real ~410-node Medical Markdown -> 10 progressive tabs + live layout transform,
 * real 24-page Medicine textbook PDF + real OCR Studio (creating new balanced maps per page),
 * rich Etymology + live Google AI Mode preview, pure text-only map -> 4 high-res anatomical images,
 * Flashcards & Linked Views (OrgChart / Tree / Kanban), and balanced Markdown export.
 *
 *   npm run record:promo
 *
 * Writes apps/website/media/glauka-promo-spot.mp4 with zero audio streams.
 * DRY_RUN=1 walks all real interactions without encoding video frames.
 */
"use strict";

const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { once } = require("node:events");
const { chromium } = require("@playwright/test");

const ROOT = path.resolve(__dirname, "../..");
const MEDIA = path.join(ROOT, "apps/website/media");
const MAP_FILE = path.join(ROOT, "docs/examples/website/nervous-it.glauka.json");
const SYNAPSE_IMG = path.join(__dirname, "promo-assets/synapse-study-note.png");
const BRAIN_IMG = path.join(__dirname, "promo-assets/brain-lobes-study-note.png");
const NEURON_IMG = path.join(__dirname, "promo-assets/neuron-structure-study-note.png");
const HEART_IMG = path.join(__dirname, "promo-assets/autonomic-heart-study-note.png");
const MEDICINE_PDF = path.join(__dirname, "promo-assets/compendio-neurofisiologia.pdf");
const SERVE = path.join(ROOT, "scripts/dev/serve.py");
const DRY_RUN = process.env.DRY_RUN === "1";

const FPS = 30;
const STAGE_W = 1920;
const STAGE_H = 1080;
const APP_W = 1660;
const APP_H = 924;
const TOTAL_SCENES = 6;

const LONG_MEDICINE_CHAPTERS = [
  ["Anatomia Umana", [
    ["Apparato locomotore", [
      ["Scheletro assile e cranio", ["Neurocranio e splancnocranio", "Colonna vertebrale e gabbia toracica"]],
      ["Cingoli e arti", ["Cingolo scapolare e omero", "Bacino, femore e articolazioni sinoviali"]],
      ["Miologia funzionale", ["Muscoli agonisti e antagonisti", "Inserzioni tendinee e fasce"]]
    ]],
    ["Sistema cardiovascolare", [
      ["Cuore e valvole", ["Atri, ventricoli e setti", "Valvole atrioventricolari e semilunari"]],
      ["Vasi sanguigni", ["Aorta e grande circolo sistemico", "Arterie polmonari e ritorno venoso"]],
      ["Vascolarizzazione d'organo", ["Circolo coronarico", "Poligono di Willis"]]
    ]],
    ["Sistema respiratorio", [
      ["Vie aeree superiori", ["Cavita nasali e faringe", "Laringe e cartilagini vocali"]],
      ["Albero tracheobronchiale", ["Trachea e bronchi principali", "Bronchioli terminali e respiratori"]],
      ["Parenchima polmonare", ["Alveoli e barriera aria-sangue", "Pleura parietale e viscerale"]]
    ]],
    ["Sistema nervoso periferico", [
      ["Nervi cranici I-XII", ["Nervi sensitivi e ottico", "Nervi oculomotori e trigemino"]],
      ["Plessi spinali", ["Plesso brachiale C5-T1", "Plesso lombosacrale e nervo sciatico"]],
      ["Gangli e recettori", ["Gangli delle radici dorsali", "Fusi neuromuscolari e corpuscoli"]]
    ]]
  ]],
  ["Fisiologia", [
    ["Elettrofisiologia cellulare", [
      ["Potenziale di riposo", ["Pompa Na+/K+ ATPasi (-70 mV)", "Canali leak del potassio"]],
      ["Potenziale d'azione", ["Soglia -55 mV e canali Nav", "Ripolarizzazione Kv e iperpolarizzazione"]],
      ["Conduzione dell'impulso", ["Guaina mielinica e nodi di Ranvier", "Periodo refrattario assoluto"]]
    ]],
    ["Fisiologia cardiaca", [
      ["Sistema di conduzione", ["Nodo senoatriale pacemaker", "Fascio di His e fibre di Purkinje"]],
      ["Ciclo cardiaco", ["Sistole isovolumetrica ed eiezione", "Diastole e riempimento ventricolare"]],
      ["Regolazione emodinamica", ["Legge di Frank-Starling", "Riflesso barocettivo arterioso"]]
    ]],
    ["Meccanica respiratoria", [
      ["Ventilazione polmonare", ["Pressione pleurica negativa", "Compliance e surfattante alveolare"]],
      ["Volumi e spirometria", ["Volume corrente e capacita vitale", "Spazio morto anatomico e VEMS"]],
      ["Scambio gassoso", ["Diffusione alveolo-capillare O2/CO2", "Curva di dissociazione emoglobina"]]
    ]],
    ["Fisiologia renale", [
      ["Filtrazione glomerulare", ["Pressione netta di ultrafiltrazione", "Clearance inulina e creatinina"]],
      ["Trasporto tubulare", ["Riassorbimento prossimale Na+/glucosio", "Controcorrente nell'ansa di Henle"]],
      ["Equilibrio acido-base", ["Tampone bicarbonato HCO3-", "Controllo aldosteronico e ADH"]]
    ]]
  ]],
  ["Biochimica", [
    ["Metabolismo glucidico", [
      ["Glicolisi citosolica", ["Esochinasi, PFK-1 e piruvato chinasi", "Resa netta di ATP e NADH"]],
      ["Ciclo di Krebs", ["Complesso piruvato deidrogenasi", "Decarbossilazioni ossidative mitocondriali"]],
      ["Gluconeogenesi e glicogeno", ["Bypass piruvato carbossilasi", "Regolazione insulina vs glucagone"]]
    ]],
    ["Metabolismo lipidico", [
      ["Beta-ossidazione", ["Navetta della carnitina CPT-1", "Produzione di Acetil-CoA e FADH2"]],
      ["Corpi chetonici", ["Chetogenesi epatica nel digiuno", "Utilizzo cerebrale e muscolare"]],
      ["Colesterolo e lipoproteine", ["HMG-CoA reduttasi", "Chilomicroni, LDL e HDL"]]
    ]],
    ["Enzimologia clinica", [
      ["Cinetica di Michaelis-Menten", ["Costante Km e velocita Vmax", "Grafico dei doppi reciproci"]],
      ["Inibizione enzimatica", ["Inibizione competitiva reversibile", "Effettori allosterici cooperativi"]],
      ["Cofattori vitaminici", ["NAD+, FAD e piridossal fosfato", "Biotina e tiamina pirofosfato"]]
    ]],
    ["Bioenergetica cellulare", [
      ["Catena respiratoria", ["Complessi I-IV e citocromo c", "Gradiente protonico mitocondriale"]],
      ["Fosforilazione ossidativa", ["Sintesi ATP via complesso V", "Disaccoppiamento termogenico UCP1"]],
      ["Difese antiossidanti", ["Ciclo del glutatione GSH", "Superossido dismutasi e catalasi"]]
    ]]
  ]],
  ["Istologia", [
    ["Tessuti epiteliali", [
      ["Epiteli di rivestimento", ["Pavimentoso semplice endoteliale", "Cilindrico ciliato respiratorio"]],
      ["Epiteli ghiandolari", ["Secrezione esocrina sierosa e mucosa", "Ghiandole endocrine cordonali"]],
      ["Giunzioni cellulari", ["Zonula occludens e desmosomi", "Giunzioni comunicanti gap"]]
    ]],
    ["Tessuti connettivi", [
      ["Matrice extracellulare", ["Fibre collagene I-IV ed elastina", "Glicosamminoglicani e proteoglicani"]],
      ["Connettivo di sostegno", ["Cartilagine ialina ed elastica", "Osteoni compatti e trabecole ossee"]],
      ["Sangue ed emopoiesi", ["Eritrociti biconcavi e piastrine", "Formula leucocitaria fisiologica"]]
    ]],
    ["Tessuto muscolare", [
      ["Muscolo scheletrico", ["Sarcomero, actina e miosina", "Triade reticolare e tubuli T"]],
      ["Muscolo cardiaco", ["Dischi intercalari sinciziali", "Diadi e calcio-dipendenza"]],
      ["Muscolo liscio", ["Corpi densi e calmodulina", "Contrazione tonica unitaria"]]
    ]],
    ["Tessuto nervoso", [
      ["Morfologia neuronale", ["Corpo cellulare con zolle di Nissl", "Dendriti spinosi e assone"]],
      ["Neuroglia centrale", ["Astrociti della barriera ematoencefalica", "Oligodendrociti mielinizzanti"]],
      ["Microglia e glia periferica", ["Microglia fagocitaria residente", "Cellule di Schwann e satelliti"]]
    ]]
  ]],
  ["Farmacologia", [
    ["Farmacocinetica ADME", [
      ["Assorbimento", ["Biodisponibilita orale ed effetto primo passaggio", "Diffusione passiva e pKa"]],
      ["Distribuzione", ["Volume apparente di distribuzione", "Legame all'albumina plasmatica"]],
      ["Metabolismo ed eliminazione", ["Isoenzimi CYP450 fase I e II", "Emivita t1/2 e clearance renale"]]
    ]],
    ["Farmacodinamica", [
      ["Interazione farmaco-recettore", ["Agonisti completi, parziali e inversi", "Antagonisti competitivi e non competitivi"]],
      ["Relazione dose-risposta", ["Potenza EC50 ed efficacia massima", "Indice terapeutico DL50/DE50"]],
      ["Tolleranza e desensitizzazione", ["Down-regulation recettoriale", "Tachifilassi e dipendenza"]]
    ]],
    ["Farmacologia cardiovascolare", [
      ["Sistema RAAS e ipertensione", ["ACE-inibitori e sartani ARB", "Calcio-antagonisti diidropiridinici"]],
      ["Beta-bloccanti e diuretici", ["Selettivita beta-1 cardiaca", "Diuretici dell'ansa e tiazidici"]],
      ["Antitrombotici", ["Eparina, LMWH e warfarin", "Anticoagulanti orali diretti DOAC"]]
    ]],
    ["Chemioterapia antimicrobica", [
      ["Inibitori parete cellulare", ["Penicilline e cefalosporine", "Glicopeptidi vancomicina"]],
      ["Inibitori sintesi proteica", ["Macrolidi e tetracicline", "Aminoglicosidi 30S"]],
      ["Antivirali mirati", ["Inibitori proteasi e integrasi", "Analoghi nucleosidici selettivi"]]
    ]]
  ]],
  ["Patologia", [
    ["Adattamenti e danno cellulare", [
      ["Risposte adattative", ["Ipertrofia, iperplasia e atrofia", "Metaplasia squamosa reversibile"]],
      ["Danno ischemico", ["Deplezione ATP e rigonfiamento idropico", "Danno da riperfusione ossidativa"]],
      ["Morte cellulare", ["Necrosi coagulativa e colliquativa", "Apoptosi caspasi-dipendente"]]
    ]],
    ["Infiammazione acuta e cronica", [
      ["Modificazioni vascolari", ["Vasodilatazione mediata da istamina/NO", "Essudato ricco di proteine"]],
      ["Reclutamento leucocitario", ["Selectine, integrine e diapedesi", "Fagocitosi e burst respiratorio"]],
      ["Riparazione tissutale", ["Angiogenesi VEGF e fibroblasti", "Granulomi immunologici e fibrosi"]]
    ]],
    ["Emodinamica e trombosi", [
      ["Edema ed emorragia", ["Pressione idrostatica vs oncotica", "Edema infiammatorio vs trasudato"]],
      ["Triade di Virchow", ["Lesione endoteliale e stasi", "Ipercoagulabilita e tromboembolia"]],
      ["Shock circolatorio", ["Shock ipovolemico e cardiogeno", "Shock settico distributivo"]]
    ]],
    ["Oncologia molecolare", [
      ["Basi genetiche", ["Oncogeni dominanti RAS/MYC", "Oncosoppressori TP53 e RB1"]],
      ["Progressione neoplastica", ["Evasione apoptotica e telomerasi", "Transizione epitelio-mesenchimale"]],
      ["Stadiazione clinica", ["Grado istologico di differenziazione", "Sistema TNM e metastatizzazione"]]
    ]]
  ]],
  ["Microbiologia", [
    ["Batteriologia medica", [
      ["Struttura batterica", ["Peptidoglicano Gram+ vs Gram-", "Endotossina LPS e capsula"]],
      ["Fattori di virulenza", ["Adesine, biofilm e esotossine", "Spore termoresistenti"]],
      ["Antibiotico-resistenza", ["Beta-lattamasi ESBL e carbapenemasi", "Mutazioni target ribosomiale"]]
    ]],
    ["Virologia clinica", [
      ["Classificazione virale", ["Virus a DNA vs RNA a polarita+", "Retrovirus e trascrittasi inversa"]],
      ["Ciclo replicativo", ["Adsorbimento recettoriale ed espressione", "Latenza erpetica e riattivazione"]],
      ["Diagnostica virologica", ["RT-PCR quantitativa real-time", "Sierologia IgM acuta vs IgG"]]
    ]],
    ["Micologia clinica", [
      ["Lieviti patogeni", ["Candida albicans invasiva", "Cryptococcus neoformans capsulato"]],
      ["Muffe opportunistiche", ["Aspergillus fumigatus polmonare", "Mucorales angiotropiche"]],
      ["Antimicotici", ["Azoli, polieni ed echinocandine", "Spettro d'azione e tossicita"]]
    ]],
    ["Controllo infezioni", [
      ["Infezioni correlate all'assistenza", ["Cateteri vascolari e polmonite VAP", "Sorveglianza microbiologica"]],
      ["Sterilizzazione e profilassi", ["Autoclave e disinfezione selettiva", "Immunoprofilassi attiva e passiva"]]
    ]]
  ]],
  ["Neuroscienze", [
    ["Trasmissione sinaptica", [
      ["Esocitosi presinaptica", ["Complesso SNARE e sinaptotagmina", "Quantizzazione vescicolare"]],
      ["Recettori postsinaptici", ["Canali AMPA e recettori NMDA", "Inibizione GABAergica e glicina"]],
      ["Integrazione somatica", ["Sommazione spaziale e temporale", "Potenziali EPSP e IPSP"]]
    ]],
    ["Sistemi sensoriali", [
      ["Via epicritica", ["Colonne dorsali e lemnisco mediale", "Nucleo talamic VPL e S1"]],
      ["Via termodolorifica", ["Fascio spinotalamico laterale", "Analgesia PAG e vie discendenti"]],
      ["Sistema visivo e uditivo", ["Retina, chiasma e corteccia V1", "Coclea, corpo trapezoide e A1"]]
    ]],
    ["Controllo motorio", [
      ["Via piramidale", ["Corteccia M1 e fascio corticospinale", "Segni di primo motoneurone"]],
      ["Gangli della base", ["Via diretta D1 e indiretta D2", "Modulazione nigrostriatale"]],
      ["Cervelletto e postura", ["Fibre parallele e cellule di Purkinje", "Equilibrio vestibolocerebellare"]]
    ]],
    ["Plasticita e memoria", [
      ["Potenziamento LTP", ["Ingresso Ca2+ e chinasi CaMKII", "Inserzione sinaptica recettori AMPA"]],
      ["Consolidamento mnestico", ["Circuito ippocampo-corticale", "Memoria dichiarativa vs procedurale"]]
    ]]
  ]],
  ["Immunologia", [
    ["Immunita innata", [
      ["Riconoscimento patogeni", ["Recettori Toll-like TLR e PAMP", "Inflammasoma e IL-1beta"]],
      ["Cellule effettrici", ["Neutrofili, macrofagi e cellule NK", "Cellule dendritiche presentanti APC"]],
      ["Sistema del complemento", ["Via classica, alternativa e lectinica", "Opsonizzazione C3b e complesso MAC"]]
    ]],
    ["Immunita adattativa", [
      ["Presentazione MHC", ["Classe MHC-I nucleata (CD8+)", "Classe MHC-II APC (CD4+)"]],
      ["Linfociti T helper", ["Polarizzazione Th1, Th2 e Th17", "Treg FOXP3 immunoregolatori"]],
      ["Risposta umorale B", ["Maturation d'affinita nei centri germinativi", "Classi anticorpali IgM, IgG, IgA, IgE"]]
    ]],
    ["Tolleranza e ipersensibilita", [
      ["Selezione timica", ["Selezione positiva e negativa T", "Anergia periferica"]],
      ["Ipersensibilita I-IV", ["Reazione anafilattica IgE-mediata", "Immuno-complessi III e ritardata IV"]]
    ]],
    ["Immunopatologia e vaccini", [
      ["Malattie autoimmuni", ["LES, artrite reumatoide e sclerosi", "Terapie biologiche anti-TNF"]],
      ["Immunizzazione moderna", ["Vaccini a mRNA e subunita", "Memoria sierologica a lungo termine"]]
    ]]
  ]],
  ["Genetica", [
    ["Struttura ed espressione", [
      ["Replicazione del DNA", ["DNA polimerasi 5'->3' ed elicasi", "Frammenti di Okazaki e telomerasi"]],
      ["Trascrizione e splicing", ["RNA polimerasi II e promotori", "Rimozione introni nello spliceosoma"]],
      ["Traduzione ribosomiale", ["Codice genetico a triplette e tRNA", "Modificazioni post-traduzionali"]]
    ]],
    ["Ereditarieta mendeliana", [
      ["Autosomica dominante", ["Penetranza incompleta ed espressivita", "Mutazioni gain-of-function"]],
      ["Autosomica recessiva", ["Portatori sani e consanguineita", "Deficit enzimatici metabolici"]],
      ["Eredita X-linked e mitocondriale", ["Trasmissione diaginica X-recessiva", "Eredita materna eteroplasmica"]]
    ]],
    ["Citogenetica clinica", [
      ["Anomalie numeriche", ["Trisomia 21, 18 e 13", "Monosomia X (Turner) e Klinefelter"]],
      ["Anomalie strutturali", ["Traslocazioni robertsoniane bilanciate", "Microdelezioni submicroscopiche"]]
    ]],
    ["Diagnostica molecolare", [
      ["Amplificazione e array", ["PCR quantitativa real-time", "CGH-array genomico"]],
      ["Sequenziamento NGS", ["Pannelli multigenici ed esoma WES", "Terapia genica CRISPR e ASO"]]
    ]]
  ]]
];

const LONG_MEDICINE_MARKDOWN = LONG_MEDICINE_CHAPTERS.map(([subj, branches]) => {
  const out = [`# ${subj}`];
  for (const [bTitle, subs] of branches) {
    out.push(`- ${bTitle}`);
    for (const [sTitle, leaves] of subs) {
      out.push(`  - ${sTitle}`);
      for (const leaf of leaves) out.push(`    - ${leaf}`);
    }
  }
  return out.join("\n");
}).join("\n\n---\n\n");

const CHAPTERS = [
  {
    id: "maps",
    idx: 1,
    tag: "01 / 06 · DA MARKDOWN A 10 MAPPE",
    title: "Incolla un intero corso, ottieni 10 mappe",
    sub: "Oltre 400 concetti in Markdown diventano 10 schede organizzate con un clic"
  },
  {
    id: "ocr",
    idx: 2,
    tag: "02 / 06 · PDF UNIVERSITARIO & OCR",
    title: "Da un compendio PDF alle nuove mappe",
    sub: "Leggi e importa pagine offline creando automaticamente nuove mappe strutturate"
  },
  {
    id: "understand",
    idx: 3,
    tag: "03 / 06 · ETIMOLOGIA & GOOGLE AI MODE",
    title: "Approfondisci e chiedi a Google AI Mode",
    sub: "Etimologia completa sul nodo oppure ricerca contestuale su Google gratis"
  },
  {
    id: "visual",
    idx: 4,
    tag: "04 / 06 · MAPPE VISUALI",
    title: "Da solo testo a mappa illustrata",
    sub: "Aggiungi illustrazioni anatomiche ad alta definizione sui rami chiave"
  },
  {
    id: "study",
    idx: 5,
    tag: "05 / 06 · FLASHCARD & 7 VISTE",
    title: "Ripassa e cambia prospettiva dal vivo",
    sub: "Flashcard con valutazione e stessa mappa in Organigramma, Albero e Kanban"
  },
  {
    id: "export",
    idx: 6,
    tag: "06 / 06 · EXPORT MARKDOWN & STUDIO",
    title: "Esporta in Markdown bilanciato",
    sub: "Moduli pronti per studiare, condividere o passare all’AI"
  }
];

const editorUrl = new URL(process.env.GLAUKA_EDITOR_URL || "http://127.0.0.1:5174/index.html");
if (!["127.0.0.1", "localhost"].includes(editorUrl.hostname) || editorUrl.protocol !== "http:") {
  throw Error("Il programma si apre solo su questo computer, all'indirizzo locale.");
}
const ORIGIN = editorUrl.origin;
const PORT = Number(editorUrl.port || 80);

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}
function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function studioStageHtml() {
  return `<!DOCTYPE html>
<html lang="it">
<head>
<meta charset="utf-8">
<title>Glauka Studio Promo</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${STAGE_W}px;
    height: ${STAGE_H}px;
    overflow: hidden;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, system-ui, sans-serif;
    background: #f5f7fe;
  }
  .studio-bg {
    position: relative;
    width: 100%;
    height: 100%;
    padding: 20px 40px 26px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    background:
      radial-gradient(ellipse 1040px 580px at 14% 8%, rgba(129, 140, 248, 0.17), transparent 65%),
      radial-gradient(ellipse 960px 560px at 88% 90%, rgba(167, 139, 250, 0.16), transparent 65%),
      linear-gradient(155deg, #fafbff 0%, #eff2fc 52%, #f5f3ff 100%);
  }
  .studio-header {
    width: ${APP_W}px;
    height: 76px;
    padding: 0 24px;
    border-radius: 18px;
    border: 1px solid rgba(99, 102, 241, 0.17);
    background: rgba(255, 255, 255, 0.90);
    backdrop-filter: blur(14px);
    box-shadow: 0 12px 30px -18px rgba(30, 27, 75, 0.25);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 24px;
    z-index: 20;
  }
  .studio-header-left { display: flex; align-items: center; gap: 16px; min-width: 0; }
  .studio-tag {
    flex: 0 0 auto;
    padding: 7px 14px;
    border-radius: 999px;
    background: linear-gradient(135deg, #4338ca, #6d28d9);
    color: #fff;
    font-size: 13px;
    font-weight: 800;
    letter-spacing: 0.06em;
    box-shadow: 0 6px 16px -6px rgba(79, 70, 229, 0.65);
  }
  .studio-title-wrap { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
  .studio-title { font-size: 23px; font-weight: 800; color: #14182a; letter-spacing: -0.025em; line-height: 1.12; }
  .studio-sub { font-size: 14.5px; font-weight: 500; color: #475569; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .studio-header-right { display: flex; flex-direction: column; align-items: flex-end; gap: 8px; flex: 0 0 auto; }
  .studio-brand { font-size: 15px; font-weight: 800; color: #4f46e5; letter-spacing: -0.02em; }
  .studio-progress-track { width: 210px; height: 6px; border-radius: 999px; background: #e2e8f0; overflow: hidden; }
  .studio-progress-fill { height: 100%; width: 0%; border-radius: 999px; background: linear-gradient(90deg, #4f46e5, #8b5cf6); }
  .studio-viewport {
    position: relative;
    width: ${APP_W}px;
    height: ${APP_H}px;
    perspective: 2200px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  #stage-card {
    position: relative;
    width: ${APP_W}px;
    height: ${APP_H}px;
    border-radius: 20px;
    overflow: hidden;
    background: #ffffff;
    border: 1px solid rgba(99, 102, 241, 0.22);
    box-shadow:
      0 32px 72px -20px rgba(30, 27, 75, 0.26),
      0 8px 20px -8px rgba(79, 70, 229, 0.14);
    transform-origin: center center;
    will-change: transform, opacity, filter;
  }
  #rig { position: absolute; left: 0; top: 0; width: ${APP_W}px; height: ${APP_H}px; transform-origin: 0 0; }
  iframe#glauka { display: block; width: ${APP_W}px; height: ${APP_H}px; border: 0; background: #ffffff; }

  /* Realistic PDF Document Viewer overlay for Scene 02 */
  #studio-pdf-viewer {
    position: absolute; inset: 0; z-index: 30;
    display: flex; flex-direction: column;
    background: #eef2f7;
    opacity: 0; visibility: hidden; pointer-events: none;
  }
  .pdf-chrome {
    flex: 0 0 54px; display: flex; align-items: center; justify-content: space-between;
    padding: 0 22px; background: #1e293b; color: #f8fafc;
    border-bottom: 1px solid rgba(255,255,255,0.1);
  }
  .pdf-chrome-left { display: flex; align-items: center; gap: 12px; font-size: 14.5px; font-weight: 700; }
  .pdf-pill {
    padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 700;
    background: #4f46e5; color: #fff;
  }
  .pdf-chrome-right { font-size: 13.5px; color: #cbd5e1; font-weight: 600; }
  #pdf-scroll-area {
    flex: 1 1 auto; overflow-y: hidden; padding: 24px 0;
    display: flex; flex-direction: column; align-items: center; gap: 22px;
    background: #334155;
  }
  #pdf-pages-track { display: flex; flex-direction: column; align-items: center; gap: 22px; will-change: transform; }
  .pdf-sheet {
    width: 760px; background: #fff; border-radius: 6px;
    box-shadow: 0 18px 40px rgba(0,0,0,0.38); overflow: hidden;
  }
  .pdf-sheet img { display: block; width: 100%; height: auto; }

  /* Realistic Google AI Mode browser preview overlay for Scene 03 */
  #studio-google-ai {
    position: absolute; inset: 0; z-index: 32;
    display: flex; align-items: center; justify-content: center;
    background: rgba(15, 23, 42, 0.28); backdrop-filter: blur(5px);
    opacity: 0; visibility: hidden; pointer-events: none;
  }
  .gai-window {
    width: 1280px; max-height: 874px; border-radius: 18px; overflow: hidden;
    background: #ffffff; border: 1px solid #e2e8f0;
    box-shadow: 0 32px 72px rgba(15, 23, 42, 0.28);
    display: flex; flex-direction: column;
  }
  .gai-toolbar {
    display: flex; align-items: center; gap: 12px; padding: 11px 18px;
    background: #f8fafc; border-bottom: 1px solid #e2e8f0;
  }
  .gai-dots { display: flex; gap: 7px; }
  .gai-dots span { width: 11px; height: 11px; border-radius: 50%; background: #cbd5e1; }
  .gai-dots span:nth-child(1) { background: #ef4444; }
  .gai-dots span:nth-child(2) { background: #f59e0b; }
  .gai-dots span:nth-child(3) { background: #10b981; }
  .gai-url {
    flex: 1 1 auto; padding: 6px 14px; border-radius: 999px;
    background: #ffffff; border: 1px solid #cbd5e1; color: #334155;
    font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .gai-body { padding: 20px 34px 24px; display: flex; flex-direction: column; gap: 14px; }
  .gai-search-bar {
    display: flex; align-items: center; justify-content: space-between; gap: 14px;
    padding: 12px 18px; border-radius: 18px; background: #f8fafc;
    border: 1.5px solid #c7d2fe; box-shadow: 0 8px 24px rgba(79, 70, 229, 0.08);
  }
  .gai-chip {
    flex: 0 0 auto; padding: 6px 14px; border-radius: 999px;
    background: linear-gradient(135deg, #2563eb, #6d28d9); color: #fff;
    font-size: 13px; font-weight: 700; letter-spacing: 0.02em;
  }
  #gai-query-text { flex: 1 1 auto; font-size: 16px; font-weight: 600; color: #0f172a; line-height: 1.35; }
  .gai-answer-card {
    padding: 18px 24px; border-radius: 16px;
    background: linear-gradient(160deg, #ffffff 0%, #f5f7ff 100%);
    border: 1px solid #dbeafe;
  }
  .gai-answer-head {
    display: flex; align-items: center; justify-content: space-between;
    margin-bottom: 10px; font-size: 12.5px; font-weight: 700; color: #2563eb;
  }
  #gai-answer-body { font-size: 14.8px; line-height: 1.55; color: #1e293b; }
  #gai-answer-body h4 { font-size: 16.5px; color: #1e1b4b; margin: 0 0 6px; }
  #gai-answer-body p { margin: 0 0 8px; }
  #gai-answer-body ul { padding-left: 20px; margin: 6px 0 10px; }
  #gai-answer-body li { margin: 5px 0; }
  .gai-takeaway {
    margin-top: 10px; padding: 10px 14px; border-radius: 10px;
    background: #eef2ff; border-left: 4px solid #4f46e5;
    font-size: 14px; color: #1e1b4b;
  }

  #studio-cursor {
    position: absolute; left: 0; top: 0; width: 28px; height: 28px;
    z-index: 999999; pointer-events: none;
    transform: translate(-100px, -100px);
    filter: drop-shadow(0 4px 8px rgba(15, 23, 42, 0.28));
  }
  #studio-ripple {
    position: absolute; left: 0; top: 0; width: 44px; height: 44px;
    margin-left: -22px; margin-top: -22px; border-radius: 999px;
    border: 2.5px solid #4f46e5; background: rgba(79, 70, 229, 0.16);
    pointer-events: none; opacity: 0; z-index: 999998;
    transform: translate(-100px, -100px) scale(0.35);
  }
  #studio-ripple.right { border-color: #7c3aed; background: rgba(124, 58, 237, 0.16); }

  /* Full-stage Intro & Outro cards cleanly cover entire 1920x1080 frame (zero header) */
  .studio-card {
    position: absolute; inset: 0; z-index: 50;
    display: flex; align-items: center; justify-content: center;
    background:
      radial-gradient(ellipse 840px 440px at 50% 42%, rgba(124, 58, 237, 0.09), transparent 72%),
      linear-gradient(155deg, #ffffff 0%, #f3f1ff 100%);
    pointer-events: none;
  }
  .studio-card-inner { display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; transform-origin: center center; }
  .studio-card-logo { width: 112px; height: 112px; margin-bottom: 20px; }
  .studio-card h1 { font-size: 94px; font-weight: 800; letter-spacing: -0.045em; line-height: 1; color: #1e1b4b; }
  #studio-end h1 { color: #4338ca; }
  .studio-card-claim { margin-top: 18px; font-size: 32px; font-weight: 700; letter-spacing: -0.025em; color: #312e81; }
</style>
</head>
<body>
  <div class="studio-bg">
    <header class="studio-header">
      <div class="studio-header-left">
        <span class="studio-tag" id="h-tag">${CHAPTERS[0].tag}</span>
        <div class="studio-title-wrap">
          <strong class="studio-title" id="h-title">${CHAPTERS[0].title}</strong>
          <span class="studio-sub" id="h-sub">${CHAPTERS[0].sub}</span>
        </div>
      </div>
      <div class="studio-header-right">
        <span class="studio-brand">glauka</span>
        <div class="studio-progress-track"><div class="studio-progress-fill" id="h-progress"></div></div>
      </div>
    </header>
    <div class="studio-viewport">
      <div id="stage-card">
        <div id="rig">
          <iframe id="glauka" name="glauka" title="Glauka" src="${ORIGIN}/index.html"></iframe>
        </div>
        <div id="studio-pdf-viewer">
          <div class="pdf-chrome">
            <div class="pdf-chrome-left">
              <span class="pdf-pill">PDF · MEDICINA · 24 PAGINE</span>
              <span>compendio-neurofisiologia.pdf</span>
            </div>
            <div class="pdf-chrome-right" id="pdf-page-counter">24 pagine · 1 / 24</div>
          </div>
          <div id="pdf-scroll-area">
            <div id="pdf-pages-track"></div>
          </div>
        </div>
        <div id="studio-google-ai">
          <div class="gai-window">
            <div class="gai-toolbar">
              <div class="gai-dots"><span></span><span></span><span></span></div>
              <div class="gai-url" id="gai-url-bar">https://www.google.com/search?udm=50&amp;q=…</div>
            </div>
            <div class="gai-body">
              <div class="gai-search-bar">
                <span class="gai-chip">✦ Google AI Mode</span>
                <div id="gai-query-text"></div>
              </div>
              <div class="gai-answer-card">
                <div class="gai-answer-head">
                  <span>Risposta AI Mode · Prompt generato automaticamente da Glauka</span>
                  <span>Gratis · Zero chiavi API</span>
                </div>
                <div id="gai-answer-body"></div>
              </div>
            </div>
          </div>
        </div>
        <div id="studio-ripple"></div>
        <svg id="studio-cursor" viewBox="0 0 28 28" fill="none">
          <path d="M5 3.5L22.5 13.8L14.2 15.8L11.2 23.8L5 3.5Z" fill="#1e1b4b" stroke="#ffffff" stroke-width="2" stroke-linejoin="round"/>
        </svg>
      </div>
    </div>
  </div>
  <div class="studio-card" id="studio-open">
    <div class="studio-card-inner" id="studio-open-inner">
      <svg class="studio-card-logo" viewBox="0 0 30 30" fill="none" stroke="#6441df" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.76 8.28h5.88v5.88H5.76zM18.36 4.08h5.88v5.88h-5.88zM18.36 19.2h5.88v5.88h-5.88zM11.64 10.8l6.72-4.2m-6.72 4.2 6.72 10.92"/></svg>
      <h1>Glauka</h1>
      <p class="studio-card-claim">Studia più veloce. Tutto offline.</p>
    </div>
  </div>
  <div class="studio-card" id="studio-end" style="opacity:0;visibility:hidden">
    <div class="studio-card-inner" id="studio-end-inner">
      <svg class="studio-card-logo" viewBox="0 0 30 30" fill="none" stroke="#6441df" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.76 8.28h5.88v5.88H5.76zM18.36 4.08h5.88v5.88h-5.88zM18.36 19.2h5.88v5.88h-5.88zM11.64 10.8l6.72-4.2m-6.72 4.2 6.72 10.92"/></svg>
      <h1>glauka.it</h1>
      <p class="studio-card-claim">Gratis e offline su PC e Android</p>
    </div>
  </div>
</body>
</html>`;
}

function portOpen(port) {
  return new Promise((resolve) => {
    const req = http.get({ hostname: "127.0.0.1", port, path: "/index.html", timeout: 1500 }, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on("error", () => resolve(false));
    req.on("timeout", () => { req.destroy(); resolve(false); });
  });
}

function startServer(port) {
  const attempts = [
    ["py", ["-3", "scripts/dev/serve.py", "macos", "--port", String(port)]],
    ["python", ["scripts/dev/serve.py", "macos", "--port", String(port)]],
    ["python3", ["scripts/dev/serve.py", "macos", "--port", String(port)]]
  ];
  let last = "Python non trovato";
  for (const [cmd, args] of attempts) {
    try {
      const child = spawn(cmd, args, { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
      let log = "";
      child.stdout.on("data", (d) => { log += d.toString(); });
      child.stderr.on("data", (d) => { log += d.toString(); });
      child.log = () => log;
      return child;
    } catch (error) {
      last = error.message;
    }
  }
  throw Error(last);
}

async function waitForServer(port, child) {
  const started = Date.now();
  while (Date.now() - started < 240000) {
    if (await portOpen(port)) return;
    if (child && child.exitCode != null) {
      throw Error("Il programma locale si è chiuso prima di aprirsi.\n" + child.log().slice(-2000));
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw Error("Il programma locale non si è aperto in tempo.");
}

function killServer(child) {
  if (!child || child.killed || child.exitCode != null) return;
  try { child.kill(); } catch { /* already gone */ }
}

function requireTools() {
  for (const [label, filePath] of [
    ["la mappa di esempio", MAP_FILE],
    ["l'immagine sinapsi", SYNAPSE_IMG],
    ["l'immagine encefalo", BRAIN_IMG],
    ["l'immagine neurone", NEURON_IMG],
    ["l'immagine cuore autonomo", HEART_IMG],
    ["il PDF medico", MEDICINE_PDF],
    ["lo script serve.py", SERVE]
  ]) {
    if (!fs.existsSync(filePath)) throw Error("Manca " + label + ": " + filePath);
  }
  const ff = spawnSync("ffmpeg", ["-version"], { encoding: "utf8" });
  if (ff.status !== 0) throw Error("Sul computer manca FFmpeg, che serve a creare il video.");
  fs.mkdirSync(MEDIA, { recursive: true });
}

async function main() {
  requireTools();
  const project = JSON.parse(fs.readFileSync(MAP_FILE, "utf8"));
  const anatomyB64 = {
    synapse: fs.readFileSync(SYNAPSE_IMG).toString("base64"),
    brain: fs.readFileSync(BRAIN_IMG).toString("base64"),
    neuron: fs.readFileSync(NEURON_IMG).toString("base64"),
    heart: fs.readFileSync(HEART_IMG).toString("base64")
  };
  const medicinePdfBase64 = fs.readFileSync(MEDICINE_PDF).toString("base64");

  let server = null;
  const startedHere = !(await portOpen(PORT));
  if (startedHere) {
    console.log("Apro il programma su questo computer…");
    server = startServer(PORT);
    try {
      await waitForServer(PORT, server);
    } catch (error) {
      killServer(server);
      throw error;
    }
  } else {
    console.log("Il programma è già aperto su questo computer.");
  }

  const clicks = [];
  const errors = [];
  let frames = 0;
  let currentScene = 0;
  let sceneSubProgress = 0;
  let promoEncoder = null;
  let promoErr = "";
  const tmpPromo = path.join(os.tmpdir(), "glauka-promo-studio.mp4");
  const outPromo = path.join(MEDIA, "glauka-promo-spot.mp4");

  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
    args: [
      "--mute-audio",
      "--no-sandbox",
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--disable-dev-shm-usage",
      "--force-device-scale-factor=1"
    ]
  });

  try {
    const page = await browser.newPage({
      viewport: { width: STAGE_W, height: STAGE_H },
      deviceScaleFactor: 1,
      locale: "it-IT",
      reducedMotion: "reduce"
    });
    page.on("pageerror", (err) => errors.push(String(err)));

    await page.route("**/*", (route) => {
      let host = "";
      try { host = new URL(route.request().url()).hostname; } catch { host = ""; }
      const proto = route.request().url().split(":")[0];
      if (proto === "data" || proto === "blob" || host === "127.0.0.1" || host === "localhost") return route.continue();
      return route.abort();
    });

    await page.route(ORIGIN + "/__promo_studio__.html", (route) => {
      route.fulfill({ contentType: "text/html; charset=utf-8", body: studioStageHtml() });
    });

    await page.addInitScript(() => {
      try { localStorage.setItem("nm6_welcome_seen", "1"); } catch { /* private page */ }

      window.SpeechSynthesisUtterance = class SpeechSynthesisUtterance {
        constructor(text = "") {
          this.text = String(text || "");
          this.lang = "it-IT";
          this.rate = 1;
          this.pitch = 1;
          this.volume = 0;
          this.voice = null;
          this.onstart = null;
          this.onend = null;
          this.onerror = null;
          this.onboundary = null;
        }
      };
      const silentSynth = {
        speaking: false, pending: false, paused: false, onvoiceschanged: null,
        getVoices() { return [{ name: "Italiano (Locale)", lang: "it-IT", localService: true, default: true, voiceURI: "glauka-local-it" }]; },
        addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; },
        cancel() { this.speaking = false; this.paused = false; },
        pause() { this.paused = true; },
        resume() { this.paused = false; },
        speak(u) { this.speaking = true; try { u?.onstart?.(); } catch {} }
      };
      try { Object.defineProperty(window, "speechSynthesis", { configurable: true, writable: true, value: silentSynth }); }
      catch { window.speechSynthesis = silentSynth; }

      class SilentAudio {
        constructor() { this.muted = true; this.volume = 0; this.paused = true; this.currentTime = 0; this.duration = 4; this.playbackRate = 1; this.src = ""; }
        play() { this.paused = false; return Promise.resolve(); }
        pause() { this.paused = true; }
        load() {}
        addEventListener() {}
        removeEventListener() {}
      }
      window.Audio = SilentAudio;
      if (window.HTMLMediaElement?.prototype?.play) {
        window.HTMLMediaElement.prototype.play = function () { this.muted = true; this.volume = 0; return Promise.resolve(); };
      }

      const desktop = {
        productStatus: () => ({ plan: "pro", owner: false }),
        productActivate: () => ({ plan: "pro", owner: false }),
        productLogout: () => ({ plan: "free" }),
        readWorkspace: async () => null,
        readEditorPreferences: async () => null,
        readAISettings: async () => null,
        readAISecret: async () => ({}),
        writeWorkspace: async () => true,
        onExternalFile: () => {}
      };
      window.neuromapDesktop = Object.assign(window.neuromapDesktop || {}, desktop);

      window.open = function (url) {
        window.__glaukaOpened = String(url || "");
        return null;
      };
    });

    await page.goto(ORIGIN + "/__promo_studio__.html", { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => {
      const win = document.getElementById("glauka")?.contentWindow;
      return !!(win?.neuroMapApp?.renderer && win?.neuroMapApp?.importFile && win?.NeuroMapUISkin && win?.GlaukaI18n?.ready);
    }, { timeout: 60000 });

    if (!DRY_RUN) {
      console.log("Registro lo spot Glauka Studio 1080p@30fps…");
      promoEncoder = spawn("ffmpeg", [
        "-hide_banner", "-loglevel", "error", "-y",
        "-f", "image2pipe", "-vcodec", "mjpeg", "-framerate", String(FPS), "-i", "pipe:0",
        "-an", "-vf", "scale=1920:1080:flags=lanczos", "-c:v", "libx264", "-threads", "4",
        "-preset", "fast", "-crf", "17", "-pix_fmt", "yuv420p", "-movflags", "+faststart", tmpPromo
      ], { stdio: ["pipe", "ignore", "pipe"] });
      promoEncoder.stderr.on("data", (d) => { promoErr += d.toString(); });
    }
    const promoDone = promoEncoder ? once(promoEncoder, "close") : Promise.resolve([0]);

    let rig = { scale: 1, tx: 0, ty: 0 };
    let curX = APP_W * 0.5;
    let curY = APP_H * 0.5;

    function rigFor(x, y, zoomFactor = 1.0) {
      const z = clamp(zoomFactor, 1.0, 1.45);
      const tx = clamp(APP_W / 2 - x * z, APP_W - APP_W * z, 0);
      const ty = clamp(APP_H / 2 - y * z, APP_H - APP_H * z, 0);
      return { scale: z, tx, ty };
    }

    async function applyRig() {
      await page.evaluate((r) => {
        document.getElementById("rig").style.transform =
          `translate(${r.tx.toFixed(2)}px, ${r.ty.toFixed(2)}px) scale(${r.scale.toFixed(4)})`;
      }, rig);
    }

    function toCard(x, y) {
      return { x: rig.tx + x * rig.scale, y: rig.ty + y * rig.scale };
    }

    async function setStageTransform({ scale = 1, rx = 0, ry = 0, opacity = 1, blur = 0 } = {}) {
      await page.evaluate(({ scale, rx, ry, opacity, blur }) => {
        const card = document.getElementById("stage-card");
        card.style.transform = `scale(${scale.toFixed(4)}) rotateX(${rx.toFixed(3)}deg) rotateY(${ry.toFixed(3)}deg)`;
        card.style.opacity = String(opacity);
        card.style.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : "none";
      }, { scale, rx, ry, opacity, blur });
    }

    async function setCursor(x, y) {
      curX = x;
      curY = y;
      await page.evaluate(([cx, cy]) => {
        document.getElementById("studio-cursor").style.transform = `translate(${Math.round(cx)}px, ${Math.round(cy)}px)`;
      }, [x, y]);
    }

    async function setRipple(x, y, progress, right = false) {
      await page.evaluate(([rx, ry, p, isRight]) => {
        const el = document.getElementById("studio-ripple");
        el.classList.toggle("right", !!isRight);
        if (p <= 0 || p >= 1) {
          el.style.opacity = "0";
          el.style.transform = "translate(-100px, -100px) scale(0.35)";
          return;
        }
        el.style.opacity = String(((1 - p) * 0.90).toFixed(3));
        el.style.transform = `translate(${Math.round(rx)}px, ${Math.round(ry)}px) scale(${(0.4 + p * 1.25).toFixed(3)})`;
      }, [x, y, progress, right]);
    }

    function computeProgressPct() {
      if (currentScene < 1) return 0;
      const done = clamp(currentScene - 1, 0, TOTAL_SCENES - 1);
      return clamp(((done + sceneSubProgress) / TOTAL_SCENES) * 100, 0, 100);
    }

    async function snapFrame(progressHint = null) {
      if (errors.length) throw Error("Errore nell'editor: " + errors.slice(0, 3).join("; "));
      if (progressHint != null) sceneSubProgress = clamp(progressHint, 0, 1);
      await page.evaluate((pct) => {
        const fill = document.getElementById("h-progress");
        if (fill) fill.style.width = pct.toFixed(2) + "%";
      }, computeProgressPct());
      if (!DRY_RUN) {
        const data = await page.screenshot({ type: "jpeg", quality: 95, animations: "disabled", caret: "hide", timeout: 20000 });
        if (!promoEncoder.stdin.write(data)) await once(promoEncoder.stdin, "drain");
      }
      frames++;
      if (!DRY_RUN && frames % 60 === 0) {
        console.log("Secondi registrati: " + (frames / FPS).toFixed(1) + "s (Scena " + (currentScene || "Intro/Outro") + ")");
      }
    }

    async function animateRig(target, count = 13, progressRange = null) {
      const n = DRY_RUN ? 2 : Math.max(1, count);
      const from = { ...rig };
      for (let i = 1; i <= n; i++) {
        const e = easeInOutCubic(i / n);
        rig = {
          scale: from.scale + (target.scale - from.scale) * e,
          tx: from.tx + (target.tx - from.tx) * e,
          ty: from.ty + (target.ty - from.ty) * e
        };
        await applyRig();
        const wobble = Math.sin(Math.PI * e);
        await setStageTransform({ scale: 1, rx: wobble * 0.45, ry: wobble * -0.55 });
        const p = progressRange ? progressRange[0] + (progressRange[1] - progressRange[0]) * (i / n) : null;
        await snapFrame(p);
      }
      await setStageTransform({ scale: 1, rx: 0, ry: 0 });
    }

    async function resetRig(count = 11) {
      await animateRig({ scale: 1, tx: 0, ty: 0 }, count);
    }

    async function holdBeat(seconds, opts = {}, progressRange = null) {
      const sec = clamp(seconds, 0.12, 2.2);
      const n = DRY_RUN ? 2 : Math.max(1, Math.round(sec * FPS));
      const baseRig = { ...rig };
      const dz = opts.dz !== undefined ? opts.dz : 0.008;
      const dx = opts.dx !== undefined ? opts.dx : 0;
      for (let i = 1; i <= n; i++) {
        const t = easeInOutCubic(i / n);
        const s = clamp(baseRig.scale + dz * t, 1.0, 1.48);
        const cx = (APP_W / 2 - baseRig.tx) / baseRig.scale + dx * t;
        const cy = (APP_H / 2 - baseRig.ty) / baseRig.scale;
        rig = {
          scale: s,
          tx: clamp(APP_W / 2 - cx * s, APP_W - APP_W * s, 0),
          ty: clamp(APP_H / 2 - cy * s, APP_H - APP_H * s, 0)
        };
        await applyRig();
        const p = progressRange ? progressRange[0] + (progressRange[1] - progressRange[0]) * (i / n) : null;
        await snapFrame(p);
      }
    }

    async function elementRect(selector) {
      return page.evaluate((sel) => {
        const doc = document.getElementById("glauka").contentDocument;
        const el = doc.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        if (r.width < 2 && r.height < 2) return null;
        return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height, x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
      }, selector);
    }

    async function elementCenter(selector) {
      const r = await elementRect(selector);
      return r ? { x: r.x, y: r.y } : null;
    }

    async function focusRig(selector, zoomFactor = 1.22, count = 13) {
      const r = await elementRect(selector);
      if (!r) return null;
      await animateRig(rigFor(r.x, r.y, zoomFactor), count);
      return r;
    }

    async function glideTo(x, y, count = 12, withTilt = true) {
      const n = DRY_RUN ? 2 : Math.max(7, count);
      const spot = toCard(x, y);
      const sx = curX;
      const sy = curY;
      for (let i = 1; i <= n; i++) {
        const e = easeInOutCubic(i / n);
        const nx = sx + (spot.x - sx) * e;
        const ny = sy + (spot.y - sy) * e - Math.sin(Math.PI * e) * 10;
        await setCursor(nx, ny);
        if (withTilt) {
          const rx = ((ny / APP_H) - 0.5) * -1.2;
          const ry = ((nx / APP_W) - 0.5) * 1.5;
          await setStageTransform({ scale: 1, rx, ry });
        }
        await snapFrame();
      }
      if (withTilt) await setStageTransform({ scale: 1, rx: 0, ry: 0 });
    }

    async function ripple(right = false) {
      const n = DRY_RUN ? 1 : 6;
      for (let i = 1; i <= n; i++) {
        await setRipple(curX, curY, i / n, right);
        await snapFrame();
      }
      await setRipple(0, 0, 0, false);
    }

    function rememberClick(x, y, label) {
      clicks.push({ t: Number((frames / FPS).toFixed(3)), x: Math.round(x), y: Math.round(y), label });
    }

    async function clickSmooth(selector, label, options = {}) {
      await dismissBlockers();
      await page.evaluate((sel) => {
        document.getElementById("glauka").contentDocument.querySelector(sel)?.scrollIntoView({ block: "center", inline: "nearest" });
      }, selector);
      const pt = await elementCenter(selector);
      if (!pt) throw Error("Non trovo il comando: " + (label || selector));
      await glideTo(pt.x, pt.y, options.moveFrames || 12, options.tilt !== false);
      rememberClick(pt.x, pt.y, label || selector);
      await page.frameLocator("#glauka").locator(selector).click(options.right ? { button: "right", timeout: 8000 } : { timeout: 8000 });
      await setStageTransform({ scale: 1, rx: 0, ry: 0 });
      await ripple(!!options.right);
      return pt;
    }

    async function clickInside(rootSelector, name, label, options = {}) {
      const found = await page.evaluate(({ rootSelector, wanted }) => {
        const doc = document.getElementById("glauka").contentDocument;
        const root = doc.querySelector(rootSelector);
        if (!root) return { ok: false, reason: "manca " + rootSelector };
        const buttons = [...root.querySelectorAll("button")];
        const el = buttons.find((b) => (b.innerText || b.textContent || "").replace(/\s+/g, " ").trim() === wanted);
        if (!el) return { ok: false, reason: "manca " + wanted };
        el.scrollIntoView({ block: "center", inline: "nearest" });
        const r = el.getBoundingClientRect();
        el.dataset.promoTarget = wanted;
        return { ok: true, x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
      }, { rootSelector, wanted: name });
      if (!found.ok) throw Error("Non trovo «" + name + "»: " + found.reason);
      await glideTo(found.x, found.y, options.moveFrames || 12);
      rememberClick(found.x, found.y, label || name);
      await page.evaluate((wanted) => {
        const doc = document.getElementById("glauka").contentDocument;
        doc.querySelector(`[data-promo-target="${wanted}"]`)?.click();
      }, name);
      await setStageTransform({ scale: 1, rx: 0, ry: 0 });
      await ripple(false);
    }

    async function setHeader(ch) {
      currentScene = ch.idx;
      sceneSubProgress = 0;
      await page.evaluate((c) => {
        document.getElementById("h-tag").textContent = c.tag;
        document.getElementById("h-title").textContent = c.title;
        document.getElementById("h-sub").textContent = c.sub;
      }, ch);
    }

    async function sceneTransition(loadFn, nextChapter) {
      const nOut = DRY_RUN ? 2 : 6;
      for (let i = 1; i <= nOut; i++) {
        const e = easeInOutCubic(i / nOut);
        await setStageTransform({ scale: 1 - 0.045 * e, rx: 2.2 * e, ry: 0, opacity: 1 - 0.85 * e, blur: 5 * e });
        await snapFrame();
      }
      rig = { scale: 1, tx: 0, ty: 0 };
      await applyRig();
      await setHeader(nextChapter);
      await loadFn();
      const nIn = DRY_RUN ? 2 : 7;
      for (let i = 1; i <= nIn; i++) {
        const e = easeOutCubic(i / nIn);
        await setStageTransform({ scale: 0.955 + 0.045 * e, rx: -1.8 * (1 - e), ry: 0, opacity: 0.15 + 0.85 * e, blur: 4 * (1 - e) });
        await snapFrame(0.05 * (i / nIn));
      }
      await setStageTransform({ scale: 1, rx: 0, ry: 0, opacity: 1, blur: 0 });
    }

    async function zoomCanvasToNode(nodeId, zoomMul = 1.45, screenXFrac = 0.5, screenYFrac = 0.5, count = 15, yOffsetWorld = 0) {
      const plan = await page.evaluate(({ id, zMul, xf, yf, yOff }) => {
        const win = document.getElementById("glauka").contentWindow;
        const app = win.neuroMapApp;
        const lay = app.layout.getLayout(id);
        if (!lay) return null;
        const sz = app.renderer.camera.zoom;
        const ez = Math.min(1.68, Math.max(1.12, zMul));
        return { wx: lay.x, wy: lay.y + yOff, sz, sx: app.renderer.camera.x, sy: app.renderer.camera.y, ez, ex: win.innerWidth * xf - lay.x * ez, ey: win.innerHeight * yf - (lay.y + yOff) * ez };
      }, { id: nodeId, zMul: zoomMul, xf: screenXFrac, yf: screenYFrac, yOff: yOffsetWorld });
      if (!plan) return;
      const n = DRY_RUN ? 2 : Math.max(1, count);
      for (let i = 1; i <= n; i++) {
        const e = easeInOutCubic(i / n);
        await page.evaluate(({ d, e }) => {
          const win = document.getElementById("glauka").contentWindow;
          const c = win.neuroMapApp.renderer.camera;
          c.zoom = d.sz + (d.ez - d.sz) * e;
          c.x = d.sx + (d.ex - d.sx) * e;
          c.y = d.sy + (d.ey - d.sy) * e;
          win.neuroMapApp.requestRender();
        }, { d: plan, e });
        await setStageTransform({ scale: 1, rx: 0.55 * Math.sin(e * Math.PI), ry: -0.8 * Math.sin(e * Math.PI) });
        await snapFrame();
      }
      await setStageTransform({ scale: 1, rx: 0, ry: 0 });
    }

    async function nodePoint(nodeId) {
      return page.evaluate((id) => {
        const win = document.getElementById("glauka").contentWindow;
        const app = win.neuroMapApp;
        const lay = app.layout.getLayout(id);
        const c = app.renderer.camera;
        if (!lay || !c) return null;
        const r = win.document.getElementById("mindmap-canvas").getBoundingClientRect();
        return { x: Math.round(r.left + lay.x * c.zoom + c.x), y: Math.round(r.top + lay.y * c.zoom + c.y) };
      }, nodeId);
    }

    async function openNodeMenu(nodeId) {
      const pt = await nodePoint(nodeId);
      if (!pt) throw Error("Nodo non visibile per menu contestuale: " + nodeId);
      await glideTo(pt.x, pt.y, 12);
      rememberClick(pt.x, pt.y, "Menu del nodo");
      await page.evaluate(({ id, x, y }) => {
        const win = document.getElementById("glauka").contentWindow;
        const node = win.neuroMapApp.state.findNode(id);
        win.neuroMapApp.showContextMenu(x, y, { type: "node", item: node });
        for (const det of win.document.querySelectorAll("#context-menu details")) det.open = true;
      }, { id: nodeId, x: pt.x, y: pt.y });
      await setStageTransform({ scale: 1, rx: 0, ry: 0 });
      await ripple(true);
      return pt;
    }

    async function animateOverlay(id, innerId, options) {
      const n = DRY_RUN ? 2 : Math.max(1, options.frames);
      const { fromOpacity, toOpacity, fromScale = 1, toScale = 1 } = options;
      for (let i = 1; i <= n; i++) {
        const e = easeOutCubic(i / n);
        const opacity = fromOpacity + (toOpacity - fromOpacity) * e;
        const scale = fromScale + (toScale - fromScale) * e;
        await page.evaluate(([oid, iid, op, sc]) => {
          const el = document.getElementById(oid);
          const inner = document.getElementById(iid);
          el.style.opacity = String(op.toFixed(3));
          el.style.visibility = op > 0.02 ? "visible" : "hidden";
          if (inner) inner.style.transform = `scale(${sc.toFixed(4)})`;
        }, [id, innerId, opacity, scale]);
        await snapFrame();
      }
    }

    async function assertNoLicense() {
      const open = await page.evaluate(() => {
        const doc = document.getElementById("glauka").contentDocument;
        return ["nm6-plan-modal", "license"].some((id) => {
          const el = doc.getElementById(id);
          return !!(el && !el.classList.contains("hidden") && el.hidden !== true);
        });
      });
      if (open) throw Error("È comparsa la finestra della licenza.");
    }

    async function dismissBlockers() {
      await page.evaluate(() => {
        const win = document.getElementById("glauka").contentWindow;
        if (win.nmProduct) {
          win.nmProduct.isPro = () => true;
          win.nmProduct.open = () => {};
          win.nmProduct.guard = () => true;
          win.nmProduct.close?.();
        }
        win.document.querySelectorAll(".nm6-shade").forEach((el) => el.classList.add("hidden"));
      });
    }

    async function hideFloating() {
      await dismissBlockers();
      await page.evaluate(() => {
        const doc = document.getElementById("glauka").contentDocument;
        const win = document.getElementById("glauka").contentWindow;
        const app = win.neuroMapApp;
        app.hideMenus?.();
        clearTimeout(app.toastTimer);
        clearTimeout(app.toastFadeTimer);
        doc.getElementById("toast-notification")?.classList.add("hidden");
        app.aiStudio && (app.aiStudio.preview = null);
        try { app.aiStudio?.stopSpeech?.(); } catch {}
        doc.getElementById("ai-explain-panel")?.classList.add("hidden");
        doc.getElementById("nm-ai-studio")?.classList.add("hidden");
        doc.getElementById("flash-modal")?.classList.add("hidden");
        doc.getElementById("paste-modal")?.classList.add("hidden");
        doc.getElementById("find-overlay")?.classList.add("hidden");
        doc.getElementById("context-menu")?.classList.add("hidden");
        app.state.selectedImageId = null;
        app.updateImageControls?.();
        doc.getElementById("image-controls")?.classList.add("hidden");
        const learn = doc.getElementById("nm-learn-panel");
        if (learn) learn.hidden = true;
        const share = doc.getElementById("nm-map-share");
        if (share) share.hidden = true;
        const shade = doc.querySelector(".nm-export-shade");
        if (shade) shade.hidden = true;
        const ocr = doc.getElementById("nm-ocr");
        if (ocr) ocr.hidden = true;
        app.nm62CloseAssets?.();
        doc.getElementById("gl-paste-studio")?.remove();
        doc.getElementById("nm-creative-library-hub")?.remove();
        doc.querySelectorAll(".nm-creative-shade").forEach((el) => el.remove());
        app._nmKnowledge?.close?.();
        doc.querySelector(".hud-bottom-left")?.classList.add("hidden");
      });
      await page.evaluate(() => {
        for (const oid of ["studio-pdf-viewer", "studio-google-ai"]) {
          const el = document.getElementById(oid);
          if (el) { el.style.opacity = "0"; el.style.visibility = "hidden"; }
        }
      });
    }

    async function resetCleanMap({ stripIcons = false, seedStudy = true } = {}) {
      return page.evaluate(async ({ loaded, stripIcons, seedStudy }) => {
        const win = document.getElementById("glauka").contentWindow;
        const app = win.neuroMapApp;
        win.NeuroMapLinkedViews?.setMode?.(app, "mindmap");
        app.tabs = [];
        await app.importFile(new win.File([JSON.stringify(loaded)], "sistema-nervoso.glauka.json", { type: "application/json" }), { newTab: true });
        win.NM615.setTheme("white");
        win.NeuroMapUISkin.set({ theme: "prisma" });
        win.document.querySelectorAll(".nm6-shade").forEach((el) => el.classList.add("hidden"));

        if (stripIcons) {
          for (const n of app.state.getAllNodesIncludingCollapsed()) {
            n.illustration = null;
            n.objectArt = null;
            n.markers = [];
          }
          app.state.images = [];
        }

        const nodes = app.state.getAllNodesIncludingCollapsed();
        const byText = (re) => nodes.find((n) => re.test(n.text || ""));
        const sourceNode = byText(/neuroni e sinapsi/i) || nodes[1];
        const brainNode = byText(/encefalo/i) || nodes[2] || sourceNode;
        const cardNode1 = byText(/impulso elettrico/i) || sourceNode;

        if (seedStudy) {
          if (sourceNode && win.NeuroMapSourceCore?.attach) {
            win.NeuroMapSourceCore.attach(sourceNode, {
              id: "src_sinapsi01",
              kind: "text",
              title: "Compendio di Neurofisiologia",
              quote: "La sinapsi è la giunzione specializzata in cui un neurone trasmette l’impulso al neurone successivo.",
              createdAt: new Date().toISOString()
            });
          }
          app.studyCards = [
            {
              id: "promo-card-1",
              sourceTabId: app.activeTabId,
              sourceNodeId: cardNode1.id,
              breadcrumb: "Neuroni e sinapsi",
              question: "Come passa il segnale da un neurone all’altro?",
              answer: "Attraverso la sinapsi: l’ingresso di Ca2+ fonde le vescicole sinaptiche liberando neurotrasmettitori nella fessura sinaptica.",
              sourceSignature: app.v5Signature(cardNode1, app.state),
              srStatus: 0,
              sr: { dueAt: 0, lastReviewedAt: 0, intervalDays: 0, reviews: 0, lapses: 0 }
            },
            {
              id: "promo-card-2",
              sourceTabId: app.activeTabId,
              sourceNodeId: brainNode.id,
              breadcrumb: "Encefalo",
              question: "Qual è la funzione principale dell’encefalo?",
              answer: "Integrare gli stimoli sensoriali, coordinare il movimento volontario e gestire memoria, linguaggio e funzioni cognitive.",
              sourceSignature: app.v5Signature(brainNode, app.state),
              srStatus: 0,
              sr: { dueAt: 0, lastReviewedAt: 0, intervalDays: 0, reviews: 0, lapses: 0 }
            }
          ];
        }

        if (win.nmProduct) {
          win.nmProduct.isPro = () => true;
          win.nmProduct.open = () => {};
          win.nmProduct.guard = () => true;
          win.nmProduct.close?.();
        }
        win.document.getElementById("nm6-plan-modal")?.classList.add("hidden");
        win.document.getElementById("license")?.classList.add("hidden");
        win.document.getElementById("nm6-welcome")?.classList.add("hidden");
        app.recalculateAndRender();
        app.renderTabBar?.();
        app.fitToScreen();
        app.requestRender();
        await win.document.fonts.ready;
        return {
          root: app.state.root.id,
          source: sourceNode?.id || "",
          cns: byText(/sistema centrale|snc/i)?.id || "",
          motor: byText(/controllo motorio/i)?.id || "",
          autonomo: byText(/sistema autonomo/i)?.id || ""
        };
      }, { loaded: project, stripIcons, seedStudy });
    }

    // --- Initial Setup with Glauka Studio Prisma theme ---
    console.log("Carico l'editor in tema Prisma…");
    const ids = await resetCleanMap({ stripIcons: false, seedStudy: true });
    if (!ids.source) throw Error("Nella mappa non c'è il nodo delle sinapsi.");

    await page.waitForTimeout(180);
    await applyRig();
    await setCursor(APP_W * 0.55, APP_H * 0.50);

    // =========================================================================
    // INTRO (~1.8s, full-stage Glauka card — ZERO studio-header visible)
    // =========================================================================
    console.log("Intro…");
    await setHeader(CHAPTERS[0]);
    await animateOverlay("studio-open", "studio-open-inner", { fromOpacity: 0.90, toOpacity: 1, fromScale: 0.96, toScale: 1.0, frames: 12 });
    await animateOverlay("studio-open", "studio-open-inner", { fromOpacity: 1, toOpacity: 1, fromScale: 1.0, toScale: 1.016, frames: 28 });
    await animateOverlay("studio-open", "studio-open-inner", { fromOpacity: 1, toOpacity: 0, fromScale: 1.016, toScale: 1.028, frames: 12 });

    // =========================================================================
    // 01 / 06 · DA MARKDOWN (~410 nodi) A 10 MAPPE + CAMBIO DISPOSIZIONE VISIBILE
    // =========================================================================
    console.log("Scena 01…");
    await clickSmooth("#btn-menu-file", "File", { moveFrames: 9 });
    await page.evaluate(() => document.getElementById("glauka").contentDocument.getElementById("dropdown-file")?.classList.remove("hidden"));
    await clickSmooth("#btn-import-paste", "Importa testo / Markdown", { moveFrames: 10 });
    await page.frameLocator("#glauka").locator("#paste-modal").waitFor({ state: "visible", timeout: 8000 });

    // Fill the HUGE 410-node Medical Markdown immediately + defer commitPastedMaps
    await page.evaluate((md) => {
      const win = document.getElementById("glauka").contentWindow;
      const box = win.document.getElementById("paste-modal-textarea");
      box.value = md;
      box.scrollTop = 0;
      if (!win.__promoRealCommit) win.__promoRealCommit = win.NM615.commitPastedMaps;
      win.NM615.commitPastedMaps = function (app, plan) {
        win.__promoPendingPlan = plan;
        return 0;
      };
    }, LONG_MEDICINE_MARKDOWN);

    await focusRig("#paste-modal .modal-card", 1.12, 10);
    await holdBeat(0.35, { dz: 0.004 }, [0.05, 0.10]);
    const maxPasteScroll = await page.evaluate(() => {
      const box = document.getElementById("glauka").contentDocument.getElementById("paste-modal-textarea");
      return Math.max(0, box.scrollHeight - box.clientHeight);
    });
    const scrollFrames = DRY_RUN ? 2 : 42;
    for (let i = 1; i <= scrollFrames; i++) {
      const top = Math.round(maxPasteScroll * easeInOutCubic(i / scrollFrames));
      await page.evaluate((y) => {
        document.getElementById("glauka").contentDocument.getElementById("paste-modal-textarea").scrollTop = y;
      }, top);
      await snapFrame(0.10 + 0.16 * (i / scrollFrames));
    }

    await clickSmooth("#btn-confirm-paste-newtab", "Crea mappe dagli appunti", { moveFrames: 10 });
    await page.frameLocator("#glauka").locator("#gl-paste-studio").waitFor({ state: "visible", timeout: 8000 });
    await focusRig("#gl-paste-studio", 1.14, 10);
    await page.evaluate(() => {
      const sel = document.getElementById("glauka").contentDocument.getElementById("gl-import-layout");
      if (sel) { sel.value = "balanced"; sel.dispatchEvent(new Event("change", { bubbles: true })); }
    });
    await holdBeat(0.45, { dz: 0.006 }, [0.27, 0.34]);
    await clickInside("#gl-paste-studio", "Crea 10 mappe", "Crea 10 mappe", { moveFrames: 10 });
    await page.waitForFunction(() => !!document.getElementById("glauka").contentWindow.__promoPendingPlan, { timeout: 6000 });

    const tabTarget = (await elementCenter("#tabs-list")) ? "#tabs-list" : ".tab-bar";
    await focusRig(tabTarget, 1.30, 10);
    const totalPages = await page.evaluate(() => document.getElementById("glauka").contentWindow.__promoPendingPlan?.pages?.length || 0);
    if (totalPages < 10) throw Error("Il Markdown non ha prodotto 10 mappe, trovate: " + totalPages);

    const perTabFrames = DRY_RUN ? 1 : 4;
    for (let pIdx = 0; pIdx < totalPages; pIdx++) {
      await page.evaluate((idx) => {
        const win = document.getElementById("glauka").contentWindow;
        const plan = win.__promoPendingPlan;
        const singlePlan = { ...plan, pages: [plan.pages[idx]], names: [plan.names[idx]] };
        win.__promoRealCommit(win.neuroMapApp, singlePlan);
      }, pIdx);
      for (let f = 0; f < perTabFrames; f++) {
        await holdBeat(0.055, { dx: 18, dz: 0 }, [0.35 + (pIdx / totalPages) * 0.30, 0.35 + ((pIdx + 1) / totalPages) * 0.30]);
      }
    }

    // Activate fresh multi-branch Anatomia Umana map & clearly show Right -> Balanced transform!
    await page.evaluate(() => {
      const win = document.getElementById("glauka").contentWindow;
      if (win.__promoRealCommit) win.NM615.commitPastedMaps = win.__promoRealCommit;
      const app = win.neuroMapApp;
      const anat = app.tabs.find((tab) => /Anatomia Umana/i.test(tab.title || tab.state?.root?.text || ""));
      if (anat) app.activateTab(anat.id, true);
      app.recalculateAndRender();
      app.fitToScreen();
    });
    await resetRig(9);

    // Open Disposizione HUD explicitly via button + open Altre disposizioni so Right -> Balanced is dramatic & clear
    await clickSmooth("#v6-show-layout", "Disposizione", { moveFrames: 9 });
    await page.evaluate(() => {
      const doc = document.getElementById("glauka").contentDocument;
      doc.querySelector(".hud-bottom-left")?.classList.remove("hidden");
      const more = doc.getElementById("nm-layout-other");
      if (more) more.open = true;
    });
    await clickSmooth("#nm-mode-right", "Verso destra", { moveFrames: 10 });
    await page.evaluate(() => {
      const app = document.getElementById("glauka").contentWindow.neuroMapApp;
      app.fitToScreen();
      app.renderer.camera.x += 135;
      app.requestRender();
    });
    await holdBeat(1.05, { dz: 0.008 }, [0.68, 0.82]);

    await clickSmooth("#nm-mode-balanced", "Bilanciata", { moveFrames: 10 });
    await page.evaluate(() => {
      const app = document.getElementById("glauka").contentWindow.neuroMapApp;
      app.fitToScreen();
      app.renderer.camera.x += 120;
      app.requestRender();
    });
    await holdBeat(1.15, { dz: 0.008 }, [0.83, 1.0]);

    // =========================================================================
    // 02 / 06 · COMPENDIO PDF 24 PAGINE + OCR FIX + NUOVE MAPPE DAL PDF
    // =========================================================================
    console.log("Scena 02…");
    await sceneTransition(async () => {
      await hideFloating();
      await resetCleanMap({ stripIcons: false, seedStudy: true });
      await page.evaluate(async (pdfB64) => {
        const win = document.getElementById("glauka").contentWindow;
        const bin = atob(pdfB64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        win.__promoPdfBytes = bytes;

        // Render pages 1..6 of the REAL 24-page Medicine textbook PDF via Glauka's NeuroMapPdfJs
        const file = new win.File([bytes], "compendio-neurofisiologia.pdf", { type: "application/pdf" });
        const track = document.getElementById("pdf-pages-track");
        track.replaceChildren();
        track.style.transform = "translateY(0px)";
        await win.NeuroMapPdfJs.withDocument(file, async (doc) => {
          const pagesCount = Math.min(6, doc.numPages);
          for (let p = 1; p <= pagesCount; p++) {
            const pdfPage = await doc.getPage(p);
            const vp = pdfPage.getViewport({ scale: 1.45 });
            const canvas = document.createElement("canvas");
            canvas.width = Math.round(vp.width);
            canvas.height = Math.round(vp.height);
            const ctx = canvas.getContext("2d", { alpha: false });
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            await pdfPage.render({ canvasContext: ctx, viewport: vp, background: "#ffffff" }).promise;
            const sheet = document.createElement("div");
            sheet.className = "pdf-sheet";
            const img = document.createElement("img");
            img.src = canvas.toDataURL("image/jpeg", 0.92);
            sheet.append(img);
            track.append(sheet);
            pdfPage.cleanup?.();
          }
        });
        document.getElementById("pdf-page-counter").textContent = "24 pagine · 1 / 24";
        const viewer = document.getElementById("studio-pdf-viewer");
        viewer.style.opacity = "1";
        viewer.style.visibility = "visible";
      }, medicinePdfBase64);
    }, CHAPTERS[1]);

    const maxPdfScroll = await page.evaluate(() => {
      const area = document.getElementById("pdf-scroll-area");
      const track = document.getElementById("pdf-pages-track");
      return Math.max(0, track.scrollHeight - area.clientHeight);
    });
    const pdfScrollFrames = DRY_RUN ? 2 : 52;
    for (let i = 1; i <= pdfScrollFrames; i++) {
      const e = easeInOutCubic(i / pdfScrollFrames);
      const y = Math.round(maxPdfScroll * 0.56 * e);
      const pg = Math.min(6, Math.max(1, Math.ceil((i / pdfScrollFrames) * 4)));
      await page.evaluate(({ y, pg }) => {
        document.getElementById("pdf-pages-track").style.transform = `translateY(-${y}px)`;
        document.getElementById("pdf-page-counter").textContent = `24 pagine · ${pg} / 24`;
      }, { y, pg });
      await snapFrame(0.05 + 0.25 * (i / pdfScrollFrames));
    }

    await animateOverlay("studio-pdf-viewer", "pdf-pages-track", { fromOpacity: 1, toOpacity: 0, frames: 7 });
    await clickSmooth("#btn-menu-file", "File", { moveFrames: 9 });
    await page.evaluate(() => document.getElementById("glauka").contentDocument.getElementById("dropdown-file")?.classList.remove("hidden"));
    const ocrBtn = await elementCenter("#nm-ocr-launch");
    if (ocrBtn) await clickSmooth("#nm-ocr-launch", "OCR Studio", { moveFrames: 9 });
    else await page.evaluate(() => document.getElementById("glauka").contentWindow.neuroMapApp._nmOCR?.open?.());
    await page.frameLocator("#glauka").locator("#nm-ocr").waitFor({ state: "visible", timeout: 8000 });

    // Feed REAL 24-page textbook PDF -> OCR reads pages 1-3 -> crisp translucent preview -> Create 3 NEW maps!
    await page.evaluate(() => {
      const doc = document.getElementById("glauka").contentDocument;
      const win = document.getElementById("glauka").contentWindow;
      const fileInput = doc.getElementById("nm-ocr-file");
      const dt = new win.DataTransfer();
      dt.items.add(new win.File([win.__promoPdfBytes], "compendio-neurofisiologia.pdf", { type: "application/pdf" }));
      fileInput.files = dt.files;
      fileInput.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await page.waitForFunction(() => /24 pagine rilevate/i.test(document.getElementById("glauka").contentDocument.querySelector("#nm-ocr .ocr-drop-meta")?.textContent || ""), { timeout: 12000 });
    await page.evaluate(() => {
      const range = document.getElementById("glauka").contentDocument.getElementById("nm-ocr-pages");
      if (range) range.value = "1-3";
    });
    await clickSmooth("#nm-ocr-run", "Leggi le pagine", { moveFrames: 10 });
    await page.waitForFunction(() => {
      const doc = document.getElementById("glauka").contentDocument;
      return /Lettura completata/i.test(doc.getElementById("nm-ocr-status")?.textContent || "") && !!doc.querySelector("#nm-ocr .ocr-boxes button");
    }, { timeout: 25000 });

    await page.evaluate(() => {
      const doc = document.getElementById("glauka").contentDocument;
      const showLines = [...doc.querySelectorAll("#nm-ocr .ocr-inspector-toolbar input[type='checkbox']")][0];
      if (showLines && !showLines.checked) { showLines.checked = true; showLines.dispatchEvent(new Event("change", { bubbles: true })); }
      const useStruct = doc.getElementById("nm-ocr-use-structure");
      if (useStruct && !useStruct.checked) { useStruct.checked = true; useStruct.dispatchEvent(new Event("change", { bubbles: true })); }
      const dest = doc.getElementById("nm-ocr-destination");
      if (dest) { dest.value = "per-page"; dest.dispatchEvent(new Event("change", { bubbles: true })); }
      const consent = doc.getElementById("nm-ocr-consent");
      if (consent && !consent.checked) { consent.checked = true; consent.dispatchEvent(new Event("change", { bubbles: true })); }
      const sc = doc.querySelector("#nm-ocr .ocr-source-scroll");
      if (sc) sc.scrollTop = 0;
    });
    await assertNoLicense();
    await focusRig("#nm-ocr .ocr-review", 1.14, 10);
    await holdBeat(1.55, { dz: 0.008 }, [0.34, 0.58]);

    const tabsBeforeOcr = await page.evaluate(() => document.getElementById("glauka").contentWindow.neuroMapApp.tabs.length);
    await focusRig("#nm-ocr-apply", 1.20, 10);
    await clickSmooth("#nm-ocr-apply", "Crea 3 nuove mappe", { moveFrames: 10 });
    await page.waitForFunction((before) => {
      const win = document.getElementById("glauka").contentWindow;
      const ocr = win.document.getElementById("nm-ocr");
      return (!ocr || ocr.hidden) && win.neuroMapApp.tabs.length >= before + 3;
    }, tabsBeforeOcr, { timeout: 8000 });

    await resetRig(9);
    await page.evaluate(() => {
      const app = document.getElementById("glauka").contentWindow.neuroMapApp;
      const sinapsiTab = app.tabs.find((t) => /Sinapsi Chimica/i.test(t.title || t.state?.root?.text || ""));
      if (sinapsiTab) app.activateTab(sinapsiTab.id, true);
      app.recalculateAndRender();
      app.fitToScreen();
    });
    await holdBeat(1.35, { dz: 0.008 }, [0.64, 0.82]);

    await page.evaluate(() => {
      const app = document.getElementById("glauka").contentWindow.neuroMapApp;
      const potTab = app.tabs.find((t) => /Potenziale/i.test(t.title || t.state?.root?.text || ""));
      if (potTab) app.activateTab(potTab.id, true);
      app.recalculateAndRender();
      app.fitToScreen();
    });
    await holdBeat(1.15, { dz: 0.008 }, [0.83, 1.0]);

    // =========================================================================
    // 03 / 06 · ETIMOLOGIA RICCA & GOOGLE AI MODE RISPOSTA COMPLETA
    // =========================================================================
    console.log("Scena 03…");
    let sceneIds;
    await sceneTransition(async () => {
      await hideFloating();
      sceneIds = await resetCleanMap({ stripIcons: false, seedStudy: true });
      await page.evaluate(() => {
        const win = document.getElementById("glauka").contentWindow;
        const app = win.neuroMapApp;
        app.aiClient.chat = async () =>
          "## Etimologia\n\n" +
          "**Neurone** deriva dal greco antico *neûron* («fibra, corda, nervo»). " +
          "**Sinapsi** deriva dal greco *sýnapsis* («congiunzione, punto di unione»), composto da *sýn-* («insieme») e *háptein* («toccare, collegare»), termine coniato dal fisiologo Charles Sherrington nel 1897.\n\n" +
          "## Definizione tecnica\n\n" +
          "Giunzione morfo-funzionale altamente specializzata che permette il trasferimento direzionale dell’informazione bioelettrica tra il terminale assonale di un neurone presinaptico e la membrana di un neurone postsinaptico o di una cellula effettrice.\n\n" +
          "## Spiegazione semplice\n\n" +
          "Le cellule nervose non si fondono mai fisicamente: tra loro resta una microscopica fessura sinaptica (20–30 nm). Quando arriva lo stimolo elettrico, vengono liberate molecole chimiche (neurotrasmettitori) che aprono canali ionici sul neurone successivo e rigenerano l’impulso.\n\n" +
          "## Esempio pratico\n\n" +
          "Nella giunzione neuromuscolare l’acetilcolina fa contrarre le fibre muscolari; nella corteccia cerebrale le sinapsi glutammatergiche AMPA/NMDA consolidano memoria e apprendimento.";
      });
    }, CHAPTERS[2]);

    await zoomCanvasToNode(sceneIds.source, 1.32, 0.30, 0.48, 13);
    await openNodeMenu(sceneIds.source);
    await clickSmooth("#btn-ai-explain", "Spiega & etimologia AI", { moveFrames: 10 });
    await page.evaluate(() => {
      const win = document.getElementById("glauka").contentWindow;
      win.neuroMapApp.hideMenus?.();
      win.document.getElementById("context-menu")?.classList.add("hidden");
      const panel = win.document.getElementById("ai-explain-panel");
      if (panel) {
        panel.style.maxHeight = "760px";
        panel.style.width = "500px";
      }
      if (!panel || panel.classList.contains("hidden")) win.neuroMapApp.aiExplainNode();
    });
    await page.frameLocator("#glauka").locator("#ai-explain-panel").waitFor({ state: "visible", timeout: 8000 });
    await page.waitForFunction(() => /Sherrington/i.test(document.getElementById("glauka").contentDocument.getElementById("ai-explain-text")?.innerText || ""), { timeout: 8000 });
    await assertNoLicense();
    await focusRig("#ai-explain-panel", 1.12, 10);
    await holdBeat(1.15, { dz: 0.005 }, [0.18, 0.34]);
    const maxExplainScroll = await page.evaluate(() => {
      const el = document.getElementById("glauka").contentDocument.getElementById("ai-explain-text");
      return Math.max(0, el ? (el.scrollHeight - el.clientHeight) : 0);
    });
    if (maxExplainScroll > 10) {
      const expFrames = DRY_RUN ? 2 : 24;
      for (let i = 1; i <= expFrames; i++) {
        const y = Math.round(maxExplainScroll * easeInOutCubic(i / expFrames));
        await page.evaluate((top) => {
          const el = document.getElementById("glauka").contentDocument.getElementById("ai-explain-text");
          if (el) el.scrollTop = top;
        }, y);
        await snapFrame(0.34 + 0.14 * (i / expFrames));
      }
    } else {
      await holdBeat(0.95, { dz: 0.005 }, [0.34, 0.48]);
    }

    await resetRig(9);
    await page.evaluate(() => document.getElementById("glauka").contentDocument.getElementById("ai-explain-panel")?.classList.add("hidden"));
    await openNodeMenu(sceneIds.source);
    await page.evaluate(() => {
      const btn = document.getElementById("glauka").contentDocument.getElementById("v5-ctx-google-ai");
      if (btn) { btn.style.outline = "2.5px solid #4f46e5"; btn.style.background = "rgba(79,70,229,0.10)"; }
    });
    await focusRig("#v5-ctx-google-ai", 1.24, 10);
    await clickSmooth("#v5-ctx-google-ai", "Cerca con Google (AI Mode)", { moveFrames: 10 });

    const gaiUrl = await page.evaluate(() => document.getElementById("glauka").contentWindow.__glaukaOpened || "");
    if (!/udm=50/.test(gaiUrl)) throw Error("La ricerca Google AI Mode non è partita.");

    await resetRig(8);
    await page.evaluate((url) => {
      const rawQ = decodeURIComponent((url.split("q=")[1] || "").split("&")[0]).replace(/\+/g, " ");
      document.getElementById("gai-url-bar").textContent = url;
      document.getElementById("gai-query-text").textContent = rawQ || "Spiega Neuroni e sinapsi";
      document.getElementById("gai-answer-body").innerHTML = "";
    }, gaiUrl);
    await animateOverlay("studio-google-ai", "studio-google-ai", { fromOpacity: 0, toOpacity: 1, frames: 8 });

    const aiBlocks = [
      "<h4>Neuroni e sinapsi · Quadro completo nel ramo Sistema nervoso</h4>",
      "<p>I neuroni sono le unità cellulari eccitabili del sistema nervoso che ricevono, integrano e trasmettono informazioni sotto forma di segnali bioelettrici e chimici.</p>",
      "<ul><li><strong>1. Potenziale d’azione & ingresso Ca²⁺:</strong> quando la depolarizzazione raggiunge il terminale presinaptico, si aprono i canali del calcio voltaggio-dipendenti (P/Q e N).</li>",
      "<li><strong>2. Esocitosi nella fessura sinaptica:</strong> il calcio lega la sinaptotagmina attivando le proteine SNARE e liberando pacchetti quantali di neurotrasmettitore in meno di 0,3 ms.</li>",
      "<li><strong>3. Recettori postsinaptici (EPSP vs IPSP):</strong> glutammato su AMPA/NMDA genera depolarizzazione eccitatoria, mentre GABA su GABA-A apre canali al Cl⁻ inibendo lo stimolo.</li>",
      "<li><strong>4. Ricaptazione & plasticità LTP:</strong> trasportatori gliali EAAT ed enzimi rimuovono il trasmettitore; l’attivazione ad alta frequenza potenzia in modo duraturo la sinapsi.</li></ul>",
      "<div class=\"gai-takeaway\"><strong>Sintesi d’esame:</strong> segnale elettrico → ingresso Ca²⁺ → esocitosi vescicolare → legame recettoriale → risposta postsinaptica selettiva.</div>"
    ];
    for (let bi = 0; bi < aiBlocks.length; bi++) {
      await page.evaluate((html) => {
        document.getElementById("gai-answer-body").insertAdjacentHTML("beforeend", html);
      }, aiBlocks[bi]);
      await holdBeat(0.32, { dz: 0.003 }, [0.60 + bi * 0.05, 0.65 + bi * 0.05]);
    }
    await holdBeat(1.1, { dz: 0.005 }, [0.95, 1.0]);

    // =========================================================================
    // 04 / 06 · DA MAPPA 100% SOLO TESTO (ZERO SVG) A 4 ILLUSTRAZIONI ANATOMICHE
    // =========================================================================
    console.log("Scena 04…");
    let visualIds;
    await sceneTransition(async () => {
      await hideFloating();
      visualIds = await resetCleanMap({ stripIcons: true, seedStudy: true });
    }, CHAPTERS[3]);

    // Hold cleanly on the 100% text-only map (ZERO SVGs/icons/emoji anywhere!)
    await holdBeat(1.15, { dz: 0.006 }, [0.08, 0.25]);

    const placements = [
      { id: visualIds.cns, imgKey: "brain", file: "encefalo-lobi.png", w: 192, h: 126, pos: "above-right", label: "Illustrazione encefalo" },
      { id: visualIds.motor, imgKey: "neuron", file: "neurone-mielina.png", w: 204, h: 114, pos: "above-left", label: "Illustrazione neurone" },
      { id: visualIds.source, imgKey: "synapse", file: "sinapsi-chimica.png", w: 206, h: 120, pos: "outer-right", label: "Illustrazione sinapsi" },
      { id: visualIds.autonomo, imgKey: "heart", file: "sistema-autonomo-cuore.png", w: 188, h: 126, pos: "below-right", label: "Illustrazione sistema autonomo" }
    ].filter((p) => p.id);

    for (let pi = 0; pi < placements.length; pi++) {
      const p = placements[pi];
      const pt = await nodePoint(p.id);
      if (pt) {
        await glideTo(pt.x, pt.y, 8);
        rememberClick(pt.x, pt.y, p.label);
      }
      await page.evaluate(async ({ item, b64 }) => {
        const win = document.getElementById("glauka").contentWindow;
        const app = win.neuroMapApp;
        const rawImg = new win.Image();
        rawImg.src = "data:image/png;base64," + b64;
        await rawImg.decode();
        const canvas = win.document.createElement("canvas");
        canvas.width = rawImg.naturalWidth + 24;
        canvas.height = rawImg.naturalHeight + 24;
        const g = canvas.getContext("2d");
        g.fillStyle = "#ffffff";
        g.fillRect(0, 0, canvas.width, canvas.height);
        g.drawImage(rawImg, 12, 12);
        g.strokeStyle = "#818cf8";
        g.lineWidth = 6;
        g.strokeRect(3, 3, canvas.width - 6, canvas.height - 6);
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
        app.io.attachImageFileToNode(new win.File([blob], item.file, { type: "image/png" }), item.id);
      }, { item: p, b64: anatomyB64[p.imgKey] });

      await page.waitForFunction((id) => {
        const images = document.getElementById("glauka").contentWindow.neuroMapApp.state.images || [];
        return images.some((img) => img.attachedNodeId === id && String(img.src || "").startsWith("data:"));
      }, p.id, { timeout: 8000 });

      await page.evaluate((item) => {
        const win = document.getElementById("glauka").contentWindow;
        const app = win.neuroMapApp;
        const img = (app.state.images || []).find((i) => i.attachedNodeId === item.id);
        const nm = app.layout.getLayout(item.id);
        if (img && nm) {
          img.width = item.w;
          img.height = item.h;
          let mapDX = 0, mapDY = 0;
          if (item.pos === "outer-right") {
            let maxRight = nm.x + nm.width / 2;
            const branch = app.state.findNode(item.id);
            const walk = (n) => {
              const l = app.layout.getLayout(n.id);
              if (l) maxRight = Math.max(maxRight, l.x + l.width / 2);
              for (const c of (n.children || [])) walk(c);
            };
            if (branch) walk(branch);
            mapDX = (maxRight - nm.x) + item.w / 2 + 26;
            mapDY = 0;
          } else {
            mapDX = { "above-right": 28, "below-right": 28, "above-left": -28, "below-left": -28 }[item.pos] || 0;
            mapDY = item.pos.startsWith("above") ? -(nm.height / 2 + item.h / 2 + 34) : (nm.height / 2 + item.h / 2 + 38);
          }
          img.offset = { dx: mapDX, dy: mapDY };
          img.worldPos = { x: nm.x + mapDX, y: nm.y + mapDY };
        }
        clearTimeout(app.toastTimer);
        clearTimeout(app.toastFadeTimer);
        win.document.getElementById("toast-notification")?.classList.add("hidden");
        app.state.selectedImageId = null;
        app.selectNode(item.id);
        app.updateImageControls?.();
        win.document.getElementById("image-controls")?.classList.add("hidden");
        app.recalculateAndRender();
        app.fitToScreen();
        app.requestRender();
      }, p);

      await ripple(false);
      await holdBeat(0.35, { dz: 0.004 }, [0.28 + pi * 0.11, 0.38 + pi * 0.11]);
    }

    await holdBeat(1.1, { dz: 0.006 }, [0.72, 0.85]);
    if (visualIds.source) {
      await zoomCanvasToNode(visualIds.source, 1.36, 0.42, 0.50, 14, 0);
      await holdBeat(0.95, { dz: 0.008 }, [0.85, 1.0]);
    }

    // =========================================================================
    // 05 / 06 · FLASHCARD & 7 VISTE SINCRONIZZATE (su mappa pulita)
    // =========================================================================
    console.log("Scena 05…");
    await sceneTransition(async () => {
      await hideFloating();
      await resetCleanMap({ stripIcons: false, seedStudy: true });
    }, CHAPTERS[4]);

    await clickSmooth("#btn-menu-tools", "Strumenti", { moveFrames: 9 });
    await page.frameLocator("#glauka").locator("#dropdown-tools").waitFor({ state: "visible", timeout: 8000 });
    const studyClosed = await page.evaluate(() => !!document.getElementById("glauka").contentDocument.getElementById("nm-tools-study") && !document.getElementById("glauka").contentDocument.getElementById("nm-tools-study").open);
    if (studyClosed) await clickSmooth("#nm-tools-study > summary", "Studio", { moveFrames: 8 });
    await clickSmooth("#btn-flashcards", "Flashcard", { moveFrames: 9 });
    await page.frameLocator("#glauka").locator("#flash-modal").waitFor({ state: "visible", timeout: 8000 });
    await holdBeat(0.55, { dz: 0.006 }, [0.15, 0.25]);

    await clickSmooth("#flash-reveal", "Mostra risposta", { moveFrames: 10 });
    await holdBeat(1.05, { dz: 0.006 }, [0.25, 0.40]);
    await clickSmooth("#flash-rate-3", "Consolidato / Buono", { moveFrames: 9 });
    const progressTxt = await page.evaluate(() => document.getElementById("glauka").contentDocument.getElementById("flash-progress")?.textContent || "");
    if (!/2\s*\/\s*2/.test(progressTxt)) throw Error("La flashcard non è avanzata: " + progressTxt);
    await holdBeat(0.60, { dz: 0.006 }, [0.40, 0.50]);
    await clickSmooth("#flash-close", "Chiudi Flashcard", { moveFrames: 8 });

    const views = [["orgchart", "Organigramma"], ["concept-tree", "Albero"], ["kanban", "Kanban"]];
    for (let vi = 0; vi < views.length; vi++) {
      const [mode, label] = views[vi];
      await page.evaluate((m) => {
        const win = document.getElementById("glauka").contentWindow;
        win.NeuroMapLinkedViews.setMode(win.neuroMapApp, m);
      }, mode);
      await page.waitForFunction((word) => (document.getElementById("glauka").contentDocument?.body?.innerText || "").includes(word), label, { timeout: 5000 });
      await setStageTransform({ scale: 0.99, opacity: 0.90 });
      await snapFrame(0.55 + vi * 0.14);
      await setStageTransform({ scale: 1, rx: 0, ry: 0, opacity: 1 });
      await holdBeat(1.05, { dz: 0.006 }, [0.58 + vi * 0.14, 0.70 + vi * 0.14]);
    }

    // =========================================================================
    // 06 / 06 · ESPORTA MARKDOWN BILANCIATO + CLEAN OUTRO
    // =========================================================================
    console.log("Scena 06 + Outro…");
    await sceneTransition(async () => {
      await hideFloating();
      await resetCleanMap({ stripIcons: false, seedStudy: false });
    }, CHAPTERS[5]);

    await clickSmooth("#btn-menu-file", "File", { moveFrames: 9 });
    await page.frameLocator("#glauka").locator("#nm-export-launch").waitFor({ state: "visible", timeout: 8000 });
    await clickSmooth("#nm-export-launch", "Esporta", { moveFrames: 10 });
    await page.frameLocator("#glauka").locator("#nm-export-format").waitFor({ state: "visible", timeout: 8000 });
    await page.evaluate(() => {
      const doc = document.getElementById("glauka").contentDocument;
      const format = doc.getElementById("nm-export-format");
      format.value = "md";
      format.dispatchEvent(new Event("change", { bubbles: true }));
      const split = doc.getElementById("nm-export-split-mode");
      split.value = "modular";
      const modeRow = split.closest("label");
      if (modeRow) modeRow.hidden = false;
      const density = doc.getElementById("nm-export-density");
      if (density) {
        density.value = "balanced";
        density.disabled = false;
        const densityRow = density.closest("label");
        if (densityRow) densityRow.hidden = false;
      }
      const details = doc.querySelector(".nm-export-structure");
      if (details) details.open = true;
      const pack = doc.querySelector(".nm-export-pack");
      if (pack) pack.hidden = true;
      split.scrollIntoView({ block: "center", inline: "nearest" });
    });
    await focusRig(".nm-export-card, #nm-export-split-mode", 1.16, 11);
    await assertNoLicense();
    await holdBeat(1.55, { dz: 0.01 }, [0.35, 1.0]);

    // OUTRO (~2.2s, full-stage glauka.it card — ZERO studio-header visible)
    await hideFloating();
    await animateOverlay("studio-end", "studio-end-inner", { fromOpacity: 0, toOpacity: 1, fromScale: 0.96, toScale: 1.0, frames: 13 });
    await animateOverlay("studio-end", "studio-end-inner", { fromOpacity: 1, toOpacity: 1, fromScale: 1.0, toScale: 1.022, frames: 52 });

    if (!DRY_RUN) {
      promoEncoder.stdin.end();
      const [promoCode] = await promoDone;
      if (promoCode !== 0) throw Error("Video principale non creato.\n" + promoErr.slice(-1200));
      fs.copyFileSync(tmpPromo, outPromo);
      fs.rmSync(tmpPromo, { force: true });
      console.log("Fatto.");
      console.log(outPromo);
      console.log("Durata naturale: " + (frames / FPS).toFixed(2) + " secondi (" + frames + " frame). Clic registrati: " + clicks.length);
      console.log("Audio: nessun stream (-an).");
    } else {
      console.log("DRY_RUN concluso con successo. Durata stimata: " + (frames / FPS).toFixed(2) + "s. Clic verificati: " + clicks.length);
    }
  } finally {
    try { promoEncoder?.stdin?.destroy(); } catch {}
    try { promoEncoder?.kill(); } catch {}
    await Promise.race([browser.close().catch(() => {}), new Promise((resolve) => setTimeout(resolve, 8000))]);
    if (startedHere) killServer(server);
  }
}

main().catch((error) => {
  console.error(error && error.stack ? error.stack : error);
  process.exitCode = 1;
});
