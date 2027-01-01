<div align="center">

<img src="docs/assets/glauka-mark.svg" width="84" height="84" alt="Glauka">

# Glauka

**Think deeper. Map faster. 100% offline.**  
An offline-first mind-mapping, PDF OCR, and multi-view knowledge workspace for Desktop & Android Free.

[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPLv3-5b21b6?style=for-the-badge)](LICENSE)
[![Windows EXE](https://img.shields.io/badge/Windows_EXE-v1.0.4-4f46e5?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/marcelloderienzo/glauka/releases/download/v1.0.4/Glauka-Setup-1.0.4-Release.exe)
[![Android APK](https://img.shields.io/badge/Android_APK-v0.6.22-16a34a?style=for-the-badge&logo=android&logoColor=white)](https://github.com/marcelloderienzo/glauka/releases/download/v0.6.22/Glauka-Android-Free-0.6.22-Release.apk)
[![macOS DMG](https://img.shields.io/badge/macOS_DMG-v1.0.4_Beta-334155?style=for-the-badge&logo=apple&logoColor=white)](https://github.com/marcelloderienzo/glauka/releases)
[![Sponsor](https://img.shields.io/badge/Sponsor-GitHub_Sponsors-ea4aaa?style=for-the-badge&logo=githubsponsors&logoColor=white)](https://github.com/sponsors/marcelloderienzo)

[**Download Windows (.exe)**](https://github.com/marcelloderienzo/glauka/releases/download/v1.0.4/Glauka-Setup-1.0.4-Release.exe) · [**Download Android (.apk)**](https://github.com/marcelloderienzo/glauka/releases/download/v0.6.22/Glauka-Android-Free-0.6.22-Release.apk) · [**macOS (.dmg / Releases)**](https://github.com/marcelloderienzo/glauka/releases) · [**Official Website (`glauka.it`)**](https://glauka.it/#download)

</div>

---

## Direct Downloads

| Platform | Version | Package | Download |
| :--- | :---: | :---: | :--- |
| **Windows (10/11)** | `v1.0.4` | Setup `.exe` | [**Download `Glauka-Setup-1.0.4-Release.exe`**](https://github.com/marcelloderienzo/glauka/releases/download/v1.0.4/Glauka-Setup-1.0.4-Release.exe) |
| **Android Free (API 26+)** | `v0.6.22` | Signed `.apk` | [**Download `Glauka-Android-Free-0.6.22-Release.apk`**](https://github.com/marcelloderienzo/glauka/releases/download/v0.6.22/Glauka-Android-Free-0.6.22-Release.apk) |
| **macOS (12+, Universal)** | `v1.0.4` Beta | `.dmg` Image | [**Releases / `glauka.it`**](https://glauka.it/#download) *(published from macOS build host)* |

<p align="center">
  <img src="docs/assets/nervous-mappa-en.png" alt="Glauka Prisma Organic Mind Map Canvas (2x Retina)" width="100%">
</p>

## Why Glauka?

Most note-taking and mind-mapping apps trap your ideas behind subscriptions, sluggish web wrappers, or cloud lock-in. **Glauka** runs locally on your own device (Go + WebView on Desktop, native Android WebView on mobile) and turns a single `.glk` / `.json` project into **seven synchronized perspectives** — with **zero accounts, zero tracking, and instant offline speed**.

- **Markdown → Multiple Ordered Maps in One Click**: Paste a 400+ concept Markdown course and split it cleanly into ordered map tabs, switching seamlessly between **Balanced**, **Clockwise**, **Fluid**, **Columns**, **Right**, or **Left** layouts.
- **Offline PDF OCR Studio → New Balanced Maps**: Open dense multi-page PDFs locally (`PDF.js + Tesseract WASM`), inspect every detected line over the crisp original page, check scientific formulas (`Ca²⁺`, `Na⁺`, `mg`), and create **one new balanced map per page** or attach branches with a single Undo.
- **7 Synchronized Views from One Source of Truth**: Switch live between **Mind Map**, **Org Chart**, **Concept Tree**, **Kanban Board**, **Flowchart**, **Network Graph**, and **Timeline** without duplicating or re-typing anything.
- **Active Recall, Spaced Repetition & MathJax**: Built-in **SM-2 Flashcards** (linked back to their map node), high-resolution node illustrations, interactive notes preview, and sharp LaTeX/MathJax formulas.
- **Encrypted `PC ↔ Phone` Wi-Fi Pairing & `.glk` Security**: Transfer maps directly over your local Wi-Fi using pinned TLS (`QR + 6-digit confirmation`) or lock standalone `.glk` archives with AES-256-GCM passwords.
- **8 Built-In Languages**: English, Italian, German, Spanish, French, Portuguese, Arabic, and Simplified Chinese (`en`, `it`, `de`, `es`, `fr`, `pt`, `ar`, `zh-CN`).

## What's new: Buzan branches, free branches, plain words

- **Buzan · text on the branch**: soft, organic Tony Buzan/iMindMap-style branches that rise and curve; words rest just above the branch and follow its curve, even for very long text (the branch lengthens, then the text wraps along the curve without covering neighbours).
- **"+N" badge**: collapsing a branch shows a small pill with how many branches are hidden inside (e.g. `+12`); one click reopens them.
- **Free branches**: detach a branch and leave it free on the sheet, outside the map and not connected to the centre; move it, rename it, attach images, reattach or delete it — all undoable.
- **Classic unchanged**: the classic style is exactly as before; the old radial layout is no longer offered, but existing radial maps still open.
- **Plain words everywhere**: buttons, dialogs and messages rewritten in clear English and Italian, understandable without technical knowledge.
- **AI assistant (Pro, bring your own key)**: in the full Glauka app, AI creates maps from text, documents or dictation, translates, reorders and splits branches — always with a preview to approve and a single Undo. Your key, your provider: AI usage costs are paid to the provider you choose; without a key or network, everything else keeps working offline.

---

## Visual Tour (fresh 2× Retina captures)

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/view-orgchart.png" alt="Synchronized Organization Chart View" width="100%">
      <br><sub><b>7 Synchronized Views — Org Chart</b> rendered live from the same mind map tree</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/view-kanban.png" alt="Synchronized Kanban Board View" width="100%">
      <br><sub><b>Kanban Board</b> — track tasks and status columns without duplicating files</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/assets/flashcards.png" alt="SM-2 Active Recall Flashcards" width="100%">
      <br><sub><b>SM-2 Spaced Repetition Flashcards</b> — real `easeFactor`, `reps` &amp; paginated archive</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/assets/ocr-studio.png" alt="Offline PDF OCR Studio" width="100%">
      <br><sub><b>Offline PDF OCR Studio</b> — line-by-line translucent preview &amp; balanced maps per page</sub>
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/assets/android-mobile.png" alt="Glauka Android Free mobile editor" width="28%">
  &nbsp;&nbsp;&nbsp;
  <img src="docs/assets/android-style-branches.png" alt="Glauka Android Free branch style inspector" width="28%">
  <br><sub><b>Android Free (v0.6.22)</b> — clean mobile canvas &amp; branch style picker directly in the Style inspector</sub>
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

New to the codebase? Start with [`docs/START_HERE.md`](docs/START_HERE.md), then [`docs/CODE_NAVIGATION.md`](docs/CODE_NAVIGATION.md).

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
