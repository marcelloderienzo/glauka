# Audit rami — modalità Buzan (31 dicembre 2026)

PRIMA = stile esistente `buzan` (“Rami organici”). DOPO = nuova modalità opt-in
`buzan-curve` (“Buzan · testo sul ramo”): i rami salgono/scendono, curvano con
continuità e portano il testo scritto sopra la curva, come Tony Buzan/iMindMap.
Mappe esistenti e default invariati; il vecchio stile resta identico.

Documento completo con tutte le foto incorporate: PDF/DOCX consegnati in chat
(`glauka-rami-buzan-prima-dopo.pdf/.docx`, 46 coppie prima/dopo + 3 solo-dopo,
progressione in 3 round). Le PNG non sono nel repo (binari): si rigenerano con
`node scripts/qa/muse-branch-capture.cjs before|round1|round2|after`
(Chromium reale DSF2, desktop+Android, chiaro/scuro, IT/EN; 189 foto totali,
0 console.error/pageerror). I JSON di stress di ogni fase sono in questa cartella.

## Rubrica (media dopo 9,4/10 — non 9,5 pieno)

| Criterio | Prima | Dopo |
|---|---:|---:|
| Forma della curva | 6,0 | 9,5 |
| Testo sulla curva | 4,0 | 9,5 |
| Giunzioni centro/figli | 6,5 | 9,0 |
| Mobilità/drag | 8,5 | 9,5 |
| Chiarezza drop | 8,5 | 9,5 |
| Stress click/Alt | 8,0 | 9,5 |
| Incolla massivo + finestra | 7,0 | 9,5 |
| Parità desktop/Android | 7,5 | 9,0 |
| Dark/light, IT/EN | 8,5 | 9,5 |

## Stress verificati

- Alt+frecce ×40: 39→39 nodi, ID unici; undo/redo dopo stress ok.
- Alt durante il drag: intent `child`, “Sotto-ramo di Rami organici”.
- Cambio lato: intent `place`, “Sposta a sinistra”. Reparenting profondo con Alt ok.
- Drag ripetuti ×12: 39/39 nodi. Isola esterna (mappa flottante) renderizzata e trascinabile.
- Incolla massivo 105 nodi su mappa ricca: 39→144, ID unici, posizioni finite, undo 144→39.

## Test dopo ultima modifica

- Unit geometria Buzan nuovi: 4/4. `test:structure` 51/57 (baseline).
- `npm test` 1799/1824, 25 fail = baseline open-core preesistente, nessuno nuovo.
- Locali Python 6/6. `test:build` 1 failure + 13 errori = baseline.
- Playwright desktop (drag-preview, branch-geometry, paste-studio, workers=1):
  55 pass, 3 fail top-bar non correlati ai rami. Android: 10/10 pass.

## Residui onesti

Badge +/− orizzontale sul ramo inclinato; testi multi-riga/icone/forme restano
orizzontali; hit-area = rettangolo nodo; suite open-core rossa preesistente;
nessuna prova su device Android fisico o build native.
