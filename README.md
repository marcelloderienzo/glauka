<div align="center">

<img src="docs/assets/glauka-mark.svg" width="84" height="84" alt="Glauka">

# Glauka

**Think deeper. Map faster. 100% offline.**  
An offline-first mind-mapping, PDF OCR, and multi-view knowledge workspace for Desktop & Android Free.

[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPLv3-5b21b6?style=for-the-badge)](LICENSE)
[![Android Free](https://img.shields.io/badge/Android_Free-v0.6.22-16a34a?style=for-the-badge&logo=android&logoColor=white)](https://github.com/marcelloderienzo/glauka/releases/tag/v0.6.22)
[![Desktop Core](https://img.shields.io/badge/Desktop_Core-v1.0.4-334155?style=for-the-badge)](https://glauka.it)
[![Telemetry](https://img.shields.io/badge/Telemetry-Zero-0f172a?style=for-the-badge)](https://github.com/marcelloderienzo/glauka)
[![Sponsor](https://img.shields.io/badge/Sponsor-GitHub_Sponsors-ea4aaa?style=for-the-badge&logo=githubsponsors&logoColor=white)](https://github.com/sponsors/marcelloderienzo)

[**Download Android APK (v0.6.22)**](https://github.com/marcelloderienzo/glauka/releases/download/v0.6.22/Glauka-Android-Free-0.6.22-Release.apk) · [**Watch 60s Live Tour (`glauka.it`)**](https://glauka.it/#tour) · [**Official Website & Pro**](https://glauka.it/#download)

</div>

---

<p align="center">
  <img src="docs/assets/nervous-mappa-en.png" alt="Glauka Prisma Organic Mind Map Canvas" width="100%">
</p>

## Why Glauka?

Most note-taking and mind-mapping apps trap your ideas behind subscriptions, sluggish web wrappers, or cloud lock-in. **Glauka** runs locally on your own device (Go + WebView on Desktop, native Android WebView on mobile) and turns a single `.glk` / `.json` project into **seven synchronized perspectives** — with **zero accounts, zero tracking, and instant offline speed**.

- **Markdown → Multiple Ordered Maps in One Click**: Paste a 400+ concept Markdown course and split it cleanly into ordered map tabs, switching seamlessly between **Balanced**, **Clockwise**, **Fluid**, **Columns**, **Right**, or **Left** layouts.
- **Offline PDF OCR Studio → New Balanced Maps**: Open dense multi-page PDFs locally (`PDF.js + Tesseract WASM`), inspect every detected line over the crisp original page, check scientific formulas (`Ca²⁺`, `Na⁺`, `mg`), and create **one new balanced map per page** or attach branches with a single Undo.
- **7 Synchronized Views from One Source of Truth**: Switch live between **Mind Map**, **Org Chart**, **Concept Tree**, **Kanban Board**, **Flowchart**, **Network Graph**, and **Timeline** without duplicating or re-typing anything.
- **Active Recall, Spaced Repetition & MathJax**: Built-in **SM-2 Flashcards** (linked back to their map node), high-resolution node illustrations, interactive notes preview, and sharp LaTeX/MathJax formulas.
- **Encrypted `PC ↔ Phone` Wi-Fi Pairing & `.glk` Security**: Transfer maps directly over your local Wi-Fi using pinned TLS (`QR + 6-digit confirmation`) or lock standalone `.glk` archives with AES-256-GCM passwords.
- **8 Built-In Languages**: English, Italian, German, Spanish, French, Portuguese, Arabic, and Simplified Chinese (`en`, `it`, `de`, `es`, `fr`, `pt`, `ar`, `zh-CN`).

---

## Visual Tour

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/ocr-studio.png" alt="Offline PDF OCR Studio" width="100%">
      <br><sub><b>Offline PDF OCR Studio</b> — line-by-line translucent preview &amp; one-click new balanced maps per page</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/math-formulas.png" alt="MathJax Formulas Mind Map" width="100%">
      <br><sub><b>Crisp MathJax &amp; Scientific Maps</b> — clean formulas, branch typography &amp; high-res exports</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/view-orgchart.png" alt="Synchronized Organization Chart View" width="100%">
      <br><sub><b>7 Synchronized Views</b> — instant Org Chart, Tree, Kanban Board, Flowchart &amp; Timeline</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/flashcards.png" alt="SM-2 Active Recall Flashcards" width="100%">
      <br><sub><b>Built-In SM-2 Flashcards</b> — active recall &amp; spaced repetition tied directly to map branches</sub>
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/assets/lan-share.png" alt="Encrypted PC to Phone LAN Transfer" width="68%">
  <br><sub><b>Encrypted PC ↔ Phone Handoff</b> — local QR Wi-Fi pairing &amp; AES-256-GCM password-locked backups</sub>
</p>

---

## Open Source Core vs. Glauka Pro

Glauka follows a transparent **Open Core + Dual-License** model: every core feature needed to build maps, read PDFs offline, study flashcards, and sync across devices stays **Open Source (`AGPL-3.0`)** here, while the optional commercial Pro tier funds ongoing development.

| Capability | Glauka Open Source (`AGPLv3`) | Glauka Pro (`Microsoft Store` / `glauka.it`) |
| :--- | :---: | :---: |
| Infinite Canvas & 7 Synchronized Views | ✅ Included | ✅ Included |
| Markdown Multi-Tab Importer & Balanced Export | ✅ Included | ✅ Included |
| Offline PDF OCR Studio (`PDF.js + Tesseract WASM`) | ✅ Included | ✅ Included |
| SM-2 Flashcards, MathJax & High-Res Exports | ✅ Included | ✅ Included |
| AES-256-GCM `.glk` & LAN `PC ↔ Phone` QR Sync | ✅ Included | ✅ Included |
| Android Free APK ([v0.6.22 Release](https://github.com/marcelloderienzo/glauka/releases/tag/v0.6.22)) | ✅ Included | — |
| **AI Studio** (Map Gen, Node Expand, Etymology, Q&A over PDF) | ❌ Excluded | ✅ Proprietary (BYOK + Free Google AI Mode) |
| **Voice Studio & Narrated Views** | ❌ Excluded | ✅ Proprietary |

---

## Repository Structure

```text
├── packages/
│   ├── map-core/         # Pure tree algorithms, balanced layouts, serializers
│   ├── map-sharing/      # AES-256-GCM encrypted handoffs & LAN peer protocol
│   ├── cloud-sync/       # Revision conflict detection & local storage queues
│   └── editor-ui/        # Modular canvas, 7 views, study tools & localization
├── apps/
│   ├── desktop-shared/   # Go local runtime, file recovery & pinned LAN TLS bridge
│   └── android/          # Android Free WebView shell & Java platform bridges
└── scripts/release/      # Deterministic editor bundling & verification tests
```

## Quick Start & Verification

```bash
# Run core JavaScript test suite
npm test

# Stage Desktop / Android web bundles
python scripts/release/prepare.py windows ./dist/windows
python scripts/release/prepare.py android ./dist/android

# Run Go native backend tests
cd apps/desktop-shared/src && go test ./...
```

---

## Support Glauka

Glauka is built to keep core mind-mapping, offline OCR, and active study tools free and private for students and researchers everywhere. If Glauka helps you study or organize your work, consider supporting ongoing development:

- **[Sponsor on GitHub](https://github.com/sponsors/marcelloderienzo)** — one-time or monthly contributions directly via GitHub Sponsors.
- **[Get Glauka Pro](https://glauka.it/#download)** — unlock AI Studio and support long-term maintenance.

---

## License, Dual-Licensing & Trademarks

- **Source Code:** Licensed under **GNU AGPLv3** ([`LICENSE`](LICENSE)). Any modified version distributed or served over a network must disclose its full modified source under AGPLv3.
- **Commercial Licensing:** Dedicated commercial licenses without AGPLv3 copyleft obligations are available through **Glauka** (`glauka.app@outlook.com`) — see [`TRADEMARK.md`](TRADEMARK.md).
- **Contributing:** Pull requests are welcome under the terms of [`CLA.md`](CLA.md).
- **Trademarks:** The *Glauka* name, logo, and official release signatures remain exclusive property of their owner ([`TRADEMARK.md`](TRADEMARK.md)).
