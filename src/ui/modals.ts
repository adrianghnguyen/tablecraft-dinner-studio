import type { CourseSlot, ImportedLibraryRecipe, KitchenProfile } from '../types/plan';
import type { DinnerProjectState, SavedProjectMeta } from '../state/store';
import {
  FREE_TIER_MODELS,
  getFreeUsageStats,
  getKeyScope,
  getPreferredFreeModel,
  getStoredAiStudioKey,
  hasAiStudioKey,
} from '../ai/geminiFreeTier';
import { COURSE_SLOTS } from '../catalog/curatedMenus';
import { VESSEL_THEMES } from '../blueprints/svgRenderer';
import { esc } from './helpers';

export type ActiveModalType =
  | null
  | 'ai_setup'
  | 'recipe_import'
  | 'kitchen_projects'
  | 'export_share'
  | 'blueprint_zoom';

export function renderActiveModal(opts: {
  modal: ActiveModalType;
  project: DinnerProjectState;
  kitchen: KitchenProfile;
  savedProjects: SavedProjectMeta[];
  importedLibrary: ImportedLibraryRecipe[];
  importCourse: CourseSlot;
  importTab: 'cmt' | 'text' | 'url' | 'photo';
  librarySearch: string;
  zoomSvgHtml: string;
  zoomTitle: string;
  aiStatusMessage: string;
  aiBusyLabel: string | null;
}): string {
  if (!opts.modal) return '';

  let inner = '';
  if (opts.modal === 'ai_setup') {
    inner = renderAiSetupModal(opts.aiStatusMessage, opts.aiBusyLabel);
  } else if (opts.modal === 'recipe_import') {
    inner = renderRecipeImportModal(
      opts.importCourse,
      opts.importTab,
      opts.importedLibrary,
      opts.librarySearch,
      opts.aiBusyLabel,
    );
  } else if (opts.modal === 'kitchen_projects') {
    inner = renderKitchenAndProjectsModal(opts.project, opts.kitchen, opts.savedProjects);
  } else if (opts.modal === 'export_share') {
    inner = renderExportShareModal(opts.project);
  } else if (opts.modal === 'blueprint_zoom') {
    inner = `
      <div class="stack">
        <div class="row-between">
          <h2 class="editorial" style="margin:0;font-size:21px;">${esc(opts.zoomTitle)}</h2>
          <button type="button" class="btn btn-sm" data-action="close-modal">Close ×</button>
        </div>
        <div class="sketch-frame">${opts.zoomSvgHtml}</div>
      </div>
    `;
  }

  return `
    <div class="modal-backdrop" id="modal-backdrop" data-action="backdrop-close">
      <div class="modal-card" role="dialog" aria-modal="true"${opts.modal === 'blueprint_zoom' ? ' style="max-width:900px;"' : ''}>
        ${inner}
      </div>
    </div>
  `;
}

function renderAiSetupModal(statusMsg: string, busyLabel: string | null): string {
  const connected = hasAiStudioKey();
  const maskedHint = connected
    ? `Key stored locally (${getStoredAiStudioKey().slice(0, 6)}••••)`
    : 'No API key saved — running in 100% free Zero-Key Studio Mode';
  const scope = getKeyScope();
  const prefModel = getPreferredFreeModel();
  const stats = getFreeUsageStats();

  return `
    <div class="stack">
      <div class="row-between">
        <div>
          <div class="eyebrow">100% Free Tier · No Credit Card Required</div>
          <h2 class="editorial" style="margin:2px 0 0;font-size:23px;">Optional Google AI Studio Free-Tier Connection</h2>
        </div>
        <button type="button" class="btn btn-sm" data-action="close-modal">Close ×</button>
      </div>

      <div class="surface-warm small stack-sm">
        <div><strong>Good to know:</strong> Tablecraft already works 100% offline with zero API keys! Connecting a free Google AI Studio key unlocks custom menu brainstorming, recipe URL extraction, cookbook photo scanning, custom 3×3 plating blueprints, and post-dinner photo coaching.</div>
        <ol style="margin:2px 0 0;padding-left:18px;display:flex;flex-direction:column;gap:4px;">
          <li>Open <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer" style="color:var(--accent);font-weight:700;">Google AI Studio API Keys ↗</a> and sign in with any Google account.</li>
          <li>Click <strong>Create API key</strong> on a free project (do <em>not</em> attach billing if you want a strict $0 cap).</li>
          <li>Paste your key below — it stays <strong>only in your own browser</strong> and connects directly to Google’s API.</li>
        </ol>
      </div>

      <div class="stack-sm">
        <label class="field-label" for="input-ai-studio-key">Google AI Studio Free API Key (${esc(maskedHint)})</label>
        <input
          type="password"
          id="input-ai-studio-key"
          autocomplete="off"
          placeholder="Paste your free Google AI Studio key..."
          value="${esc(getStoredAiStudioKey())}"
        />

        <div class="row-between small">
          <div class="row">
            <label class="row" style="cursor:pointer;">
              <input type="radio" name="key-scope" value="device" style="width:auto;" ${scope === 'device' ? 'checked' : ''} />
              <span>Remember on this device</span>
            </label>
            <label class="row" style="cursor:pointer;">
              <input type="radio" name="key-scope" value="session" style="width:auto;" ${scope === 'session' ? 'checked' : ''} />
              <span>This browser tab only</span>
            </label>
          </div>
          ${
            connected
              ? `<button type="button" id="btn-forget-ai-key" class="btn btn-sm btn-danger-ghost" data-action="forget-ai-key">Forget Key</button>`
              : ''
          }
        </div>
      </div>

      <div>
        <label class="field-label" for="select-free-model">Preferred Free-Tier Model (auto-falls back if rate-limited)</label>
        <select id="select-free-model" data-action="change-preferred-model">
          ${FREE_TIER_MODELS.map(
            (m) =>
              `<option value="${esc(m.id)}" ${prefModel === m.id ? 'selected' : ''}>${esc(m.label)} — ${esc(m.badge)}</option>`,
          ).join('')}
        </select>
        <div class="small muted" style="margin-top:4px;">
          Plus zero-output-token calibrated safety &amp; photo checks on <code>gemini-decision-2</code> (Free Tier: 200 RPM / 10,000 RPD).
          Today’s usage: <strong>${stats.requestsToday} live requests</strong> · <strong>${stats.cachedHitsToday} instant cache hits</strong>.
        </div>
      </div>

      ${statusMsg ? `<div class="surface-alt small" style="font-weight:600;">${esc(statusMsg)}</div>` : ''}

      <div class="row-between">
        <button type="button" class="btn" data-action="close-modal">Continue Without Key</button>
        <button type="button" id="btn-save-test-ai-key" class="btn btn-accent" data-action="save-and-verify-ai-key" ${busyLabel ? 'disabled' : ''}>
          ${busyLabel ? esc(busyLabel) : 'Save & Verify Free Connection'}
        </button>
      </div>
    </div>
  `;
}

function renderRecipeImportModal(
  course: CourseSlot,
  tab: 'cmt' | 'text' | 'url' | 'photo',
  library: ImportedLibraryRecipe[],
  search: string,
  busyLabel: string | null,
): string {
  const aiReady = hasAiStudioKey();
  const q = search.trim().toLowerCase();
  const matches = library
    .filter(
      (r) =>
        !q ||
        r.title.toLowerCase().includes(q) ||
        r.tags.some((t) => t.toLowerCase().includes(q)) ||
        r.ingredients.some((i) => i.item.toLowerCase().includes(q)),
    )
    .slice(0, 30);

  return `
    <div class="stack">
      <div class="row-between">
        <div>
          <div class="eyebrow">Add or Swap Recipe</div>
          <h2 class="editorial" style="margin:2px 0 0;font-size:22px;">Import a dish into your menu</h2>
        </div>
        <button type="button" class="btn btn-sm" data-action="close-modal">Close ×</button>
      </div>

      <div class="row">
        <label class="small muted" for="select-import-course">Target Course:</label>
        <select id="select-import-course" data-action="set-import-course" style="width:auto;">
          ${COURSE_SLOTS.map(
            (c) => `<option value="${esc(c)}" ${c === course ? 'selected' : ''}>${esc(c)}</option>`,
          ).join('')}
        </select>
      </div>

      <div class="segmented-control" role="tablist">
        <button type="button" class="seg-btn ${tab === 'text' ? 'active' : ''}" data-action="set-import-tab" data-tab="text">Paste Text (Offline)</button>
        <button type="button" class="seg-btn ${tab === 'cmt' ? 'active' : ''}" data-action="set-import-tab" data-tab="cmt">CopyMeThat .zip (${library.length})</button>
        <button type="button" class="seg-btn ${tab === 'url' ? 'active' : ''}" data-action="set-import-tab" data-tab="url">Web URL (Free AI)</button>
        <button type="button" class="seg-btn ${tab === 'photo' ? 'active' : ''}" data-action="set-import-tab" data-tab="photo">Cookbook Photo (Free AI)</button>
      </div>

      ${
        tab === 'text'
          ? `
        <div class="stack-sm">
          <div class="small muted">Works 100% offline with zero API key. Paste a title, ingredients, and steps from any blog, message, or notes app.</div>
          <input type="text" id="import-text-title" placeholder="Dish title (optional if first line is the title)" />
          <input type="url" id="import-text-url" placeholder="Original recipe link https://... (optional provenance)" />
          <textarea id="import-text-body" rows="8" placeholder="Crispy Garlic Green Beans&#10;Servings: 4&#10;&#10;Ingredients:&#10;1 lb green beans, trimmed&#10;3 cloves garlic, sliced&#10;2 tbsp olive oil&#10;&#10;Steps:&#10;1. Blanch green beans 2 minutes and drain dry.&#10;2. Blister in hot oil with garlic and flaky salt."></textarea>
          <div class="row-between">
            <span class="small muted">Auto-generates scaling, shopping aisles, timeline tasks &amp; 3×3 blueprints.</span>
            <button type="button" id="btn-submit-pasted-recipe" class="btn btn-accent" data-action="submit-pasted-recipe">Add to ${esc(course)}</button>
          </div>
        </div>
      `
          : ''
      }

      ${
        tab === 'cmt'
          ? `
        <div class="stack-sm">
          <label class="dropzone" style="display:block;">
            <div style="font-weight:700;">Drop your CopyMeThat export <code>.zip</code> or <code>recipes.html</code> here</div>
            <div class="small muted" style="margin-top:4px;">In CopyMeThat: Settings → Download Your Recipes (HTML) → upload the .zip right here in your browser.</div>
            <input type="file" accept=".zip,.html,.htm" hidden data-action="upload-cmt-file" />
          </label>

          ${
            library.length > 0
              ? `
            <input type="text" id="input-cmt-search" placeholder="Search ${library.length} imported CopyMeThat recipes by title, tag, or ingredient..." value="${esc(search)}" data-action="search-cmt-library" />
            <div class="stack-sm" style="max-height:280px;overflow-y:auto;">
              ${matches
                .map(
                  (r) => `
                  <div class="surface-alt row-between">
                    <div style="min-width:0;">
                      <div style="font-weight:700;">${r.is_starred ? '★ ' : ''}${esc(r.title)}</div>
                      <div class="small muted">${r.ingredients.length} ingredients · ${esc(r.tags.slice(0, 4).join(', ') || r.source_label)}</div>
                    </div>
                    <button type="button" class="btn btn-sm btn-accent" data-action="pick-cmt-recipe" data-id="${esc(r.id)}">
                      Use for ${esc(course)}
                    </button>
                  </div>
                `,
                )
                .join('')}
            </div>
          `
              : ''
          }
        </div>
      `
          : ''
      }

      ${
        tab === 'url'
          ? `
        <div class="stack-sm">
          <div class="small muted">Uses Google AI Studio Free-Tier <code>url_context</code> ($0) to read any public recipe URL and structure solo-chef ingredients &amp; steps.</div>
          <input type="url" id="import-ai-url" placeholder="https://www.seriouseats.com/..." />
          <input type="text" id="import-ai-url-notes" placeholder="Optional tweak (e.g., make gluten-free, scale base to 4)..." />
          <div class="row-between">
            ${!aiReady ? `<button type="button" class="btn btn-sm" data-action="open-ai-modal">Connect Free Key First ($0)</button>` : '<span></span>'}
            <button type="button" id="btn-extract-url-recipe" class="btn btn-accent" data-action="submit-url-recipe" ${busyLabel || !aiReady ? 'disabled' : ''}>
              ${busyLabel ? esc(busyLabel) : 'Extract Recipe from URL'}
            </button>
          </div>
        </div>
      `
          : ''
      }

      ${
        tab === 'photo'
          ? `
        <div class="stack-sm">
          <div class="small muted">Snap or upload a photo of a cookbook page, magazine clipping, or handwritten card — <code>gemini-4-hydrogen</code> vision extracts it free of charge.</div>
          <input type="file" id="import-ai-photo-file" accept="image/*" />
          <input type="text" id="import-ai-photo-notes" placeholder="Optional note (e.g., halve the sugar)..." />
          <div class="row-between">
            ${!aiReady ? `<button type="button" class="btn btn-sm" data-action="open-ai-modal">Connect Free Key First ($0)</button>` : '<span></span>'}
            <button type="button" id="btn-extract-photo-recipe" class="btn btn-accent" data-action="submit-photo-recipe" ${busyLabel || !aiReady ? 'disabled' : ''}>
              ${busyLabel ? esc(busyLabel) : 'Scan Recipe Photo'}
            </button>
          </div>
        </div>
      `
          : ''
      }
    </div>
  `;
}

function renderKitchenAndProjectsModal(
  project: DinnerProjectState,
  kitchen: KitchenProfile,
  savedProjects: SavedProjectMeta[],
): string {
  return `
    <div class="stack">
      <div class="row-between">
        <div>
          <div class="eyebrow">Local Browser Memory</div>
          <h2 class="editorial" style="margin:2px 0 0;font-size:22px;">My Dinners &amp; Kitchen Profile</h2>
        </div>
        <button type="button" class="btn btn-sm" data-action="close-modal">Close ×</button>
      </div>

      <div class="surface-alt stack-sm">
        <div class="row-between">
          <strong>Saved Dinner Plans (${savedProjects.length})</strong>
          <div class="row">
            <button type="button" class="btn btn-sm btn-accent" data-action="new-dinner-project">+ New Dinner</button>
            <label class="btn btn-sm" style="cursor:pointer;">
              <span>Import .json</span>
              <input type="file" accept=".json,application/json" hidden data-action="import-project-json" />
            </label>
          </div>
        </div>
        ${savedProjects
          .map(
            (p) => `
            <div class="row-between" style="padding:6px 0;border-top:1px solid var(--border);">
              <div>
                <strong>${esc(p.title)}</strong> ${p.id === project.id ? '<span class="pill pill-ok">Active</span>' : ''}
                <div class="small muted">${esc(p.dateLabel)} · ${p.guests} guests</div>
              </div>
              ${
                p.id !== project.id
                  ? `<button type="button" class="btn btn-sm" data-action="load-saved-project" data-id="${esc(p.id)}">Open</button>`
                  : ''
              }
            </div>
          `,
          )
          .join('')}
      </div>

      <div class="stack-sm">
        <div class="eyebrow">Persistent Kitchen Profile</div>
        <div class="small"><strong>Default Tableware:</strong> ${esc(VESSEL_THEMES[kitchen.vessel_colors[0] || 'warm_cream']?.label)}</div>
        <div>
          <label class="field-label" for="input-kitchen-oven-notes">Oven &amp; Kitchen Notes</label>
          <input type="text" id="input-kitchen-oven-notes" value="${esc(kitchen.oven_notes)}" data-action="save-kitchen-notes" />
        </div>
        <div>
          <label class="field-label" for="input-kitchen-guest-notes">Recurring Friend Dietary Memory</label>
          <input type="text" id="input-kitchen-guest-notes" placeholder="e.g., Alex is gluten-free; Sam loves bright citrus desserts" value="${esc(kitchen.recurring_guest_notes)}" data-action="save-kitchen-guest-notes" />
        </div>
        ${
          kitchen.plating_skill_bank.length > 0
            ? `<div>
                <div class="field-label">Plating Skill Bank (${kitchen.plating_skill_bank.length})</div>
                <div class="row">${kitchen.plating_skill_bank.map((s) => `<span class="pill pill-accent">${esc(s)}</span>`).join('')}</div>
              </div>`
            : ''
        }
      </div>
    </div>
  `;
}

function renderExportShareModal(project: DinnerProjectState): string {
  return `
    <div class="stack">
      <div class="row-between">
        <div>
          <div class="eyebrow">100% Portable &amp; Offline</div>
          <h2 class="editorial" style="margin:2px 0 0;font-size:22px;">Export, Share, or Print "${esc(project.title)}"</h2>
        </div>
        <button type="button" class="btn btn-sm" data-action="close-modal">Close ×</button>
      </div>

      <div class="stack-sm">
        <button type="button" class="placement-item" data-action="export-standalone-html">
          <span class="placement-num">1</span>
          <div>
            <strong>Download Standalone Offline Kitchen HTML (.html)</strong>
            <div class="small muted">Single self-contained interactive file with blueprints, photos, shopping list, and live timers — send to your phone or open anywhere with zero internet.</div>
          </div>
        </button>

        <button type="button" class="placement-item" data-action="export-project-json">
          <span class="placement-num">2</span>
          <div>
            <strong>Download Dinner Project Backup (.json)</strong>
            <div class="small muted">Full editable project file you or a co-host can re-import into Tablecraft anytime.</div>
          </div>
        </button>

        <button type="button" class="placement-item" data-action="export-obsidian-md">
          <span class="placement-num">3</span>
          <div>
            <strong>Download Obsidian Vault Note (.md)</strong>
            <div class="small muted">Flat vault-compliant Markdown summary with menu, buffers, target looks, and debrief template.</div>
          </div>
        </button>

        <button type="button" class="placement-item" data-action="print-runsheet">
          <span class="placement-num">4</span>
          <div>
            <strong>Print Clean Countertop Run-Sheet</strong>
            <div class="small muted">Uses print-optimized high-contrast layout for taping inside a cabinet door.</div>
          </div>
        </button>
      </div>
    </div>
  `;
}
