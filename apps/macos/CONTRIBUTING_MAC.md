# Guida alla collaborazione su macOS (`apps/macos/`)

Questa guida è pensata per chi sviluppa e migliora **Glauka su macOS** (anche con l'aiuto di Antigravity o altri assistenti): l'obiettivo è lasciare **piena libertà creativa e stilistica** sull'esperienza nativa Apple, mantenendo allo stesso tempo una convivenza pulita con **Windows** e **Android**.

---

## 1. Dove lavorare (e massima libertà stilistica su Mac)

- **Area macOS nativa (`apps/macos/`):**
  - `apps/macos/native/main.swift` (finestra Cocoa/WKWebView, menu bar Apple, eventi nativi, bridge)
  - `apps/macos/native/Clipboard.swift` (appunti nativi macOS)
  - `apps/macos/native/mac-edit.js` (integrazione `Cmd+C/V/X/Z/A`, comportamenti WebKit su Mac)
  - `apps/macos/native/Info.plist`, `NativeMessages.json`, `*.lproj/`
  - Qui hai **carta bianca su stile, UI nativa macOS, scorciatoie `Cmd`, gestione trackpad e feeling Apple**: finché la modifica resta confinata a `apps/macos/` (o a classi/guardie specifiche per macOS), Windows e Android non ne risentono.

- **Componenti Desktop condivisi (`apps/desktop-shared/` e `packages/editor-ui/`):**
  - Quando aggiungi su Mac una funzione che oggi esiste solo su Windows (o migliori una finestra/pannello dell'editor condiviso), stai toccando il layer comune.
  - **Regola pratica:** integra la novità in modo che funzioni bene su **entrambi** Windows e macOS (usando guardie di piattaforma come `navigator.platform` / `isMac` solo dove serve davvero differenziare `Cmd` vs `Ctrl` o dettagli Apple).

---

## 2. Come organizzare i commit e i push

Per rendere immediato capire cosa resta solo su Mac e cosa va riallineato anche con Windows e con la repo privata:

1. **Lavora preferibilmente su un ramo dedicato** (es. `mac/native-toolbar` o `mac/trackpad-zoom`) e apri una **Pull Request verso `main`**, oppure usa tag chiari nei messaggi di commit:
   - **`[macOS-only]`** — modifiche solo stilistiche, Swift/WebKit, menu Apple, scorciatoie `Cmd` o risorse in `apps/macos/`. Restano isolate sul lato Mac senza impatto su Windows.
   - **`[macOS+shared]`** — modifiche che toccano file in `apps/desktop-shared/` o `packages/editor-ui/` (quindi condivise con Windows). Nella descrizione indica brevemente cosa cambia anche su Windows, così il proprietario può testarlo e allinearlo nella repo privata.

---

## 3. Nota sulla repo pubblica (`glauka`)

Nella repository pubblica Open Source i moduli proprietari (AI Studio, Voice Studio, TTS neurale, licenze Pro) sono intenzionalmente sostituiti da stub neutri. È tutto normale: non serve aggiungere chiavi API o reimplementare stub AI qui dentro.

---

## 4. Controlli rapidi consigliati prima del push

- **Sempre (veloce, su qualsiasi sistema):**
  ```bash
  npm run test:structure
  node --test apps/macos/tests/*.test.js
  ```
- **Su Mac (quando tocchi Swift o Go):**
  ```bash
  swiftc -framework Cocoa apps/macos/native/Clipboard.swift apps/macos/tests/clipboard/main.swift -o /tmp/neuromap-clipboard-tests && /tmp/neuromap-clipboard-tests
  cd apps/desktop-shared/src && go test ./...
  ```
- Se modifichi file caricati dall'editor (`apps/desktop-shared/editor/` o `packages/editor-ui/`), verifica che l'ordine in `apps/desktop-shared/editor/sources.json` resti valido (`npm run test:structure` lo controlla automaticamente).
