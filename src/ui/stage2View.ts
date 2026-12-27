import type { PlatingLevel, VariationKey } from '../types/plan';
import { type DinnerProjectState, getProjectTablescapeOptions } from '../state/store';
import { PLATING_SKILL_SUGGESTIONS } from '../catalog/curatedMenus';
import {
  VESSEL_THEMES,
  buildDefaultDishMatrix,
  renderChefSketchSvg,
  renderTablescapeSvg,
} from '../blueprints/svgRenderer';
import { hasAiStudioKey } from '../ai/geminiFreeTier';
import {
  dishVisualKey,
  getVisualAsset,
  tablescapeVisualKey,
} from '../state/visualStore';
import { esc } from './helpers';

const LEVELS: readonly PlatingLevel[] = ['Effortless', 'Elevated', 'Stretch'];
const VARIANTS: readonly VariationKey[] = ['A', 'B', 'C'];

export function renderStage2View(opts: {
  project: DinnerProjectState;
  aiBusyLabel: string | null;
}): string {
  const { project, aiBusyLabel } = opts;
  const aiReady = hasAiStudioKey();
  const cardModes = project.runtime.stage2CardViewMode || {};
  const tablescapeOptions = getProjectTablescapeOptions(project);

  // Compute live Solo-Chef Plating Effort Mix counts
  const counts: Record<PlatingLevel, number> = {
    Effortless: 0,
    Elevated: 0,
    Stretch: 0,
  };
  let loadedVisualCount = 0;
  for (const v of VARIANTS) {
    if (getVisualAsset(tablescapeVisualKey(project.id, v))) loadedVisualCount++;
  }
  project.recipes.forEach((r) => {
    const pick = project.platingPicks[r.id]?.level || r.plating_level || 'Elevated';
    counts[pick] = (counts[pick] || 0) + 1;
    const viewingLvl = project.activeMatrixTab[r.id] || pick;
    for (const v of VARIANTS) {
      if (getVisualAsset(dishVisualKey(project.id, r.id, viewingLvl, v))) {
        loadedVisualCount++;
      }
    }
  });
  const highStretch = counts.Stretch >= 3;

  return `
    <section aria-labelledby="stage2-heading" class="stack">
      <header class="hero-header">
        <div class="eyebrow">Step 2 of 3 · Visual Plating &amp; Tablescape Studio</div>
        <h1 id="stage2-heading">Compare visually distinct plating inspirations &amp; lock your target looks.</h1>
        <p class="hero-subtitle">
          Every course offers a 3×3 visual matrix (<em>Effortless · Elevated · Stretch</em> × <em>A · B · C</em>) tailored to your <strong>${esc(VESSEL_THEMES[project.vesselPalette]?.label || 'Warm Cream')}</strong> tableware — toggle any card between its <strong>Visual Photo</strong> and numbered <strong>Placement Map</strong>.
        </p>
      </header>

      <!-- Visual Inspiration Generator / Photo Loader Banner -->
      <div class="card surface-warm row-between" id="visual-studio-bar">
        <div>
          <div class="row">
            <span class="eyebrow">Visual Inspiration Engine</span>
            <span class="pill ${loadedVisualCount > 0 ? 'pill-ok' : 'pill-muted'}">
              ${
                aiBusyLabel
                  ? esc(aiBusyLabel)
                  : loadedVisualCount > 0
                    ? `${loadedVisualCount} distinct visual photos ready`
                    : 'Ready to load visual plating photos'
              }
            </span>
          </div>
          <div class="small muted" style="margin-top:3px;">
            ${
              aiReady
                ? 'Generate custom dishware-matched A / B / C visual plating photos with Google AI Studio (or load real Creative Commons culinary photography).'
                : 'Load real Creative Commons culinary photography for $0 with zero API key — or connect a free Google AI Studio key for custom dishware-matched renders.'
            }
          </div>
        </div>
        <div class="row">
          <button
            type="button"
            id="btn-generate-all-visuals"
            class="btn btn-accent btn-sm"
            data-action="populate-all-visuals"
            ${aiBusyLabel ? 'disabled' : ''}
          >
            ${aiBusyLabel ? esc(aiBusyLabel) : aiReady ? '✨ Generate All Visual Photos (Free AI)' : '✨ Connect Free AI for Custom Photos'}
          </button>
          <button
            type="button"
            id="btn-fetch-web-visuals"
            class="btn btn-sm"
            data-action="populate-web-visuals"
            ${aiBusyLabel ? 'disabled' : ''}
          >
            📷 Load Real Food Photos ($0 · No Key)
          </button>
        </div>
      </div>

      <!-- Always-visible Solo-Chef Plating Effort Mix Bar -->
      <div class="sticky-effort-bar row-between" id="effort-mix-bar">
        <div class="row">
          <span class="eyebrow">Solo-Chef Plating Effort Mix:</span>
          <span class="pill ${highStretch ? 'pill-warn' : 'pill-ok'}" id="effort-mix-pill">
            ${counts.Effortless} Effortless · ${counts.Elevated} Elevated · ${counts.Stretch} Stretch
          </span>
          ${
            highStretch
              ? `<span class="small" style="color:var(--warn);font-weight:600;">Tip: 3+ Stretch plates can feel busy with one pair of hands — consider pairing 1–2 Hero Stretch looks with Effortless counterpoints.</span>`
              : `<span class="small muted">Balanced for one pair of hands at the pass.</span>`
          }
        </div>
        <button type="button" id="btn-top-compile-stage3" class="btn btn-accent btn-sm" data-action="go-stage" data-stage="3">
          Compile 6-Tab Mission Center →
        </button>
      </div>

      <!-- Section 1: Tablescape Direction (A | B | C) -->
      <div class="card stack" id="tablescape-section">
        <div class="row-between">
          <div>
            <div class="eyebrow">1. Table Setting &amp; Candlelight Direction</div>
            <h2 class="editorial" style="margin:2px 0 0;font-size:22px;">Pick tonight’s table atmosphere (${project.guests} place settings)</h2>
          </div>
          <div class="row">
            <span class="pill pill-muted">${esc(project.servingFormat)}</span>
            <button
              type="button"
              class="btn btn-sm"
              data-action="populate-tablescape-visuals"
              ${aiBusyLabel ? 'disabled' : ''}
            >
              ${aiReady ? '✨ Refresh Table Photos' : '📷 Load Table Photos'}
            </button>
          </div>
        </div>

        <div class="variation-grid">
          ${tablescapeOptions.map((opt) => {
            const selected = project.tablescapeKey === opt.key;
            const tKey = tablescapeVisualKey(project.id, opt.key);
            const tAsset = getVisualAsset(tKey);
            const modeKey = `table:${opt.key}`;
            const showPhoto = Boolean(tAsset) && cardModes[modeKey] !== 'map';

            return `
              <div
                role="button"
                tabindex="0"
                id="tablescape-opt-${esc(opt.key)}"
                aria-pressed="${selected ? 'true' : 'false'}"
                class="tablescape-card ${selected ? 'selected' : ''}"
                data-action="pick-tablescape"
                data-key="${esc(opt.key)}"
              >
                <div class="row-between">
                  <span class="pill ${selected ? 'pill-accent' : 'pill-muted'}">Option ${esc(opt.key)} ${selected ? '· Locked' : ''}</span>
                  ${
                    tAsset
                      ? `<button
                          type="button"
                          class="btn btn-sm"
                          style="padding:3px 8px;font-size:11px;"
                          data-action="toggle-stage2-card-view"
                          data-card="${esc(modeKey)}"
                        >
                          ${showPhoto ? '📐 Seating Map' : '📸 Table Photo'}
                        </button>`
                      : `<span class="small muted">${selected ? '✓ Locked Table' : 'Tap to choose'}</span>`
                  }
                </div>
                <div class="sketch-frame">
                  ${
                    showPhoto && tAsset
                      ? `<img src="${tAsset.imageUrl}" alt="${esc(opt.title)}" loading="lazy" style="display:block;width:100%;aspect-ratio:16/11;object-fit:cover;" />`
                      : renderTablescapeSvg(opt.blueprint, project.guests, project.vesselPalette)
                  }
                  ${
                    tAsset
                      ? `<div class="sketch-caption">
                          <span>${showPhoto ? 'Tablescape Inspiration' : `${project.guests}-Guest Overhead Map`}</span>
                          <span>${esc(tAsset.credit || 'Visual Inspiration')}</span>
                        </div>`
                      : ''
                  }
                </div>
                <div>
                  <div class="serif" style="font-size:17px;font-weight:600;">${esc(opt.title)}</div>
                  <div class="small muted" style="margin-top:3px;">${esc(opt.summary)}</div>
                </div>
                <div class="surface-alt small">
                  <div><strong>Lighting:</strong> ${esc(opt.linens_lighting)}</div>
                  ${opt.music_cue ? `<div style="margin-top:2px;"><strong>Sound:</strong> ${esc(opt.music_cue)}</div>` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <!-- Section 2: Per-Course 3x3 Plating Matrix -->
      <div class="stack" id="dishes-matrix-section">
        ${project.recipes
          .map((recipe, idx) => {
            const matrix =
              recipe.matrix || buildDefaultDishMatrix(recipe, project.vesselPalette);
            const currentPick = project.platingPicks[recipe.id] || {
              level: recipe.plating_level || 'Elevated',
              variant: 'A',
            };
            const viewingLevel = project.activeMatrixTab[recipe.id] || currentPick.level;
            const levelData = matrix[viewingLevel] || matrix.Elevated;

            return `
              <div class="card stack" id="studio-dish-${esc(recipe.id)}">
                <div class="row-between">
                  <div>
                    <div class="row">
                      <span class="eyebrow">2.${idx + 1} · ${esc(recipe.course)}</span>
                      <span class="pill pill-accent">Locked: ${esc(currentPick.level)} · Variation ${esc(currentPick.variant)}</span>
                    </div>
                    <h2 class="editorial" style="margin:3px 0 0;font-size:22px;">${esc(recipe.title)}</h2>
                  </div>

                  <div class="row">
                    <!-- Segmented Effort Tier Switcher -->
                    <div class="segmented-control" role="tablist" aria-label="Plating effort tier for ${esc(recipe.title)}">
                      ${LEVELS.map((lvl) => {
                        const isTab = viewingLevel === lvl;
                        const hasPick = currentPick.level === lvl;
                        return `
                          <button
                            type="button"
                            role="tab"
                            aria-selected="${isTab ? 'true' : 'false'}"
                            class="seg-btn ${isTab ? 'active' : ''}"
                            data-action="set-matrix-level"
                            data-dish="${esc(recipe.id)}"
                            data-level="${esc(lvl)}"
                          >
                            ${esc(lvl)}${hasPick ? ' ●' : ''}
                          </button>
                        `;
                      }).join('')}
                    </div>

                    <button
                      type="button"
                      class="btn btn-sm btn-accent"
                      data-action="populate-dish-tier-visuals"
                      data-dish="${esc(recipe.id)}"
                      data-level="${esc(viewingLevel)}"
                      ${aiBusyLabel ? 'disabled' : ''}
                      title="Generate or load 3 distinct A / B / C plating photos for ${esc(viewingLevel)}"
                    >
                      ${aiReady ? `✨ Generate ${esc(viewingLevel)} Photos` : `📷 Load ${esc(viewingLevel)} Photos`}
                    </button>

                    <button
                      type="button"
                      class="btn btn-sm"
                      data-action="ai-refresh-matrix"
                      data-dish="${esc(recipe.id)}"
                      ${aiBusyLabel ? 'disabled' : ''}
                      title="Tailor plating steps & placement pins for this dish with Free Gemini"
                    >
                      Tailor Steps
                    </button>
                  </div>
                </div>

                <div class="small muted">
                  Viewing <strong>${esc(viewingLevel)}</strong> (${esc(levelData.time_per_plate)}) — compare distinct visual compositions A, B, and C below and tap one to lock tonight’s look.
                </div>

                <div class="row" style="flex-wrap:nowrap;gap:8px;">
                  <input
                    type="text"
                    id="input-plating-steer-${esc(recipe.id)}"
                    data-action="edit-plating-steer"
                    data-dish="${esc(recipe.id)}"
                    value="${esc(project.platingStyleHints?.[recipe.id] || '')}"
                    placeholder="Optional style steer (e.g., rustic shared platter, minimalist negative space, bright herb oil swoosh)..."
                  />
                </div>

                <div class="variation-grid">
                  ${VARIANTS.map((vKey) => {
                    const cell = levelData.variations[vKey];
                    const isPicked =
                      currentPick.level === viewingLevel && currentPick.variant === vKey;
                    const customImg = isPicked ? currentPick.custom_image_data : undefined;
                    const storedAsset = getVisualAsset(
                      dishVisualKey(project.id, recipe.id, viewingLevel, vKey),
                    );
                    const visualUrl = customImg || storedAsset?.imageUrl;
                    const cardModeKey = `${recipe.id}:${viewingLevel}:${vKey}`;
                    const showPhoto = Boolean(visualUrl) && cardModes[cardModeKey] !== 'map';

                    return `
                      <div
                        role="button"
                        tabindex="0"
                        id="var-card-${esc(recipe.id)}-${esc(viewingLevel)}-${esc(vKey)}"
                        aria-pressed="${isPicked ? 'true' : 'false'}"
                        class="var-card ${isPicked ? 'selected' : ''}"
                        data-action="pick-plating-cell"
                        data-dish="${esc(recipe.id)}"
                        data-level="${esc(viewingLevel)}"
                        data-variant="${esc(vKey)}"
                      >
                        <div class="row-between">
                          <span class="pill ${isPicked ? 'pill-accent' : 'pill-muted'}">
                            Variation ${esc(vKey)} ${isPicked ? '· Locked' : ''}
                          </span>
                          <div class="row" style="gap:4px;">
                            ${
                              visualUrl
                                ? `<button
                                    type="button"
                                    class="btn btn-sm"
                                    style="padding:3px 8px;font-size:11px;"
                                    data-action="toggle-stage2-card-view"
                                    data-card="${esc(cardModeKey)}"
                                    title="Switch between visual plating photo and numbered placement map"
                                  >
                                    ${showPhoto ? '📐 Placement Map' : '📸 Visual Photo'}
                                  </button>`
                                : ''
                            }
                            <button
                              type="button"
                              class="btn btn-sm"
                              style="padding:3px 8px;font-size:11px;"
                              data-action="zoom-blueprint"
                              data-dish="${esc(recipe.id)}"
                              data-level="${esc(viewingLevel)}"
                              data-variant="${esc(vKey)}"
                            >
                              Zoom ⤢
                            </button>
                          </div>
                        </div>

                        <div class="sketch-frame">
                          ${
                            showPhoto && visualUrl
                              ? `<img src="${visualUrl}" alt="${esc(recipe.title)} — ${esc(cell.title)}" loading="lazy" style="display:block;width:100%;aspect-ratio:16/11;object-fit:cover;" />`
                              : renderChefSketchSvg(
                                  cell.sketch_diagram,
                                  `${recipe.title} — ${cell.title}`,
                                  null,
                                  recipe.id,
                                  project.vesselPalette,
                                )
                          }
                          <div class="sketch-caption">
                            <span>${
                              showPhoto
                                ? esc(
                                    customImg
                                      ? 'Your Reference Photo'
                                      : storedAsset?.sourceKind === 'generated'
                                        ? 'AI Plating Inspiration'
                                        : 'Real Culinary Photo',
                                  )
                                : esc(cell.sketch_diagram.rim_note || 'Chef Placement Map')
                            }</span>
                            <span>${
                              showPhoto
                                ? esc(storedAsset?.credit || 'Tap 📐 Map for pins')
                                : `${cell.sketch_diagram.elements.length} numbered pins`
                            }</span>
                          </div>
                        </div>

                        <div>
                          <div class="serif" style="font-size:17px;font-weight:600;">${esc(cell.title)}</div>
                          <div class="small muted" style="margin-top:2px;">${esc(cell.summary)}</div>
                        </div>

                        <div class="surface-alt small stack-sm">
                          <div><strong>Vessel:</strong> ${esc(cell.vessel)}</div>
                          <div><strong>Tools:</strong> ${esc(cell.tools)}</div>
                          <ul style="margin:2px 0 0;padding-left:16px;">
                            ${cell.steps.map((s) => `<li>${esc(s)}</li>`).join('')}
                          </ul>
                        </div>

                        ${
                          isPicked
                            ? `
                              <div class="row-between" style="padding-top:6px;border-top:1px solid var(--border);">
                                <label class="btn btn-sm" style="cursor:pointer;">
                                  <span>${customImg ? 'Replace Your Photo' : '+ Upload Own Photo'}</span>
                                  <input type="file" accept="image/*" hidden data-action="attach-dish-photo" data-dish="${esc(recipe.id)}" />
                                </label>
                                ${
                                  visualUrl
                                    ? `<button type="button" class="btn btn-sm" data-action="score-dish-photo" data-dish="${esc(recipe.id)}" ${aiBusyLabel ? 'disabled' : ''}>Score Look (Free AI)</button>`
                                    : ''
                                }
                              </div>
                              ${
                                currentPick.decision_audit
                                  ? `<div class="small pill ${currentPick.decision_audit.passed ? 'pill-ok' : 'pill-warn'}" style="white-space:normal;">
                                      ${esc(currentPick.decision_audit.summary)}
                                    </div>`
                                  : ''
                              }
                            `
                            : ''
                        }
                      </div>
                    `;
                  }).join('')}
                </div>
              </div>
            `;
          })
          .join('')}
      </div>

      <!-- Section 3: Gate 2 Optional Plating Skill Focus & Compile CTA -->
      <div class="card stack" id="gate2-skill-section">
        <div>
          <div class="eyebrow">3. Optional Craft Focus (Never Mandatory)</div>
          <h2 class="editorial" style="margin:2px 0 4px;font-size:21px;">Would you like 1–2 gentle plating reminders at the pass tonight?</h2>
          <p class="small muted" style="margin:0;">Pick up to two micro-skills — or skip skill focus completely and just enjoy your guests.</p>
        </div>

        <div class="grid grid-2">
          <button
            type="button"
            id="btn-skip-skill-focus"
            class="placement-item ${project.skipPlatingSkillFocus || project.selectedPlatingSkills.length === 0 ? 'active' : ''}"
            data-action="skip-plating-skills"
          >
            <span class="placement-num">✓</span>
            <div>
              <strong>Skip skill focus tonight — just enjoy hosting</strong>
              <div class="small muted">Keep the pass clean and low-pressure.</div>
            </div>
          </button>

          ${PLATING_SKILL_SUGGESTIONS.map((sk) => {
            const active =
              !project.skipPlatingSkillFocus &&
              project.selectedPlatingSkills.includes(sk.title);
            return `
              <button
                type="button"
                class="placement-item ${active ? 'active' : ''}"
                data-action="toggle-plating-skill"
                data-skill="${esc(sk.title)}"
              >
                <span class="placement-num">${active ? '★' : '+'}</span>
                <div>
                  <strong>${esc(sk.title)}</strong>
                  <div class="small muted">${esc(sk.description)}</div>
                </div>
              </button>
            `;
          }).join('')}
        </div>

        <div class="surface-warm row-between">
          <button type="button" class="btn" data-action="go-stage" data-stage="1">
            ← Back to Menu &amp; Kitchen
          </button>
          <button type="button" id="btn-compile-mission-center" class="btn btn-accent btn-lg" data-action="go-stage" data-stage="3">
            Lock Target Looks &amp; Open 6-Tab Mission Center →
          </button>
        </div>
      </div>
    </section>
  `;
}
