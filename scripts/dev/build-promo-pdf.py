"""Generates a 24-page publication-grade Italian Medicine textbook PDF using
standard Type1 Helvetica / Helvetica-Bold fonts (100% PDF.js compatible, zero
Tofu glyphs) and embedded RGB JPEG anatomical diagrams via Pillow.

Output: scripts/dev/promo-assets/compendio-neurofisiologia.pdf
"""
from __future__ import annotations

import io
import os
from pathlib import Path
from PIL import Image

ASSETS = Path(__file__).resolve().parent / "promo-assets"
OUT_PDF = ASSETS / "compendio-neurofisiologia.pdf"


def winansi(text: str) -> bytes:
    rep = {
        "à": "\xe0", "è": "\xe8", "é": "\xe9", "ì": "\xec", "ò": "\xf2", "ù": "\xf9",
        "À": "\xc0", "È": "\xc8", "É": "\xc9", "Ì": "\xcc", "Ò": "\xd2", "Ù": "\xd9",
        "’": "'", "‘": "'", "“": '"', "”": '"', "–": "-", "—": "-", "·": "\xb7",
        "²": "\xb2", "⁻": "-", "⁺": "+", "α": "alfa", "β": "beta", "γ": "gamma",
        "μ": "u", "µ": "u", "Δ": "Delta", "→": "->", "≥": ">=", "≤": "<="
    }
    for k, v in rep.items():
        text = text.replace(k, v)
    return text.encode("latin-1", errors="replace")


def esc(text: str) -> str:
    raw = winansi(text).decode("latin-1")
    return raw.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def wrap_lines(text: str, max_chars: int) -> list[str]:
    words = text.split()
    lines, cur = [], ""
    for w in words:
        if len(cur) + len(w) + (1 if cur else 0) <= max_chars:
            cur = f"{cur} {w}".strip()
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines or [""]


def load_jpeg(filename: str) -> tuple[bytes, int, int] | None:
    p = ASSETS / filename
    if not p.exists():
        return None
    im = Image.open(p).convert("RGB")
    im.thumbnail((1100, 620), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, format="JPEG", quality=88)
    return buf.getvalue(), im.width, im.height


MAIN_CHAPTERS = [
    {
        "title": "1. La Sinapsi Chimica",
        "img": "synapse-study-note.png",
        "cap": "Fig. 1.1 - Terminale presinaptico, vescicole sinaptiche, fessura intersinaptica (20-30 nm) e recettori.",
        "sections": [
            ("Terminale presinaptico ed esocitosi Ca2+", [
                "Canali Ca2+ voltaggio-dipendenti P/Q e N",
                "Complesso SNARE e sinaptotagmina (< 0,3 ms)",
                "Rilascio quantale di acetilcolina, glutammato e GABA",
                "Riciclo vescicolare clatrina-mediato e pompa V-ATPasi"
            ]),
            ("Recettori postsinaptici (EPSP e IPSP)", [
                "Canali ionotropici AMPA/NMDA: ingresso Na+ e Ca2+",
                "Inibizione GABA-A (Cl-) e metabotropica GABA-B (K+)",
                "Rimozione tramite trasportatori EAAT ed enzima AChE"
            ]),
            ("Correlazione fisiologica e plasticita sinaptica", [
                "Sommazione spaziale e temporale al cono d'emergenza",
                "Potenziamento a lungo termine (LTP) mediato da CaMKII"
            ])
        ],
        "table": [
            ("Trasmettitore", "Recettore", "Effetto ionico", "Sede clinica"),
            ("Glutammato", "AMPA / NMDA", "EPSP (Na+, Ca2+)", "Corteccia e ippocampo"),
            ("GABA", "GABA-A / B", "IPSP (Cl- / K+)", "Interneuroni cerebrali"),
            ("Acetilcolina", "Nicotinico / M2", "Depolarizz. rapida", "Placca neuromuscolare")
        ]
    },
    {
        "title": "2. Potenziale d'Azione e Conduzione",
        "img": "neuron-structure-study-note.png",
        "cap": "Fig. 2.1 - Neurone multipolare: dendriti, soma, cono d'emergenza, guaina mielinica e nodi di Ranvier.",
        "sections": [
            ("Potenziale di riposo (-70 mV)", [
                "Pompa elettrogenica 3 Na+ fuori / 2 K+ dentro",
                "Canali leak K+ ed equilibrio di Nernst (EK -90 mV)",
                "Equazione di Goldman-Hodgkin-Katz e gradienti ionici"
            ]),
            ("Depolarizzazione, soglia (-55 mV) e ripolarizzazione", [
                "Feedback positivo dei canali Nav fino a +35 mV",
                "Inattivazione rapida Nav e periodo refrattario assoluto",
                "Apertura canali Kv ritardati e iperpolarizzazione"
            ]),
            ("Conduzione saltatoria mielinica", [
                "Guaina mielinica (Schwann nel SNP, oligodendrociti nel SNC)",
                "Rigenerazione dell'impulso ai nodi di Ranvier fino a 120 m/s"
            ])
        ],
        "table": [
            ("Tipo di fibra", "Diametro", "Mielina", "Velocita di conduzione"),
            ("Fibre A-alfa", "12 - 20 um", "Spessa", "70 - 120 m/s"),
            ("Fibre A-delta", "2 - 5 um", "Sottile", "12 - 30 m/s"),
            ("Fibre C amieliniche", "0,4 - 1,2 um", "Assente", "0,5 - 2,0 m/s")
        ]
    },
    {
        "title": "3. Corteccia Cerebrale e Vie Motorie",
        "img": "brain-lobes-study-note.png",
        "cap": "Fig. 3.1 - Lobi cerebrali (frontale, parietale, temporale, occipitale), cervelletto e tronco encefalico.",
        "sections": [
            ("Aree corticali motorie e somatosensoriali", [
                "Corteccia motoria primaria M1 (area 4) e cellule di Betz",
                "Homunculus motorio e area premotoria supplementare (area 6)",
                "Corteccia somatosensoriale S1 (aree 3a, 3b, 1, 2)"
            ]),
            ("Via piramidale corticospinale", [
                "Capsula interna e decussazione nelle piramidi bulbari (85%)",
                "Sindrome del primo motoneurone: spasticita e segno di Babinski"
            ]),
            ("Gangli della base e cervelletto", [
                "Via diretta (D1) e indiretta (D2) nella selezione motoria",
                "Correzione posturale cerebellare e coordinazione fine"
            ])
        ],
        "table": [
            ("Sistema motorio", "Mediatore", "Ruolo fisiologico", "Segno di lesione"),
            ("Via corticospinale", "Glutammato", "Movimenti volontari fini", "Paresi spastica + Babinski"),
            ("Gangli della base", "Dopamina / GABA", "Avvio e fluidita motoria", "Bradicinesia o corea"),
            ("Cervelletto", "Glutammato / GABA", "Equilibrio e metria", "Atassia e dismetria")
        ]
    },
    {
        "title": "4. Sistema Nervoso Autonomo",
        "img": "autonomic-heart-study-note.png",
        "cap": "Fig. 4.1 - Innervazione simpatica toraco-lombare e vagale parasimpatica del cuore.",
        "sections": [
            ("Comparto ortosimpatico toraco-lombare (T1-L2)", [
                "Gangli paravertebrali e prevertebrali con acetilcolina Nn",
                "Noradrenalina postgangliare su recettori alfa e beta",
                "Cuore beta-1: tachicardia e aumento inotropismo"
            ]),
            ("Tono vagale parasimpatico cranio-sacrale", [
                "Nervi cranici III, VII, IX, X e midollo sacrale S2-S4",
                "Acetilcolina su recettori muscarinici M2 e M3",
                "Riflesso barocettivo aortico-carotideo della pressione media"
            ])
        ],
        "table": [
            ("Organo bersaglio", "Risposta Simpatica", "Recettore", "Risposta Parasimpatica"),
            ("Nodo SA cardiaco", "Cronotropo positivo", "beta-1", "Bradicardia vagale (M2)"),
            ("Pupilla dell'iride", "Midriasi radiale", "alfa-1", "Miosi sfinterica (M3)"),
            ("Bronchioli", "Broncodilatazione", "beta-2", "Broncocostrizione (M3)")
        ]
    }
]

EXTRA_CHAPTERS = [
    ("5. Vie della Sensibilita Somatica", "Colonne dorsali-lemnisco mediale vs via spinotalamica anterolaterale nella percezione tattile e dolorifica.", [
        ("Via delle colonne dorsali e lemnisco mediale", [
            "Fibre mieliniche A-beta per tato epicritico e propriocettivo",
            "Fascicoli gracile e cuneato con decussazione bulbare",
            "Sinapsi nel nucleo VPL talamico e proiezione a S1"
        ]),
        ("Via spinotalamica e modulazione analgesica", [
            "Fibre A-delta (dolore rapido) e C (dolore urente tardivo)",
            "Decussazione segmentaria nella commissura bianca anteriore",
            "Analgesia discendente PAG, rafe magno ed encefaline"
        ])
    ]),
    ("6. Organizzazione del Midollo Spinale", "Sostanza grigia midollare, lamine di Rexed e archi riflessi miotatici e flessori.", [
        ("Riflesso miotatico da stiramento", [
            "Fuso neuromuscolare e fibre afferenti primarie Ia",
            "Sinapsi monosinaptica eccitatoria sul motoneurone alfa",
            "Inibizione reciproca dell'antagonista via interneurone Ia"
        ]),
        ("Organo tendineo del Golgi e shock spinale", [
            "Fibre Ib sensibili alla tensione tendinea attiva",
            "Shock spinale acuto con areflessia seguita da spasticita"
        ])
    ]),
    ("7. Nervi Cranici I-VI: Anatomia e Clinica", "Semeiotica di olfattivo, ottico, oculomotori (III, IV, VI) e nervo trigemino (V).", [
        ("Vie ottiche e nervi oculomotori", [
            "Lesione chiasmatica centrale -> emianopsia bitemporale",
            "Nervo oculomotore (III): muscoli estrinseci e miosi",
            "Paralisi trocleare (IV) e abducente (VI) con diplopia"
        ]),
        ("Branche sensitive e motorie trigeminali", [
            "Oftalmica V1, mascellare V2 e mandibolare V3 mista",
            "Riflesso corneale afferente V1 ed efferente VII"
        ])
    ]),
    ("8. Nervi Cranici VII-XII e Bulbo", "Valutazione clinica del faciale, vestibolococleare, nervi misti e ipoglosso.", [
        ("Paralisi periferica vs centrale del faciale", [
            "Paralisi di Bell (VII): coinvolge fronte e bocca omolaterali",
            "Lesione centrale soprannucleare: risparmia il frontale"
        ]),
        ("Nuclei bulbari IX, X, XI e XII", [
            "Nervo vago (X): deviazione ugola verso lato sano",
            "Nervo ipoglosso (XII): deviazione lingua verso lato leso"
        ])
    ]),
    ("9. Tronco Encefalico e Vigilanza", "Mesencefalo, ponte, bulbo e sistema reticolare attivatore ascendente (ARAS).", [
        ("Sistemi modulatori ascendenti", [
            "Locus coeruleus noradrenergico pontino",
            "Nuclei del rafe serotoninergici e nuclei colinergici",
            "Centri respiratori bulbari sensibili a pCO2 e pH liquorale"
        ])
    ]),
    ("10. Talamo e Gating Sensoriale", "Nuclei talamici di relay specifico, associativi e nucleo reticolare GABAergico.", [
        ("Circuiti talamocorticali", [
            "Relays VPL, VPM, corpo genicolato laterale e mediale",
            "Oscillazione tonica nella veglia vs burst nel sonno NREM",
            "Sindrome talamica di Dejerine-Roussy con allodinia"
        ])
    ]),
    ("11. Gangli della Base e Malattie Extrapiramidali", "Circuito striato-pallido-talamo-corticale nei disturbi ipocinetici e ipercinetici.", [
        ("Bilanciamento dopaminergico nigrostriatale", [
            "Facilitazione della via diretta tramite recettori D1",
            "Inibizione della via indiretta tramite recettori D2",
            "Parkinson: tremore a riposo, rigidita e bradicinesia"
        ])
    ]),
    ("12. Cervelletto: Microcircuiti", "Cellule di Purkinje, fibre rampicanti olivocerebellari e controllo dell'errore motorio.", [
        ("Architettura corticale cerebellare", [
            "Unica efferenza inibitoria delle cellule di Purkinje",
            "Fibre muscoidi e parallele dei granuli cerebellari",
            "Segni emisferici ipsilaterali: atassia e dismetria"
        ])
    ]),
    ("13. Sistema Limbico e Risposta allo Stress", "Ippocampo, amigdala, corteccia cingolata e asse ipotalamo-ipofisi-surrene.", [
        ("Integrazione emotivo-mnestica", [
            "Valutazione affettiva rapida dello stimolo nell'amigdala",
            "Ipercortisolemia cronica e rimodellamento dendritico CA3"
        ])
    ]),
    ("14. Memoria e Plasticita Sinaptica", "Basi molecolari di memoria dichiarativa, procedurale e potenziamento a lungo termine.", [
        ("Meccanismo molecolare del LTP in CA1", [
            "Rimozione voltaggio-dipendente di Mg2+ dal poro NMDA",
            "Attivazione CaMKII e traffico di nuovi recettori AMPA",
            "Consolidamento tardivo tramite CREB e sintesi proteica"
        ])
    ]),
    ("15. Linguaggio e Afasie Cliniche", "Aree di Broca, Wernicke, fascicolo arcuato e localizzazione dei disturbi afasici.", [
        ("Classificazione delle principali afasie", [
            "Broca (aree 44-45): eloquio non fluente, comprensione intatta",
            "Wernicke (area 22): eloquio fluente, comprensione compromessa",
            "Afasia di conduzione da lesione del fascicolo arcuato"
        ])
    ]),
    ("16. Sonno Fisiologico ed Elettroencefalogramma", "Architettura polisonnografica NREM N1-N3 e fase REM.", [
        ("Stadi del sonno e ritmi EEG", [
            "Veglia rilassata ad occhi chiusi: ritmo alfa 8-12 Hz",
            "Sonno N2: fusi del sonno e complessi K",
            "Sonno profondo N3 delta e atonia muscolare nel sonno REM"
        ])
    ]),
    ("17. Circolazione Cerebrale e Penombra Ischemica", "Carotidi interne, circolo vertebro-basilare e autoregolazione del flusso ematico.", [
        ("Emodinamica e soglie ischemiche", [
            "Flusso medio fisiologico 50-55 mL / 100 g / minuto",
            "Autoregolazione costante per MAP compresa tra 60 e 150 mmHg",
            "Penombra ischemica recuperabile sotto 18 mL / 100 g / min"
        ])
    ]),
    ("18. Barriera Ematoencefalica e Liquor", "Giunzioni strette endoteliali, astrociti e dinamica del liquido cefalorachidiano.", [
        ("Produzione e trasporto selettivo", [
            "Plessi corioidei: produzione di ~500 mL/die di liquor",
            "Trasportatori GLUT1 per glucosio e LAT1 per amminoacidi"
        ])
    ]),
    ("19. Diagnostica EEG, EMG e Potenziali Evocati", "Strumenti elettrofisiologici per distinguere miopatie, neuropatie e demielinizzazioni.", [
        ("Pattern elettrofisiologici chiave", [
            "Miopatia: potenziali di unita motoria piccoli e polifasici",
            "Denervazione assonale: fibrillazioni a riposo e reclutamento ridotto",
            "PEV visivi: aumento latenza P100 nella neurite ottica"
        ])
    ]),
    ("20. Malattie Demielinizzanti e Neurodegenerative", "Fisiopatologia molecolare di sclerosi multipla, Alzheimer e proteinopatie.", [
        ("Marker patogenetici", [
            "Sclerosi multipla: placche demielinizzanti perivenulari del SNC",
            "Alzheimer: placche beta-amiloidi Ab42 e grovigli tau",
            "SLA: degenerazione simultanea I e II motoneurone"
        ])
    ]),
    ("21. Farmacologia Clinica del SNC", "Modulatori GABAergici, bloccanti Nav, antiepilettici e terapia dopaminergica.", [
        ("Bersagli molecolari principali", [
            "Benzodiazepine: aumento frequenza apertura canale GABA-A",
            "Antiepilettici: stabilizzazione stato inattivato Nav o blocco Ca-T",
            "Levodopa + carbidopa per superare la barriera ematoencefalica"
        ])
    ]),
    ("22. Neuroimmunologia e Asse Cervello-Intestino", "Microglia residente, potatura sinaptica C1q e segnalazione vagale.", [
        ("Interazioni neuroimmuni", [
            "Polarizzazione microgliale ed espressione di citochine",
            "Metaboliti microbici a catena corta e modulazione vagale"
        ])
    ]),
    ("23. Urgenze Neurologiche e Ipertensione Endocranica", "Scala NIHSS nell'ictus acuto, dottrina di Monro-Kellie e stato epilettico.", [
        ("Protocolli d'urgenza", [
            "Trombolisi sistemica entro 4,5 ore dall'esordio ischemico",
            "Ipertensione endocranica (PIC > 20 mmHg) e rischio erniario"
        ])
    ]),
    ("24. Algoritmo Clinico per Esame Neurologico", "Localizzazione topografica integrata di forza, tono, riflessi e sensibilita.", [
        ("Riflessi osteotendinei segmentari", [
            "Bicipitale C5-C6, stiloradiale C6, tricipitale C7",
            "Rotuleo L3-L4 e achilleo S1",
            "Sintesi topografica prima dell'imaging neuroradiologico"
        ])
    ])
]


def draw_rect(ops: list[str], x: float, y: float, w: float, h: float, fill: tuple[float, float, float], stroke: tuple[float, float, float] | None = None, lw: float = 0.8):
    ops.append("q")
    ops.append(f"{fill[0]:.3f} {fill[1]:.3f} {fill[2]:.3f} rg")
    if stroke:
        ops.append(f"{stroke[0]:.3f} {stroke[1]:.3f} {stroke[2]:.3f} RG {lw:.2f} w")
        ops.append(f"{x:.2f} {y:.2f} {w:.2f} {h:.2f} re B")
    else:
        ops.append(f"{x:.2f} {y:.2f} {w:.2f} {h:.2f} re f")
    ops.append("Q")


def draw_line(ops: list[str], x1: float, y1: float, x2: float, y2: float, color: tuple[float, float, float], lw: float = 0.8):
    ops.append(f"q {color[0]:.3f} {color[1]:.3f} {color[2]:.3f} RG {lw:.2f} w {x1:.2f} {y1:.2f} m {x2:.2f} {y2:.2f} l S Q")


def draw_text(ops: list[str], x: float, y: float, text: str, font: str = "F1", size: float = 10.5, color: tuple[float, float, float] = (0.08, 0.11, 0.19)):
    ops.append(f"BT /{font} {size:.1f} Tf {color[0]:.3f} {color[1]:.3f} {color[2]:.3f} rg 1 0 0 1 {x:.2f} {y:.2f} Tm ({esc(text)}) Tj ET")


def build_pdf():
    objects: list[bytes] = []

    def add_obj(body: bytes | str) -> int:
        raw = body.encode("latin-1") if isinstance(body, str) else body
        objects.append(raw)
        return len(objects)

    f_reg = add_obj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>")
    f_bold = add_obj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>")
    f_obl = add_obj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>")

    img_objs: dict[str, tuple[int, int, int]] = {}
    for ch in MAIN_CHAPTERS:
        loaded = load_jpeg(ch["img"])
        if loaded:
            jpeg_bytes, iw, ih = loaded
            header = f"<< /Type /XObject /Subtype /Image /Width {iw} /Height {ih} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length {len(jpeg_bytes)} >>\nstream\n".encode("latin-1")
            footer = b"\nendstream"
            oid = add_obj(header + jpeg_bytes + footer)
            img_objs[ch["img"]] = (oid, iw, ih)

    pages_id = add_obj("<<PLACEHOLDER>>")
    page_ids: list[int] = []

    W, H = 595.0, 842.0
    LM, RM = 46.0, W - 46.0

    for idx in range(24):
        page_num = idx + 1
        ops: list[str] = []
        y = H - 48.0
        x_resources = f"<< /Font << /F1 {f_reg} 0 R /F2 {f_bold} 0 R /F3 {f_obl} 0 R >>"

        if idx < len(MAIN_CHAPTERS):
            ch = MAIN_CHAPTERS[idx]
            # Chapter Title FIRST (clean OCR outline title!)
            draw_text(ops, LM, y, ch["title"], "F2", 19.0, (0.12, 0.11, 0.30))
            y -= 8.0
            draw_line(ops, LM, y, RM, y, (0.31, 0.27, 0.90), 2.0)
            y -= 18.0
            draw_text(ops, LM, y, f"Compendio di Neurofisiologia · Corso di Medicina · Capitolo {page_num}", "F3", 9.5, (0.30, 0.34, 0.42))
            y -= 16.0

            if ch["img"] in img_objs:
                oid, iw, ih = img_objs[ch["img"]]
                im_name = f"/Im{page_num}"
                x_resources += f" /XObject << {im_name} {oid} 0 R >>"
                box_w = 340.0
                scale = min(box_w / iw, 148.0 / ih)
                dw, dh = iw * scale, ih * scale
                dx = LM + ((RM - LM) - dw) / 2.0
                draw_rect(ops, LM, y - dh - 26.0, RM - LM, dh + 32.0, (0.985, 0.988, 1.0), (0.85, 0.88, 0.94), 0.8)
                ops.append(f"q {dw:.2f} 0 0 {dh:.2f} {dx:.2f} {y - dh - 6.0:.2f} cm {im_name} Do Q")
                draw_text(ops, LM + 12.0, y - dh - 20.0, ch["cap"], "F3", 8.2, (0.35, 0.40, 0.48))
                y -= dh + 46.0

            for sec_title, bullets in ch["sections"]:
                draw_text(ops, LM, y, sec_title, "F2", 12.2, (0.20, 0.18, 0.52))
                y -= 16.0
                for b in bullets:
                    for line_i, ln in enumerate(wrap_lines(b, 84)):
                        prefix = "- " if line_i == 0 else "  "
                        draw_text(ops, LM + 10.0, y, prefix + ln, "F1", 10.2, (0.10, 0.13, 0.20))
                        y -= 14.0
                y -= 6.0

            # Clinical summary table
            y -= 4.0
            cols = [LM, LM + 118, LM + 236, LM + 360, RM]
            row_h = 20.0
            for r_i, row in enumerate(ch["table"]):
                bg = (0.94, 0.95, 0.98) if r_i == 0 else (1.0, 1.0, 1.0)
                draw_rect(ops, LM, y - row_h, RM - LM, row_h, bg, (0.80, 0.84, 0.90), 0.6)
                for c_i, cell in enumerate(row):
                    draw_text(ops, cols[c_i] + 6.0, y - 13.5, cell, "F2" if r_i == 0 else "F1", 8.8, (0.10, 0.13, 0.22))
                y -= row_h
        else:
            title, lead, sections = EXTRA_CHAPTERS[idx - len(MAIN_CHAPTERS)]
            draw_text(ops, LM, y, title, "F2", 18.0, (0.12, 0.11, 0.30))
            y -= 8.0
            draw_line(ops, LM, y, RM, y, (0.31, 0.27, 0.90), 1.8)
            y -= 18.0
            for ln in wrap_lines(lead, 86):
                draw_text(ops, LM, y, ln, "F3", 10.2, (0.26, 0.31, 0.40))
                y -= 14.0
            y -= 10.0
            for sec_title, bullets in sections:
                draw_text(ops, LM, y, sec_title, "F2", 12.5, (0.20, 0.18, 0.52))
                y -= 17.0
                for b in bullets:
                    for line_i, ln in enumerate(wrap_lines(b, 84)):
                        prefix = "- " if line_i == 0 else "  "
                        draw_text(ops, LM + 10.0, y, prefix + ln, "F1", 10.5, (0.10, 0.13, 0.20))
                        y -= 15.0
                y -= 10.0

            draw_rect(ops, LM, y - 62.0, RM - LM, 56.0, (0.93, 0.95, 1.0), (0.55, 0.58, 0.92), 0.9)
            draw_text(ops, LM + 12.0, y - 22.0, f"Sintesi clinica - Capitolo {page_num}", "F2", 10.5, (0.18, 0.16, 0.50))
            draw_text(ops, LM + 12.0, y - 38.0, "Correlare sempre decorso temporale, sede anatomica e reperti strumentali.", "F1", 9.8, (0.14, 0.17, 0.25))

        x_resources += " >>"
        # Clean bottom footer
        draw_line(ops, LM, 52.0, RM, 52.0, (0.86, 0.89, 0.94), 0.6)
        draw_text(ops, LM, 38.0, "Compendio di Neurofisiologia · Corso di Medicina", "F1", 8.5, (0.45, 0.50, 0.58))
        draw_text(ops, RM - 68.0, 38.0, f"Pagina {page_num} di 24", "F1", 8.5, (0.45, 0.50, 0.58))

        stream = "\n".join(ops).encode("latin-1")
        content_id = add_obj(f"<< /Length {len(stream)} >>\nstream\n".encode("latin-1") + stream + b"\nendstream")
        page_id = add_obj(
            f"<< /Type /Page /Parent {pages_id} 0 R /MediaBox [0 0 {W:.0f} {H:.0f}] "
            f"/Resources {x_resources} /Contents {content_id} 0 R >>"
        )
        page_ids.append(page_id)

    kids = " ".join(f"{pid} 0 R" for pid in page_ids)
    objects[pages_id - 1] = f"<< /Type /Pages /Kids [{kids}] /Count {len(page_ids)} >>".encode("latin-1")
    catalog_id = add_obj(f"<< /Type /Catalog /Pages {pages_id} 0 R >>")

    out = io.BytesIO()
    out.write(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets = [0]
    for i, obj in enumerate(objects, start=1):
        offsets.append(out.tell())
        out.write(f"{i} 0 obj\n".encode("latin-1"))
        out.write(obj)
        out.write(b"\nendobj\n")
    xref_pos = out.tell()
    out.write(f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode("latin-1"))
    for off in offsets[1:]:
        out.write(f"{off:010d} 00000 n \n".encode("latin-1"))
    out.write(f"trailer\n<< /Size {len(objects) + 1} /Root {catalog_id} 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("latin-1"))

    OUT_PDF.write_bytes(out.getvalue())
    print(f"Generated 24-page Type1+JPEG PDF: {OUT_PDF} ({OUT_PDF.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    build_pdf()
