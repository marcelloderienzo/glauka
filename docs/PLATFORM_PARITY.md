# Funzioni e compatibilità (Stato verificato)

> **Ultimo aggiornamento:** 30 dicembre 2026 · **Sorgente di verità versioni:** [`versions.json`](../versions.json)

| Piattaforma | Versione ufficiale | Note |
| --- | --- | --- |
| **Desktop Editor (Windows / macOS)** | **`1.0.4`** | Sorgenti condivisi in `apps/desktop-shared/editor/` + backend Go (`apps/desktop-shared/src/`). |
| **Android Free** | **`0.6.22`** (`version_code: 28`, base storica `6.16.0`) | `apps/android/editor/` + shell Java/WebView (`apps/android/native/`). Esclude AI Studio/Developer desktop. |
| **Glauka Studio** | **`1.0.0`** | Servizio separato locale (`port: 3940`). |

## Matrice di parità reale Desktop vs Android

| Area | Desktop (`1.0.4`) | Android Free (`0.6.22`) |
| --- | --- | --- |
| **Motore mappa (`packages/map-core/`)** | ✅ Completo (`MAX_TABS=100`, `MAX_NODES=50000`) | ✅ Condiviso (`MAX_TABS=100`, `MAX_NODES=50000`) |
| **Layout organico, radiale (con cap), floating e immagini allegate** | ✅ Completo (`_nmAttachedPictures`, `balanceBias`) | ✅ Allineato (`_nmAttachedPictures`, `balanceBias`, `radialRibbon` cap) |
| **Renderer canvas & spatial index** | ✅ `fast-canvas.js` + `fast-canvas-spatial.js` + griglia batched | ✅ `fast-canvas-spatial.js` incluso in staging + griglia batched + `drawBoundariesRecursive` iterativo |
| **Drag & drop, anteprima e multi-touch** | ✅ `preview === commit`, isolamento `ownFloat`, cancel su pinch | ✅ Condiviso + cancel immediato al 2° dito |
| **Stile rami nell'inspector** | ✅ Settings Center (`#gl-branches-control`) | ✅ Accordion *Rami e collegamenti* nell'inspector (senza `radial`) |
| **Persistenza, Recovery & Anti-data-loss** | ✅ Guard `originSheetCount`, SHA-256 `.xmind`, reset identità `#menu-new-map` | ✅ Guard `originSheetCount`, SHA-256 `.xmind`, `androidDocId*` persistiti, reset identità `#menu-new-map` |
| **Import/Export OPML** | ✅ `_note` e `url` preservati (Core + Export Hub) | ✅ Condiviso via `packages/map-core/` |
| **Spaced Repetition (Flashcard)** | ✅ SM-2 (`easeFactor` 1.3–3.0, `reps`, whitelist import, paginazione archivio >120) | ✅ SM-2 (`easeFactor` 1.3–3.0, `reps`, whitelist import) |
| **AI Studio, OCR offline PDF, Knowledge DB, Version History, Split View** | ✅ Inclusi nell'edizione Desktop | ⚠️ Non tutti montati nel bundle Free (`apps/android/editor/sources.json`: 25 file vs 85 Desktop) |
| **Localizzazione (8 lingue offline)** | ✅ IT, EN, DE, ES, FR, PT, AR, ZH-CN | ✅ IT, EN, DE, ES, FR, PT, AR, ZH-CN |

## Limiti noti (onesti)

- **Android vs Desktop**: `apps/android/editor/sources.json` carica un sottoinsieme mirato (`25` sorgenti contro `85` Desktop) per mantenere l'app leggera e focalizzata sulla modifica touch. Funzioni come OCR/PDF studio completo, Split View, Knowledge DB avanzato e AI Studio restano Desktop-first.
- **PDF export**: attualmente esporta pagine JPEG ad alta risoluzione (testo non selezionabile); la generazione PDF vettoriale con font embedded è prevista come modulo dedicato futuro.
- **OCR offline**: attualmente include il modello `ita-best-wasm6` (italiano); i pacchetti multilingua scaricabili on-demand sono da integrare separatamente.
- **Verifica fisica**: i test automatici Node, Go, Python e Playwright verificano logica, bundling e WebView Chromium; installazione e prove fisiche su Windows, macOS e dispositivi Android restano verifiche manuali prima del rilascio pubblico.
- **Firma Windows**: gli eseguibili compilati localmente senza certificato Authenticode mostrano l'avviso SmartScreen.
