# Tablecraft — Free Solo-Chef Dinner Hosting & Plating Studio

**Tablecraft** brings the entire 3-stage Solo-Chef Dinner Hosting workflow into a friendly, mobile-hardened (`360px`–`1440px`), accessible web application for **anyone** — no Antigravity IDE, no command line, no backend server, and **zero paid API keys required**.

---

## Two 100% Free Operating Modes

### 1. Instant Zero-Key Studio Mode (Works Offline Out of the Box)
Open the web app in any browser and start planning immediately with **zero sign-up and zero API keys**:
- **5 Chef-Curated 5-Course Menus (25 mix-and-match dishes):** Aperitif, Welcome Snack, Star Main, Side / Salad Counterpoint, and Make-Ahead Dessert designed specifically for **one pair of hands**.
- **Bring Your Own Recipes Offline:**
  - Drag and drop a **CopyMeThat `.zip` or `.html` export** straight into your browser (parsed 100% locally via Web Platform `DecompressionStream` + `DOMParser`).
  - Paste any recipe text from a message, note, or cookbook and parse ingredients + steps offline.
- **Stage 1 — Menu, Hard Exclusions & Home Kitchen Fit:**
  - Guest scaling (`2`–`12+` guests) with culinary fraction rounding, `fixed_batch` preservation, and discrete package rounding (`Math.ceil`).
  - Dietary pills + **Negation-Aware Hard Exclusions** (e.g., `NO PÂTÉ`, `no shellfish`, `cilantro`) with automatic hidden-derivative detection (*Worcestershire → anchovy*, *farro → gluten*, *pecorino → dairy*).
  - **Inverted Missing-Gear Check:** Only asks about unusual gear required by your chosen dishes and swaps in automatic home-kitchen fallbacks when unchecked.
  - **6 Home Dishware Palettes:** Warm Cream Stoneware, White Bistro Porcelain, Charcoal Matte Slate, Celadon Sage Ceramic, Terracotta Clay, and Clear Glassware.
- **Stage 2 — Interactive `3×3` Plating & Tablescape Blueprint Studio:**
  - Vessel-color-matched parametric **Chef SVG Blueprints** (`320×220`) across **Casual (`L1`)**, **Bistro (`L2`)**, and **Artisan (`L3`)** × 3 distinct compositions (`v1`, `v2`, `v3`) — zero paid image-generation calls required.
  - Dynamic guest-count overhead **Tablescape SVG Blueprints** (`Option A: Warm Linen & Candles`, `Option B: Bistro Slate & Greenery`, `Option C: Sunlit Citrus & Wood`).
  - Live **Solo-Chef Plating Effort Mix Bar** warning before dinner night gets stressful if multiple courses pick high-touch `L3` plating.
- **Stage 3 — Deterministic 6-Tab Chronological Mission Center:**
  - Browser-native **Solo-Chef Compiler** serializing every `active` hands-on task backwards from `T-0` (`solo_chef_conflicts === 0`), checking single-oven temperature collisions, and inserting guest-scaled phase & step **Buffer Lines**.
  - **6 Tabs:** `1. Overview`, `2. Shop & Gear` (composable store/course filters + live receipt budget reconciliation), `3. Recipes` (scaled yields + provenance badges), `4. Plating & Table` (locked Target Look cards + highlighted timeline pins), `5. Mission Command` (`Mark Done → Next`, live countdown timers, gesture-unlocked Web Audio 3-chime alerts, Screen Wake Lock, clickable 6-column Swimlane), and `6. Debrief` (structured reflection + 1-click exports).
- **Portable Exports:** Download a standalone offline **Single-File Kitchen `.html`**, **Obsidian `.md`** Hosting Run-Sheet, or `.json` backup.

---

### 2. Optional Google AI Studio Free-Tier Mode ($0 BYOK)
Non-technical users who want custom AI generation can click **"Free Gemini AI"** in the top bar for a 3-step guided setup using a free key from [Google AI Studio](https://aistudio.google.com/apikey) (**no credit card or billing account required**):

| Free-Tier Capability | Verified Google AI Studio Free-Tier Model / Tool | Cost |
| :--- | :--- | :--- |
| Custom 5-course Menu Sommelier + Structured JSON | `gemini-4-hydrogen` → `gemini-3.5-flash-lite` → `gemini-3.8-flash` | **$0 Free Tier** |
| Recipe URL Import | Gemini Free `url_context` + `google_search` grounding (500 RPD free) | **$0 Free Tier** |
| Cookbook / Screenshot / Handwritten Recipe Vision Import | `gemini-4-hydrogen` multimodal vision | **$0 Free Tier** |
| Custom `3×3` Chef SVG Blueprint Generator | `gemini-3.5-flash-lite` / `gemini-4-hydrogen` structured `SketchDiagram` JSON | **$0 Free Tier** |
| Calibrated Solo-Chef Menu Audit & Plating Photo Scorer | Decisions API (`gemini-decision-2` → `gemini-decision-1`, 0 output tokens) | **$0 Free Tier** |
| Post-Dinner Multimodal Photo & Reflection Coach | `gemini-4-hydrogen` multimodal coaching | **$0 Free Tier** |

> **Why SVG Blueprints instead of Nano Banana image generation?**
> All Gemini image-generation models (`gemini-nano-banana-*`, `gemini-3.1-flash-image`, `gemini-3-pro-image`) require paid billing and are unavailable on the Google AI Studio Free Tier. Tablecraft's parametric Chef SVG Blueprint engine renders crisp, dishware-matched plating diagrams at **$0 cost** both offline and via free-tier structured JSON — and still lets hosts attach & score their own real plating photos with free-tier `gemini-decision-2`.

---

## Privacy & Security Architecture (Safe for Public Hosting)

- **100% Static Client-Side App:** Zero backend servers, zero databases, zero telemetry, and zero developer-held keys.
- **Strict Content-Security-Policy (CSP):** `connect-src 'self' https://generativelanguage.googleapis.com` ensures browser network requests can **only** talk to the official Google AI Studio endpoint (`generativelanguage.googleapis.com`).
- **User-Controlled Key Scope:** When a user optionally pastes a free AI Studio key, they choose **"This tab session only"** (`sessionStorage`) or **"Remember on this device"** (`localStorage`), with 1-click **"Disconnect & Erase Key"**.

---

## Local Development & Single-File Build

Requires Node.js `20+` (`22` recommended):

```bash
npm install
npm test                # Run Vitest suite (compiler, importers, exporters, AI fallback, UI flows)
npm run dev             # Start local Vite dev server
npm run build           # Production static build -> dist/ (relative base './' for any host)
npm run build:singlefile # Portable zero-server single HTML file -> dist-single/tablecraft-studio.html
```

---

## External Hosting Guide (100% Free Static Hosts)

Because `vite.config.ts` compiles with `base: './'`, the `dist/` folder works unmodified at any root domain **or** subpath:

1. **GitHub Pages (Free):**
   - Push this folder to a GitHub repository and enable **Settings → Pages → GitHub Actions** (or deploy `dist/` + `.nojekyll` to `gh-pages`).
2. **Cloudflare Pages / Netlify / Vercel (Free):**
   - Connect the repository, set Root Directory to `web` (if deploying from a monorepo), Build Command `npm run build`, and Output Directory `dist`. Included [`netlify.toml`](./netlify.toml) and [`vercel.json`](./vercel.json) apply hardened CSP headers out of the box.
3. **Docker / Container Hosts (Cloud Run, Fly.io, Railway, Coolify):**
   ```bash
   docker build -t tablecraft-studio .
   docker run --rm -p 8080:8080 tablecraft-studio
   ```
4. **Zero-Server Portable File:**
   - Run `npm run build:singlefile` and share `dist-single/tablecraft-studio.html` via email, Google Drive, or USB — recipients simply open it in Chrome, Safari, Edge, or Firefox.
