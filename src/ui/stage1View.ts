import type { CompiledPlan, CompilationReport, ImportedLibraryRecipe } from '../types/plan';
import type { DinnerProjectState } from '../state/store';
import {
  COURSE_SLOTS,
  CURATED_MENU_PRESETS,
  getCatalogDishesByCourse,
} from '../catalog/curatedMenus';
import { VESSEL_THEMES } from '../blueprints/svgRenderer';
import { formatCulinaryQuantity } from '../compiler/compileDinnerPlan';
import { hasAiStudioKey } from '../ai/geminiFreeTier';
import { esc, formatMoney, safeUrl } from './helpers';

const DIETARY_CHIPS = [
  'Vegetarian',
  'Pescatarian',
  'Gluten-Free',
  'Dairy-Free',
  'Nut-Free',
  'Shellfish-Free',
  'Pork-Free',
  'Alcohol-Free',
] as const;

const SERVING_FORMATS = [
  'Hybrid Bistro',
  'Plated Multi-Course',
  'Family-Style Platters',
] as const;

export function renderStage1View(opts: {
  project: DinnerProjectState;
  previewPlan: CompiledPlan;
  previewReport: CompilationReport;
  importedLibrary: ImportedLibraryRecipe[];
  expandedRecipeIds: Set<string>;
  aiBusyLabel: string | null;
}): string {
  const { project, previewPlan, previewReport, importedLibrary, expandedRecipeIds, aiBusyLabel } =
    opts;
  const aiReady = hasAiStudioKey();
  const step = project.stage1Step || '1A';

  const allSpecialtyGear = Array.from(
    new Map(
      project.recipes
        .flatMap((r) =>
          (r.specialty_gear || []).map((g) => ({
            ...g,
            dish: r.short_title || r.title,
          })),
        )
        .map((g) => [g.item.toLowerCase(), g]),
    ).values(),
  );

  return `
    <section aria-labelledby="stage1-heading" class="stack">
      <header class="hero-header">
        <div class="eyebrow">Step 1 of 3 · Menu &amp; Kitchen Brief</div>
        <h1 id="stage1-heading">Shape a dinner you can host calmly with one pair of hands.</h1>
        <p class="hero-subtitle">
          Start with food and cravings first — pick a chef-tested bistro menu, import your own recipes, or brainstorm custom courses with Google AI Studio’s free tier.
        </p>
      </header>

      <!-- 3 Guided Stage-1 Sub-Steps (1A -> 1B -> 1C) -->
      <nav class="substep-bar" aria-label="Menu planning steps">
        <button type="button" id="btn-step-1a" class="substep-pill ${step === '1A' ? 'active' : ''}" data-action="set-s1-step" data-step="1A">
          <span class="pill ${step === '1A' ? 'pill-accent' : 'pill-muted'}">1A</span>
          <div>
            <div style="font-weight:700;font-size:13px;">Guests, Dietary &amp; Menu Spark</div>
            <div class="small muted">${project.guests} guests · ${project.dietaryRestrictions.length ? project.dietaryRestrictions.join(', ') : 'Open menu'}</div>
          </div>
        </button>
        <button type="button" id="btn-step-1b" class="substep-pill ${step === '1B' ? 'active' : ''}" data-action="set-s1-step" data-step="1B">
          <span class="pill ${step === '1B' ? 'pill-accent' : 'pill-muted'}">1B</span>
          <div>
            <div style="font-weight:700;font-size:13px;">Course Studio &amp; Recipe Import</div>
            <div class="small muted">${project.recipes.length} courses · ${previewPlan.make_ahead_pct}% make-ahead</div>
          </div>
        </button>
        <button type="button" id="btn-step-1c" class="substep-pill ${step === '1C' ? 'active' : ''}" data-action="set-s1-step" data-step="1C">
          <span class="pill ${step === '1C' ? 'pill-accent' : 'pill-muted'}">1C</span>
          <div>
            <div style="font-weight:700;font-size:13px;">Dishware, Gear Check &amp; Timing</div>
            <div class="small muted">${VESSEL_THEMES[project.vesselPalette]?.shortLabel || 'Warm Cream'} · Serve ${esc(project.serveTime)}</div>
          </div>
        </button>
      </nav>

      ${step === '1A' ? renderSubstep1A(project, aiReady, aiBusyLabel) : ''}
      ${step === '1B' ? renderSubstep1B(project, previewPlan, previewReport, importedLibrary, expandedRecipeIds, aiReady, aiBusyLabel) : ''}
      ${step === '1C' ? renderSubstep1C(project, previewPlan, previewReport, allSpecialtyGear) : ''}
    </section>
  `;
}

function renderSubstep1A(
  project: DinnerProjectState,
  aiReady: boolean,
  aiBusyLabel: string | null,
): string {
  const bd = project.intakeBreakdown || null;
  const anchor = project.anchorRecipe || null;
  const bdModePill =
    bd?.mode === 'anchor_recipe'
      ? 'pill-accent'
      : bd?.mode === 'help_me_design'
        ? 'pill-warn'
        : bd?.mode === 'ingredient_spark'
          ? 'pill-ok'
          : 'pill-muted';

  return `
    <div class="stack">
      <!-- Universal Free-Flow Dinner Brief & Theme Studio (Top of Stage 1A) -->
      <div class="card surface-warm stack" id="free-flow-brief-card">
        <div class="row-between">
          <div>
            <div class="row">
              <span class="eyebrow">Free-Flow Dinner Brief &amp; Theme Studio</span>
              <span class="pill ${aiReady ? 'pill-ok' : 'pill-muted'}">${aiReady ? 'Free Gemini Connected ($0)' : 'Works Offline · Free Gemini Optional'}</span>
            </div>
            <h2 class="editorial" style="margin:3px 0 0;font-size:21px;">Tell us anything — a single ingredient, a full theme, a recipe you love, or &ldquo;help me design&rdquo;</h2>
          </div>
          ${
            !aiReady
              ? `<button type="button" id="btn-open-ai-modal-1a" class="btn btn-sm" data-action="open-ai-modal">Connect Free Gemini ($0)</button>`
              : ''
          }
        </div>

        <div class="row" role="group" aria-label="Quick-start intake examples">
          <span class="small muted">Try:</span>
          <button type="button" class="chip-hairline" data-action="fill-example-prompt" data-prompt="Wild mushrooms and thyme">Single Ingredient</button>
          <button type="button" class="chip-hairline" data-action="fill-example-prompt" data-prompt="Candlelit Amalfi lemon &amp; seafood for 6 at 7pm, no shellfish">Full Theme + Logistics</button>
          <button type="button" class="chip-hairline" data-action="open-anchor-import-modal">Anchor My Own Recipe</button>
          <button type="button" class="chip-hairline" data-action="fill-example-prompt" data-prompt="6 friends Saturday, not sure what to cook — keep it chill">Help Me Design</button>
        </div>

        ${
          anchor
            ? `<div class="surface-alt row-between" id="pinned-anchor-banner" style="border:1px solid var(--accent);background:var(--surface);">
                <div class="row" style="gap:8px;min-width:0;flex:1;">
                  <span class="pill pill-accent">★ Pinned Anchor</span>
                  <div style="min-width:0;">
                    <strong class="serif" style="font-size:16px;">${esc(anchor.title)}</strong>
                    <div class="small muted">${esc(anchor.course)} · ${anchor.ingredients.length} ingredients — preserved verbatim across every proposed theme</div>
                  </div>
                </div>
                <button type="button" id="btn-clear-anchor" class="btn btn-sm" data-action="clear-anchor-recipe">Clear Anchor</button>
              </div>`
            : ''
        }

        <div class="stack-sm">
          <textarea
            id="input-ai-menu-craving"
            data-action="sync-craving-input"
            rows="3"
            placeholder="Paste anything here: &lsquo;just wild mushrooms and thyme&rsquo;, &lsquo;cozy French bistro for 6 at 7pm, under $95, no shellfish&rsquo;, a full pasted recipe or URL, or &lsquo;not sure what to cook — help me design&rsquo;..."
          >${esc(project.cravingPrompt || '')}</textarea>
          <div class="row-between">
            <label class="row small muted" style="cursor:pointer;">
              <input type="checkbox" id="chk-ai-web-search" style="width:auto;" />
              <span>Ground with live Google Search (Free Tier · 500/day on Gemini 3.5 Flash-Lite)</span>
            </label>
            <div class="row">
              <button type="button" id="btn-propose-menus" class="btn btn-accent" data-action="propose-menus" ${aiBusyLabel ? 'disabled' : ''}>
                ${aiBusyLabel ? esc(aiBusyLabel) : aiReady ? '✨ Break Down &amp; Propose 3 Themes' : 'Break Down &amp; Propose 3 Themes'}
              </button>
            </div>
          </div>
        </div>

        ${
          bd
            ? `<div class="surface-alt stack-sm" id="intake-breakdown-card" style="border-left:3px solid var(--accent);">
                <div class="row-between">
                  <div class="row" style="gap:6px;">
                    <span class="eyebrow">Intake Breakdown</span>
                    <span class="pill ${bdModePill}">${esc(bd.mode_label)}</span>
                  </div>
                  ${bd.detected_url ? `<span class="small muted">URL detected</span>` : ''}
                </div>
                <div class="small">${esc(bd.summary)}</div>
                <div class="row" style="gap:6px;flex-wrap:wrap;">
                  ${bd.extracted_guests ? `<span class="pill pill-ok">Guests: ${bd.extracted_guests}</span>` : ''}
                  ${bd.extracted_serve_time ? `<span class="pill pill-ok">Serve: ${esc(bd.extracted_serve_time)}</span>` : ''}
                  ${bd.extracted_budget_max ? `<span class="pill pill-ok">Budget ≤ $${bd.extracted_budget_max}</span>` : ''}
                  ${bd.extracted_dietary.map((d) => `<span class="pill pill-accent">${esc(d)}</span>`).join('')}
                  ${bd.extracted_exclusions.map((ex) => `<span class="pill pill-danger">${esc(ex)}</span>`).join('')}
                  ${bd.anchor_ingredients.map((ing) => `<span class="chip-hairline">Anchor: ${esc(ing)}</span>`).join('')}
                  ${bd.vibe_tags.map((v) => `<span class="chip-hairline">${esc(v)}</span>`).join('')}
                </div>
                ${
                  bd.refinement_chips.length > 0
                    ? `<div class="row" style="gap:6px;flex-wrap:wrap;padding-top:4px;border-top:1px solid var(--border);">
                        <span class="small muted">1-tap steer:</span>
                        ${bd.refinement_chips
                          .map(
                            (chip) =>
                              `<button type="button" class="chip-hairline" data-action="apply-refinement-chip" data-append="${esc(chip.append_text)}">+ ${esc(chip.label)}</button>`,
                          )
                          .join('')}
                      </div>`
                    : ''
                }
              </div>`
            : ''
        }

        ${
          project.menuProposals && project.menuProposals.length > 0
            ? `
              <div class="stack-sm" id="proposed-menus-deck" style="padding-top:10px;border-top:1px solid var(--border);">
                <div class="row-between">
                  <div class="eyebrow">Proposed Theme Suggestions (${project.menuProposals.length} directions — select one or mix &amp; match any course)</div>
                  ${!aiReady ? `<button type="button" class="btn btn-sm" data-action="open-ai-modal">✨ Upgrade with Free Gemini Key</button>` : ''}
                </div>
                <div class="variation-grid">
                  ${project.menuProposals
                    .map((prop, pIdx) => {
                      const isChosen = project.selectedProposalId === prop.id;
                      const tableMoods = (prop.tablescape_options || [])
                        .map((t) => t.title)
                        .filter(Boolean)
                        .join(' · ');
                      return `
                        <div class="var-card ${isChosen ? 'selected' : ''}" id="proposal-card-${pIdx}">
                          <div class="row-between">
                            <span class="pill ${isChosen ? 'pill-accent' : 'pill-muted'}">${esc(prop.direction_badge)}</span>
                            ${isChosen ? '<span class="pill pill-ok">✓ Selected</span>' : ''}
                          </div>
                          <div>
                            <div class="serif" style="font-size:18px;font-weight:600;">${esc(prop.title)}</div>
                            <div class="small muted" style="margin-top:2px;">${esc(prop.why_it_works)}</div>
                          </div>
                          <div class="small pill pill-ok" style="align-self:flex-start;white-space:normal;max-width:100%;line-height:1.35;">${esc(prop.make_ahead_summary)}</div>
                          <div class="surface-alt small stack-sm" style="gap:6px;">
                            ${prop.recipes
                              .map((r, rIdx) => {
                                const isAnchorDish =
                                  Boolean(prop.keeps_anchor_recipe) &&
                                  Boolean(prop.anchor_course) &&
                                  r.course.toLowerCase() === String(prop.anchor_course).toLowerCase();
                                return `
                                <div class="row-between" style="gap:6px;align-items:flex-start;">
                                  <div style="min-width:0;flex:1;">
                                    <div class="row" style="gap:4px;">
                                      <span class="eyebrow" style="font-size:10px;">${esc(r.course)}</span>
                                      ${isAnchorDish ? '<span class="pill pill-accent" style="padding:1px 6px;font-size:10px;">★ Your Anchor Dish</span>' : ''}
                                    </div>
                                    <strong>${esc(r.title)}</strong>
                                  </div>
                                  <button
                                    type="button"
                                    class="btn btn-sm"
                                    style="padding:3px 7px;font-size:11px;flex-shrink:0;"
                                    data-action="swap-proposal-dish"
                                    data-prop-idx="${pIdx}"
                                    data-rec-idx="${rIdx}"
                                    title="Swap only this ${esc(r.course)} into your active menu"
                                  >
                                    Swap in
                                  </button>
                                </div>
                              `;
                              })
                              .join('')}
                          </div>
                          ${
                            tableMoods
                              ? `<div class="small muted" style="line-height:1.35;"><strong>Table moods:</strong> ${esc(tableMoods)}</div>`
                              : ''
                          }
                          <button
                            type="button"
                            id="btn-apply-proposal-${pIdx}"
                            class="btn ${isChosen ? '' : 'btn-accent'}"
                            style="margin-top:auto;width:100%;justify-content:center;"
                            data-action="apply-menu-proposal"
                            data-prop-idx="${pIdx}"
                          >
                            ${isChosen ? 'Tailor Courses in 1B →' : 'Select &amp; Tailor This Theme →'}
                          </button>
                        </div>
                      `;
                    })
                    .join('')}
                </div>

                <div class="row" style="flex-wrap:nowrap;gap:8px;padding-top:8px;border-top:1px solid var(--border);">
                  <input
                    type="text"
                    id="input-proposal-feedback"
                    data-action="sync-proposal-feedback"
                    value="${esc(project.proposalFeedback || '')}"
                    placeholder="Steer these 3 themes (e.g., lighter starter, swap dessert for citrus tart, keep oven off)..."
                  />
                  <button type="button" id="btn-refine-proposals" class="btn btn-sm btn-accent" data-action="refine-proposals" ${aiBusyLabel ? 'disabled' : ''}>
                    ✨ Refine Proposals
                  </button>
                </div>
              </div>
            `
            : ''
        }
      </div>

      <!-- Guests & Non-Negotiables (auto-filled from free text above, editable anytime) -->
      <div class="card stack">
        <div class="row-between">
          <div>
            <div class="eyebrow">Guests &amp; Non-Negotiables</div>
            <h2 class="editorial" style="margin:2px 0 0;font-size:21px;">Who is coming to the table?</h2>
          </div>
          <div class="row">
            <span class="small muted">Guests (incl. you):</span>
            <div class="stepper-box">
              <button type="button" id="btn-guests-dec" class="step-circle-btn" data-action="adjust-guests" data-delta="-1" aria-label="Decrease guests">−</button>
              <strong class="mono" style="min-width:26px;text-align:center;font-size:15px;">${project.guests}</strong>
              <button type="button" id="btn-guests-inc" class="step-circle-btn" data-action="adjust-guests" data-delta="1" aria-label="Increase guests">+</button>
            </div>
          </div>
        </div>

        <div>
          <label class="field-label">Dietary needs (tap any that apply — leave clear for an open menu)</label>
          <div class="row" role="group" aria-label="Dietary restrictions">
            <button type="button" id="chip-diet-open" class="chip-hairline ${project.dietaryRestrictions.length === 0 ? 'active' : ''}" data-action="clear-dietary">
              Open Menu (No Restrictions)
            </button>
            ${DIETARY_CHIPS.map((d) => {
              const active = project.dietaryRestrictions.includes(d);
              return `<button type="button" id="chip-diet-${d.toLowerCase()}" class="chip-hairline ${active ? 'active' : ''}" data-action="toggle-dietary" data-diet="${esc(d)}">${esc(d)}</button>`;
            }).join('')}
          </div>
        </div>

        <div>
          <label class="field-label" for="input-hard-exclusion">Hard ingredient exclusions (enforced strictly across every recipe, shopping line &amp; check)</label>
          <div class="row" style="flex-wrap:nowrap;">
            <input type="text" id="input-hard-exclusion" placeholder="e.g., STRICTLY NO PÂTÉ, no cilantro, no raw onion..." />
            <button type="button" id="btn-add-exclusion" class="btn" data-action="add-exclusion">Add Rule</button>
          </div>
          ${
            project.exclusions.length > 0
              ? `<div class="row" style="margin-top:8px;">
                  ${project.exclusions
                    .map(
                      (ex, idx) => `
                    <span class="pill pill-danger">
                      ${esc(ex)}
                      <button type="button" aria-label="Remove ${esc(ex)}" data-action="remove-exclusion" data-idx="${idx}" style="border:none;background:transparent;color:inherit;cursor:pointer;font-weight:700;padding:0 2px;">×</button>
                    </span>
                  `,
                    )
                    .join('')}
                </div>`
              : ''
          }
        </div>
      </div>

      <!-- Curated Chef-Tested Solo-Chef Starter Menus (Zero API Key Needed!) -->
      <div class="card stack">
        <div class="row-between">
          <div>
            <div class="eyebrow">Instant Zero-Key Starter Menus</div>
            <h2 class="editorial" style="margin:2px 0 0;font-size:21px;">Or start from a solo-chef tested menu &amp; customize every course</h2>
          </div>
          <span class="pill pill-ok">Works 100% Offline</span>
        </div>

        <div class="grid grid-2">
          ${CURATED_MENU_PRESETS.map((preset) => {
            const selected = project.selectedPresetId === preset.id;
            return `
              <button type="button" id="preset-card-${esc(preset.id)}" class="menu-preset-card ${selected ? 'selected' : ''}" data-action="pick-preset" data-preset="${esc(preset.id)}">
                <div class="stack-sm">
                  <div class="row-between">
                    <span class="pill pill-accent">${esc(preset.cuisine_badge)}</span>
                    ${selected ? '<span class="pill pill-ok">Active Menu</span>' : '<span class="small muted">Load menu →</span>'}
                  </div>
                  <div class="serif" style="font-size:19px;font-weight:600;color:var(--text);">${esc(preset.title)}</div>
                  <div class="small muted">${esc(preset.tagline)}</div>
                </div>
                <div class="stack-sm" style="width:100%;padding-top:8px;border-top:1px solid var(--border);">
                  <div class="small"><strong>Make-Ahead Calm:</strong> ${esc(preset.make_ahead_highlight)}</div>
                  <div class="row">
                    ${preset.dietary_badges.map((b) => `<span class="chip-hairline">${esc(b)}</span>`).join('')}
                  </div>
                </div>
              </button>
            `;
          }).join('')}
        </div>

        <div class="row-between" style="padding-top:8px;border-top:1px solid var(--border);">
          <div class="small muted">Current menu: <strong>${esc(project.title)}</strong> (${project.recipes.length} courses)</div>
          <button type="button" id="btn-to-1b" class="btn btn-accent btn-lg" data-action="set-s1-step" data-step="1B">
            Review &amp; Customize Courses (1B) →
          </button>
        </div>
      </div>
    </div>
  `;
}

function renderSubstep1B(
  project: DinnerProjectState,
  previewPlan: CompiledPlan,
  previewReport: CompilationReport,
  importedLibrary: ImportedLibraryRecipe[],
  expandedRecipeIds: Set<string>,
  aiReady: boolean,
  aiBusyLabel: string | null,
): string {
  return `
    <div class="stack">
      <!-- Live Solo-Chef Menu Balance & Safety Strip -->
      <div class="card stack-sm">
        <div class="row-between">
          <div>
            <div class="eyebrow">Live Solo-Chef Feasibility Check</div>
            <div class="row" style="margin-top:4px;">
              <input type="text" id="input-dinner-title" value="${esc(project.title)}" aria-label="Dinner title" style="max-width:340px;font-weight:700;font-size:16px;" data-action="edit-title" />
              <span class="pill pill-ok">${previewPlan.make_ahead_pct}% Make-Ahead</span>
              <span class="pill ${previewReport.oven_conflicts === 0 ? 'pill-ok' : 'pill-warn'}">${esc(previewPlan.oven_summary)}</span>
              <span class="pill pill-muted">Est. Groceries: ${formatMoney(previewReport.budget_audit.est_to_buy)}</span>
            </div>
          </div>
          <div class="row">
            <button type="button" id="btn-open-importer" class="btn" data-action="open-import-modal" data-course="Star Main">
              + Import Recipe (.zip / URL / Photo / Text)
            </button>
            <button type="button" id="btn-run-decisions-audit" class="btn btn-sm" data-action="run-menu-decisions" ${aiBusyLabel ? 'disabled' : ''}>
              ${aiBusyLabel ? esc(aiBusyLabel) : 'Verify with Free Decisions API'}
            </button>
          </div>
        </div>

        ${
          importedLibrary.length > 0
            ? `<div class="small muted">Personal CopyMeThat library loaded in browser: <strong>${importedLibrary.length} recipes</strong> ready to swap into any course.</div>`
            : ''
        }

        ${
          previewReport.errors.length > 0
            ? `<div class="surface-alt" style="background:var(--danger-soft);color:var(--danger);">
                <strong>Hard Constraint Alert:</strong>
                <ul style="margin:4px 0 0;padding-left:18px;">
                  ${previewReport.errors.map((e) => `<li>${esc(e.message)}</li>`).join('')}
                </ul>
              </div>`
            : ''
        }

        ${
          project.menuDecisionAudit
            ? `<div class="surface-alt row-between" style="background:${project.menuDecisionAudit.passed ? 'var(--ok-soft)' : 'var(--warn-soft)'};">
                <div>
                  <strong>${esc(project.menuDecisionAudit.summary)}</strong>
                  <div class="small muted">
                    Exclusion Safety: ${Math.round(project.menuDecisionAudit.gates.respects_exclusions_and_derivatives * 100)}% ·
                    Single-Hands Calm: ${Math.round(project.menuDecisionAudit.gates.solo_chef_single_hands_calm * 100)}% ·
                    Single-Oven Fit: ${Math.round(project.menuDecisionAudit.gates.single_oven_compatible * 100)}%
                  </div>
                </div>
                <span class="pill ${project.menuDecisionAudit.passed ? 'pill-ok' : 'pill-warn'}">${project.menuDecisionAudit.calmnessScore}/5</span>
              </div>`
            : ''
        }
      </div>

      <!-- Course Cards -->
      <div class="stack">
        ${COURSE_SLOTS.map((slot) => {
          const rec = project.recipes.find((r) => r.course.toLowerCase() === slot.toLowerCase());
          const catalogOptions = getCatalogDishesByCourse(slot);
          const isOpen = rec ? expandedRecipeIds.has(rec.id) : false;
          const compiledMatch = rec ? previewPlan.recipes.find((cr) => cr.id === rec.id) : undefined;

          return `
            <div class="card stack-sm" id="course-card-${esc(slot.toLowerCase().replace(/\s+/g, '-'))}">
              <div class="row-between">
                <div class="row">
                  <span class="pill pill-accent">${esc(slot)}</span>
                  ${rec?.origin_badge ? `<span class="pill pill-muted">${esc(rec.origin_badge)}</span>` : ''}
                  ${rec?.make_ahead ? `<span class="small muted">${esc(rec.make_ahead)}</span>` : ''}
                </div>
                <div class="row">
                  <select aria-label="Swap ${esc(slot)} from curated dishes" data-action="swap-catalog-dish" data-course="${esc(slot)}" style="width:auto;max-width:240px;padding:5px 9px;font-size:12px;">
                    <option value="">Swap curated ${esc(slot)}...</option>
                    ${catalogOptions
                      .map(
                        (opt) =>
                          `<option value="${esc(opt.id)}" ${rec?.id === opt.id ? 'selected' : ''}>${esc(opt.short_title || opt.title)}</option>`,
                      )
                      .join('')}
                  </select>
                  <button type="button" class="btn btn-sm" data-action="open-import-modal" data-course="${esc(slot)}">
                    Import / Paste
                  </button>
                  ${
                    rec && project.recipes.length > 1
                      ? `<button type="button" class="btn btn-sm btn-danger-ghost" data-action="remove-course" data-id="${esc(rec.id)}" title="Drop this optional course">Remove</button>`
                      : ''
                  }
                </div>
              </div>

              ${
                rec
                  ? `
                <div class="row-between">
                  <div>
                    <h3 class="serif" style="margin:0;font-size:20px;">${esc(rec.title)}</h3>
                    <div class="row" style="margin-top:5px;">
                      ${
                        rec.source_url && safeUrl(rec.source_url)
                          ? `<a href="${esc(safeUrl(rec.source_url))}" target="_blank" rel="noopener noreferrer" class="chip-hairline" style="text-decoration:none;">Source: ${esc(rec.source_label || 'Original')} ↗</a>`
                          : `<span class="chip-hairline">${esc(rec.source_label || 'House Original')}</span>`
                      }
                      ${(compiledMatch?.allergens || []).map((al) => `<span class="chip-hairline">${esc(al)}</span>`).join('')}
                      <label class="row small muted" style="cursor:pointer;margin-left:4px;">
                        <input type="checkbox" style="width:auto;" data-action="toggle-fixed-batch" data-id="${esc(rec.id)}" ${rec.fixed_batch ? 'checked' : ''} />
                        <span>Fixed full batch (don’t scale)</span>
                      </label>
                    </div>
                  </div>
                  <div class="row">
                    <button
                      type="button"
                      class="btn btn-sm"
                      data-action="build-theme-around-dish"
                      data-id="${esc(rec.id)}"
                      title="Pin this dish verbatim and generate 3 complete dinner themes around it"
                    >
                      ✨ Build Theme Around This Dish
                    </button>
                    <button type="button" class="btn btn-sm" data-action="toggle-recipe-drawer" data-id="${esc(rec.id)}">
                      ${isOpen ? 'Hide Ingredients & Steps ▴' : `Inspect / Edit (${rec.ingredients.length} items) ▾`}
                    </button>
                  </div>
                </div>

                ${
                  isOpen
                    ? `
                  <div class="surface-alt stack-sm" style="margin-top:6px;">
                    <div class="recipe-columns">
                      <div>
                        <div class="eyebrow" style="margin-bottom:6px;">Scaled Ingredients (${project.guests} guests)</div>
                        <ul style="margin:0;padding-left:18px;font-size:13px;">
                          ${(compiledMatch?.ingredients || []).map((ing) => {
                            const q = formatCulinaryQuantity(ing.qty);
                            return `<li>${ing.group ? `<span class="muted">[${esc(ing.group)}]</span> ` : ''}<strong>${esc(q)}${ing.unit ? ` ${esc(ing.unit)}` : ''}</strong> ${esc(ing.item)}${ing.note ? ` <span class="muted">(${esc(ing.note)})</span>` : ''}${ing.substitute ? ` <span class="small muted">· If out: ${esc(ing.substitute)}</span>` : ''}</li>`;
                          }).join('')}
                        </ul>
                      </div>
                      <div>
                        <div class="eyebrow" style="margin-bottom:6px;">Method Preview</div>
                        <ol style="margin:0;padding-left:18px;font-size:13px;display:flex;flex-direction:column;gap:6px;">
                          ${rec.steps
                            .map((st) =>
                              typeof st === 'string'
                                ? `<li>${esc(st)}</li>`
                                : `<li><strong>${esc(st.title)}:</strong> ${st.bullets.map((b) => esc(b)).join(' ')}</li>`,
                            )
                            .join('')}
                        </ol>
                      </div>
                    </div>

                    <div class="row" style="padding-top:8px;border-top:1px solid var(--border);flex-wrap:nowrap;">
                      <input type="text" id="ai-adapt-${esc(rec.id)}" placeholder="${aiReady ? 'Ask Free Gemini to adapt this dish (e.g., make dairy-free, swap protein for crispy tofu)...' : 'Connect Free Gemini key to adapt this dish with AI...'}" />
                      <button type="button" class="btn btn-sm btn-accent" data-action="ai-adapt-dish" data-id="${esc(rec.id)}" ${aiBusyLabel ? 'disabled' : ''}>
                        ${aiReady ? 'Adapt Dish' : 'Connect Free AI'}
                      </button>
                    </div>
                  </div>
                `
                    : ''
                }
              `
                  : `<div class="small muted">No dish assigned to ${esc(slot)} tonight — pick a curated option above or import your own recipe.</div>`
              }
            </div>
          `;
        }).join('')}
      </div>

      <div class="card row-between">
        <button type="button" class="btn" data-action="set-s1-step" data-step="1A">← Back to Guests &amp; Presets</button>
        <button type="button" id="btn-lock-menu-to-1c" class="btn btn-accent btn-lg" data-action="set-s1-step" data-step="1C" ${previewReport.errors.length > 0 ? 'disabled' : ''}>
          Lock Menu &amp; Check Kitchen Gear (1C) →
        </button>
      </div>
    </div>
  `;
}

function renderSubstep1C(
  project: DinnerProjectState,
  previewPlan: CompiledPlan,
  previewReport: CompilationReport,
  allSpecialtyGear: { item: string; fallback?: string; dish: string }[],
): string {
  return `
    <div class="stack">
      <!-- Inverted Missing Specialty Gear Check -->
      <div class="card stack">
        <div>
          <div class="eyebrow">Post-Lock Kitchen Check (Standard Pots, Sheet Pans, Knives &amp; Oven Assumed)</div>
          <h2 class="editorial" style="margin:3px 0 4px;font-size:21px;">
            These recipes use the following specialty gear — tap any you do <em>NOT</em> have:
          </h2>
          <p class="small muted" style="margin:0;">
            We automatically add calm no-buy fallbacks to your equipment checklist and timeline whenever you mark a tool missing.
          </p>
        </div>

        ${
          allSpecialtyGear.length === 0
            ? `<div class="surface-alt"><span class="pill pill-ok">100% Standard Kitchen Gear</span> Every dish on tonight’s locked menu uses regular pots, pans, and bowls.</div>`
            : `
              <div class="stack-sm">
                <button type="button" id="btn-have-all-gear" class="placement-item ${project.missingGearNames.length === 0 ? 'active' : ''}" data-action="clear-missing-gear">
                  <span class="placement-num">✓</span>
                  <div>
                    <strong>(Recommended) I have all of these</strong>
                    <div class="small muted">Keep standard specialty gear list as written.</div>
                  </div>
                </button>
                ${allSpecialtyGear
                  .map((g) => {
                    const isMissing = project.missingGearNames.some(
                      (n) => n.toLowerCase() === g.item.toLowerCase(),
                    );
                    return `
                      <button type="button" class="placement-item ${isMissing ? 'active' : ''}" data-action="toggle-missing-gear" data-gear="${esc(g.item)}">
                        <span class="placement-num">${isMissing ? '!' : '○'}</span>
                        <div>
                          <strong>I don’t have: ${esc(g.item)}</strong> <span class="small muted">(${esc(g.dish)})</span>
                          <div class="small muted"><strong>Automatic Fallback:</strong> ${esc(g.fallback || 'Standard pot, skillet, or spoon fallback.')}</div>
                        </div>
                      </button>
                    `;
                  })
                  .join('')}
              </div>
            `
        }
      </div>

      <!-- Home Plate & Vessel Color Swatches -->
      <div class="card stack">
        <div>
          <div class="eyebrow">Real Home Tableware Grounding</div>
          <h2 class="editorial" style="margin:3px 0 4px;font-size:21px;">What color plates &amp; bowls do you have at home?</h2>
          <p class="small muted" style="margin:0;">Every plating blueprint in Stage 2 &amp; Stage 3 renders directly on your home ceramic color and saves to your Kitchen Profile.</p>
        </div>

        <div class="swatch-grid" role="radiogroup" aria-label="Home plate color palette">
          ${Object.values(VESSEL_THEMES).map((v) => {
            const selected = project.vesselPalette === v.key;
            return `
              <button type="button" id="swatch-${esc(v.key)}" role="radio" aria-checked="${selected ? 'true' : 'false'}" class="swatch-btn ${selected ? 'selected' : ''}" data-action="pick-vessel-palette" data-palette="${esc(v.key)}">
                <span class="swatch-dot" style="background:${v.swatch};"></span>
                <span>${esc(v.shortLabel)}</span>
              </button>
            `;
          }).join('')}
        </div>
      </div>

      <!-- Date, Serve Time, Serving Format & Budget Comfort Zone -->
      <div class="card stack">
        <div>
          <div class="eyebrow">Schedule &amp; Budget Cushion</div>
          <h2 class="editorial" style="margin:3px 0 0;font-size:21px;">Set dinner time, serving format &amp; grocery comfort zone</h2>
        </div>

        <div class="grid grid-3">
          <div>
            <label class="field-label" for="input-dinner-date">Dinner Date</label>
            <input type="date" id="input-dinner-date" value="${esc(project.dateLabel)}" data-action="edit-date" />
          </div>
          <div>
            <label class="field-label" for="input-serve-time">Mains Serve Time</label>
            <input type="time" id="input-serve-time" value="${esc(project.serveTime)}" data-action="edit-serve-time" />
          </div>
          <div>
            <label class="field-label" for="select-serving-format">Serving Format</label>
            <select id="select-serving-format" data-action="edit-serving-format">
              ${SERVING_FORMATS.map(
                (fmt) =>
                  `<option value="${esc(fmt)}" ${project.servingFormat === fmt ? 'selected' : ''}>${esc(fmt)}</option>`,
              ).join('')}
            </select>
          </div>
        </div>

        <div class="grid grid-2">
          <div>
            <label class="field-label" for="input-budget-min">Target Budget Min ($)</label>
            <input type="number" id="input-budget-min" min="10" max="2000" step="5" value="${project.budgetMin}" data-action="edit-budget-min" />
          </div>
          <div>
            <label class="field-label" for="input-budget-max">Target Budget Max ($) · Current Est. to Buy: ${formatMoney(previewReport.budget_audit.est_to_buy)}</label>
            <input type="number" id="input-budget-max" min="15" max="2500" step="5" value="${project.budgetMax}" data-action="edit-budget-max" />
          </div>
        </div>

        <div class="surface-warm row-between">
          <div>
            <strong>Gate 1 Ready:</strong> ${project.recipes.length} courses · ${project.guests} guests · ${previewPlan.make_ahead_pct}% make-ahead · ${previewReport.total_buffer_minutes}m built-in dinner-night buffer
          </div>
          <div class="row">
            <button type="button" class="btn" data-action="set-s1-step" data-step="1B">← Edit Courses</button>
            <button type="button" id="btn-go-stage2" class="btn btn-accent btn-lg" data-action="go-stage" data-stage="2">
              Open 3×3 Plating &amp; Table Studio →
            </button>
          </div>
        </div>
      </div>
    </div>
  `;
}
