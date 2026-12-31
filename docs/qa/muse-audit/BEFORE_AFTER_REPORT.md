# Glauka — Audit PRIMA / DOPO
Branch `audit/muse-ruthless-ui-functional-polish` da `main` b068878 · Desktop 1440×900 + 1024px, Android 390×844, light/dark, IT/EN, Chromium reale DSF 2.
77 schermate confrontate, 21 cambiate · 0 console.error/pageerror prima e dopo · PNG in archivio separato (il connettore GitHub non supporta binari), link relativi invariati.
Test: npm test 1795/1820 pass (main: 1786/1813, 27 fail → 25 preesistenti) · structure 51/57 · locali Python OK · Playwright mirati verdi salvo 3 preesistenti su main.
Fix non fotografabili: P0 salvataggio Android multi-mappa non distrugge più le altre schede; saveAllTabs Android; Tab/Delete su controlli non modificano la mappa; duplicateTab conserva draft e flashcard; filtri flashcard ripristinati.

## Viste collegate

### 1. Kanban desktop: "Adatta" da 17% illeggibile a 100% leggibile
> **Miglioramento:** il fit usava l'altezza totale della colonna più lunga e schiacciava la bacheca al 17%; ora adatta la larghezza, mostra le intestazioni di colonna e scorre in verticale.

| PRIMA | DOPO |
|:---: |:---: |
|![Prima](before/desktop-light-it-view-kanban.png) |![Dopo](after/desktop-light-it-view-kanban.png) |

### 2. Organigramma desktop: "Adatta" mostra tutto il grafico
> **Miglioramento:** prima restava all'85% con schede tagliate ai bordi; ora adatta davvero l'intero organigramma nella finestra (29% su questa mappa larga).

| PRIMA | DOPO |
|:---: |:---: |
|![Prima](before/desktop-light-it-view-orgchart.png) |![Dopo](after/desktop-light-it-view-orgchart.png) |

### 3. Albero concettuale desktop: fit leggibile
> **Miglioramento:** prima le schede erano microscopiche a sinistra; ora il fit ha un pavimento di leggibilità e centra il contenuto.

| PRIMA | DOPO |
|:---: |:---: |
|![Prima](before/desktop-light-it-view-concept-tree.png) |![Dopo](after/desktop-light-it-view-concept-tree.png) |

### 4. Rete concettuale desktop: fit leggibile
> **Miglioramento:** stesso pavimento di leggibilità e centratura sui bounds reali delle schede.

| PRIMA | DOPO |
|:---: |:---: |
|![Prima](before/desktop-light-it-view-concept-network.png) |![Dopo](after/desktop-light-it-view-concept-network.png) |

### 5. Flusso di lavoro desktop: fit e reset zoom senza duplicati
> **Miglioramento:** il pulsante reset non duplica più lo status "100%": ora è "1:1", e il fit non scende sotto la soglia leggibile.

| PRIMA | DOPO |
|:---: |:---: |
|![Prima](before/desktop-light-it-view-flowchart.png) |![Dopo](after/desktop-light-it-view-flowchart.png) |

### 6. Linea del tempo desktop: fit coerente
> **Miglioramento:** timeline eccezionalmente larghe si adattano davvero alla finestra invece di restare tagliate; quelle normali restano leggibili.

| PRIMA | DOPO |
|:---: |:---: |
|![Prima](before/desktop-light-it-view-timeline.png) |![Dopo](after/desktop-light-it-view-timeline.png) |

### 7. Kanban Android: toolbar in una riga scorrevole
> **Miglioramento:** prima i controlli vista occupavano tre righe (un terzo dello schermo); ora una riga sola scorrevole orizzontalmente.

| PRIMA | DOPO |
|:---: |:---: |
|![Prima](before/android-light-it-view-kanban.png) |![Dopo](after/android-light-it-view-kanban.png) |

### 8. Organigramma Android: toolbar compatta
> **Miglioramento:** stessa toolbar a una riga, più spazio al diagramma.

| PRIMA | DOPO |
|:---: |:---: |
|![Prima](before/android-light-it-view-orgchart.png) |![Dopo](after/android-light-it-view-orgchart.png) |

### 9. Albero concettuale Android: toolbar compatta
> **Miglioramento:** stessa toolbar a una riga, più spazio al diagramma.

| PRIMA | DOPO |
|:---: |:---: |
|![Prima](before/android-light-it-view-concept-tree.png) |![Dopo](after/android-light-it-view-concept-tree.png) |

## Drag & drop

### 10. Drag riordino: la destinazione non è più coperta dal messaggio
> **Miglioramento:** prima il riquadro "Sposta dentro…" copriva la drop zone; ora è una pillola HUD in basso che non nasconde mai il bersaglio.

| PRIMA | DOPO |
|:---: |:---: |
|![Prima](before/desktop-light-it-drag-reorder-during.png) |![Dopo](after/desktop-light-it-drag-reorder-during.png) |

### 11. Drag reparenting: HUD di destinazione in basso
> **Miglioramento:** "Sotto-ramo di Canvas" non copre più il nodo bersaglio durante il trascinamento.

| PRIMA | DOPO |
|:---: |:---: |
|![Prima](before/desktop-light-it-drag-reparent-during.png) |![Dopo](after/desktop-light-it-drag-reparent-during.png) |

### 12. Drag non valido: messaggio senza coprire la mappa
> **Miglioramento:** anche "Spostamento non disponibile" è ora una pillola in basso, fuori dalla zona di rilascio.

| PRIMA | DOPO |
|:---: |:---: |
|![Prima](before/desktop-light-it-drag-side-switch-during.png) |![Dopo](after/desktop-light-it-drag-side-switch-during.png) |

### 13. Drag completato: stato finale pulito
> **Miglioramento:** il riordino resta identico, senza residui del messaggio di trascinamento sulla mappa.

| PRIMA | DOPO |
|:---: |:---: |
|![Prima](before/desktop-light-it-drag-reorder-after.png) |![Dopo](after/desktop-light-it-drag-reorder-after.png) |

## Azioni primarie e Home

### 14. Dialogo salvataggio: "Salva" è finalmente primario
> **Miglioramento:** una regola CSS generica con specificità ID sbiadiva tutte le azioni primarie; ora Salva è pieno e Non salvare è chiaramente distruttivo.

| PRIMA | DOPO |
|:---: |:---: |
|![Prima](before/desktop-light-it-close-dirty-dialog.png) |![Dopo](after/desktop-light-it-close-dirty-dialog.png) |

### 15. Export Hub: "Esporta" primario
> **Miglioramento:** stessa causa CSS: ora Esporta ha il peso visivo dell'azione principale, Annulla resta secondario.

| PRIMA | DOPO |
|:---: |:---: |
|![Prima](before/desktop-light-it-export-hub.png) |![Dopo](after/desktop-light-it-export-hub.png) |

### 16. Home desktop: un solo "Nascondi guida"
> **Miglioramento:** prima c'erano due pulsanti identici; ora un solo controllo alla volta.

| PRIMA | DOPO |
|:---: |:---: |
|![Prima](before/desktop-light-it-01-home.png) |![Dopo](after/desktop-light-it-01-home.png) |

### 17. Home desktop scura: un solo controllo guida
> **Miglioramento:** stessa deduplicazione in tema scuro.

| PRIMA | DOPO |
|:---: |:---: |
|![Prima](before/desktop-dark-it-01-home.png) |![Dopo](after/desktop-dark-it-01-home.png) |

### 18. Home desktop EN: un solo controllo guida
> **Miglioramento:** stessa deduplicazione in inglese ("Hide guide" una volta sola).

| PRIMA | DOPO |
|:---: |:---: |
|![Prima](before/desktop-light-en-01-home.png) |![Dopo](after/desktop-light-en-01-home.png) |

### 19. Benvenuto Android: CTA primaria piena
> **Miglioramento:** "Inizia a creare" era solo testo e la secondaria aveva il bordo (gerarchia invertita); ora la primaria è viola piena con testo bianco.

| PRIMA | DOPO |
|:---: |:---: |
|![Prima](before/android-light-it-01-welcome.png) |![Dopo](after/android-light-it-01-welcome.png) |

### 20. Benvenuto Android scuro: CTA primaria piena
> **Miglioramento:** stessa gerarchia corretta in tema scuro.

| PRIMA | DOPO |
|:---: |:---: |
|![Prima](before/android-dark-it-01-welcome.png) |![Dopo](after/android-dark-it-01-welcome.png) |

### 21. Benvenuto Android EN: CTA primaria piena
> **Miglioramento:** stessa gerarchia corretta in inglese.

| PRIMA | DOPO |
|:---: |:---: |
|![Prima](before/android-light-en-01-welcome.png) |![Dopo](after/android-light-en-01-welcome.png) |
