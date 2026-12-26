# Quick Start Guide — ThaiGeo Studio `v1.3.0` (5 Minutes)

> For full details, see the [English User Manual](USER_MANUAL_EN.md) · [คู่มือเริ่มต้นใช้งานด่วน (TH)](QUICK_START_TH.md)

## 1. Create Your First Dynamic Construction (Circumcircle)
1. Confirm **Geometry Studio** is active in the top Workspace Switcher.
2. Open the **Points** group → **Point**, and click three locations to create `A`, `B`, and `C`.
3. Open **Polygons** → **Triangle**, and click `A` → `B` → `C`.
4. Open **Triangle Centers** → **Circumcircle**, and click `A` → `B` → `C` (or intersect two perpendicular bisectors).
5. **Right-click anywhere on the canvas** (or press `Esc`) to switch immediately to **Select / Move**, then drag vertex `A` — the circumcircle updates dynamically in real time.

## 2. Select, Move & Edit Objects
1. In **Select / Move** mode, right-click any object to open the **Object Context Menu**.
2. Choose **Edit Label / LaTeX** to set formatted display labels (e.g., `$A_1$`, `$\theta$`) without altering the underlying Reference Name or formulas.
3. Choose **Object Properties** to open the on-demand **Properties Inspector** for color, stroke style, or angle marker mode (`Auto` / `Arc` / `Right ∟`). Select multiple objects with `Shift + Drag` (marquee) or `Ctrl/⌘ + Click`.

## 3. Save & Reopen a Project
1. Press **`Ctrl/⌘ + S`** (or **File → Save**) to open the **Unified Save Dialog** on first save.
2. Choose either or both destinations: **Local Library (IndexedDB)** and/or **Device File (`.thaigeo`)**.
   - On desktop browsers supporting the File System Access API (e.g., Chromium/Edge), subsequent `Ctrl+S` writes directly to the remembered file handle (use `Ctrl/⌘ + Shift + S` for Save As).
   - On browsers without File System Access API (e.g., Firefox/Safari), Device File saving uses standard browser download.
3. Reopen saved files via **File → Open** (`.thaigeo`) or press `Ctrl/⌘ + O` for the Local Library. *(Export `.thaigeo` backups outside the browser regularly, as IndexedDB is browser- and origin-bound.)*

## 4. Import a GeoGebra (`.ggb`) File
1. Choose **File → Open Project File (`.thaigeo` / `.ggb`)** for a single file, or **File → Batch Import** for multiple `.ggb`/`.thaigeo` files.
2. Inspect the **Import Review Diagnostics** modal, which separates imported source objects, internal helper objects, and any unsupported omissions.
3. Confirm import — supported constructions remain fully draggable and dynamic, and can be saved as `.thaigeo` or `.thaigeodeck`.

## 5. Create a Basic Lesson Deck
1. Switch the top Workspace Switcher to **Lesson Deck Studio**.
2. Add slides from the bottom **Horizontal Filmstrip** (blank slide, duplicate, Project Library import, or multi-file Batch Import).
3. Click **Present** for full-screen classroom presentation with `Auto Fit` framing, navigate with `←`/`→`, drag points temporarily without overwriting saved slides, use **Reset Slide** or **Save State**, and press `Ctrl/⌘ + S` to save the entire deck.

## 6. Export an Academic Figure
1. Click **Export Figure** in Geometry Studio (or use the Filmstrip **Export** dropdown in Lesson Deck Studio to export the entire deck or current slide).
2. Choose the best format for your workflow:
   - **SVG / PNG (300–600 DPI)**: General slides and word processors.
   - **Hybrid Publication PDF** (or **Multipage Deck PDF**): 100% vector geometry with Thai/LaTeX labels.
   - **TikZ / PGFPlots (`standalone_xelatex`)**: Publication papers and theses requiring searchable vector Thai + LaTeX typography.
