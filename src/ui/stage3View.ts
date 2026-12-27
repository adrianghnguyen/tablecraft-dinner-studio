import type {
  BuyTiming,
  CompilationReport,
  CompiledPlan,
  CompiledRecipe,
  ScheduledTask,
} from '../types/plan';
import type { DinnerProjectState, MissionTabId } from '../state/store';
import {
  renderChefSketchSvg,
  renderTablescapeSvg,
} from '../blueprints/svgRenderer';
import {
  formatClockTime,
  formatCulinaryQuantity,
} from '../compiler/compileDinnerPlan';
import { hasAiStudioKey } from '../ai/geminiFreeTier';
import { esc, formatMoney, formatTimerMMSS, safeUrl } from './helpers';

const MISSION_TABS: readonly { id: MissionTabId; label: string }[] = [
  { id: 'overview', label: '1. Overview' },
  { id: 'shop', label: '2. Shop & Gear' },
  { id: 'recipes', label: '3. Recipes' },
  { id: 'plating', label: '4. Plating & Table' },
  { id: 'command', label: '5. Mission Command' },
  { id: 'debrief', label: '6. Debrief' },
];

export function computeBudgetRollup(
  plan: CompiledPlan,
  report: CompilationReport,
  project: DinnerProjectState,
): {
  estToBuy: number;
  spentSoFar: number;
  projectedTotal: number;
  hasAnyReceipts: boolean;
  isOverTarget: boolean;
} {
  const rt = project.runtime;
  let estToBuy = 0;
  let spentSoFar = 0;
  let remainingEst = 0;
  let hasAnyReceipts = false;

  for (const sec of plan.shopping) {
    for (const it of sec.items) {
      const inPantry =
        rt.pantryChecked[it.id] !== undefined
          ? rt.pantryChecked[it.id]
          : Boolean(it.in_pantry_default);
      if (inPantry) continue;
      estToBuy += it.est_cost;

      const rawActual = (rt.actualCosts[it.id] || '').trim();
      const parsedActual = rawActual !== '' ? Number(rawActual) : NaN;
      if (Number.isFinite(parsedActual) && parsedActual >= 0) {
        hasAnyReceipts = true;
        spentSoFar += parsedActual;
      } else {
        remainingEst += it.est_cost;
      }
    }
  }

  const projectedTotal = hasAnyReceipts ? spentSoFar + remainingEst : estToBuy;
  const targetMax = report.budget_audit.target_max;
  const isOverTarget = targetMax !== null && projectedTotal > targetMax + 0.01;

  return {
    estToBuy: Number(estToBuy.toFixed(2)),
    spentSoFar: Number(spentSoFar.toFixed(2)),
    projectedTotal: Number(projectedTotal.toFixed(2)),
    hasAnyReceipts,
    isOverTarget,
  };
}

export function renderStage3View(opts: {
  project: DinnerProjectState;
  plan: CompiledPlan;
  report: CompilationReport;
  wakeLockActive: boolean;
  aiBusyLabel: string | null;
}): string {
  const { project, plan, report, wakeLockActive, aiBusyLabel } = opts;
  const rt = project.runtime;
  const activeTab = rt.activeTab || 'overview';

  return `
    <section aria-labelledby="stage3-heading" class="stack">
      <!-- Top Mission Header -->
      <header class="card stack-sm" style="padding:16px 18px;">
        <div class="row-between">
          <div>
            <div class="eyebrow">Step 3 of 3 · Compiled Solo-Chef Run-Sheet</div>
            <h1 id="stage3-heading" style="margin:3px 0 4px;font-size:clamp(22px, 2.8vw, 30px);">${esc(plan.title)}</h1>
            <div class="small muted">${esc(plan.subtitle)}</div>
            <div class="row" style="margin-top:8px;">
              <span class="pill pill-muted">${esc(plan.date_label)}</span>
              <span class="pill pill-muted">${esc(plan.serving_format)}</span>
              <span class="pill pill-ok">${plan.make_ahead_pct}% Make-Ahead · ${esc(plan.stress_label)}</span>
            </div>
          </div>

          <div class="row no-print">
            <div class="stepper-box" title="Live guest scaling">
              <span class="small muted">Guests</span>
              <button type="button" class="step-circle-btn" data-action="adjust-guests" data-delta="-1" aria-label="Fewer guests">−</button>
              <strong class="mono">${project.guests}</strong>
              <button type="button" class="step-circle-btn" data-action="adjust-guests" data-delta="1" aria-label="More guests">+</button>
            </div>

            <label class="stepper-box" style="padding:4px 10px;">
              <span class="small muted">Serve</span>
              <input type="time" id="s3-serve-time" value="${esc(project.serveTime)}" data-action="edit-serve-time" style="width:auto;border:none;padding:2px 4px;font-weight:700;" />
            </label>

            <button type="button" id="btn-export-offline-html" class="btn btn-accent" data-action="export-standalone-html" title="Download a 1-file offline HTML planner for your phone or tablet">
              Download Kitchen HTML
            </button>
            <button type="button" id="btn-open-export-menu" class="btn" data-action="open-export-modal">
              Export / Share ▾
            </button>
          </div>
        </div>
      </header>

      <!-- 6 Chronological Tabs (ARIA Tablist) -->
      <div class="mission-tablist" id="mission-tablist" role="tablist" aria-label="Dinner Hosting Mission Center">
        ${MISSION_TABS.map((t) => {
          const isSel = activeTab === t.id;
          return `
            <button
              type="button"
              role="tab"
              id="tab-btn-${t.id}"
              aria-selected="${isSel ? 'true' : 'false'}"
              aria-controls="tab-panel-${t.id}"
              tabindex="${isSel ? '0' : '-1'}"
              class="mission-tab-btn ${isSel ? 'active' : ''}"
              data-action="set-mission-tab"
              data-tab="${t.id}"
            >
              ${esc(t.label)}
            </button>
          `;
        }).join('')}
      </div>

      <div id="tab-panel-${activeTab}" role="tabpanel" aria-labelledby="tab-btn-${activeTab}">
        ${activeTab === 'overview' ? renderOverviewTab(project, plan, report) : ''}
        ${activeTab === 'shop' ? renderShopTab(project, plan, report) : ''}
        ${activeTab === 'recipes' ? renderRecipesTab(project, plan) : ''}
        ${activeTab === 'plating' ? renderPlatingTab(project, plan) : ''}
        ${activeTab === 'command' ? renderCommandTab(project, plan, wakeLockActive) : ''}
        ${activeTab === 'debrief' ? renderDebriefTab(project, plan, report, aiBusyLabel) : ''}
      </div>
    </section>
  `;
}

function renderOverviewTab(
  project: DinnerProjectState,
  plan: CompiledPlan,
  report: CompilationReport,
): string {
  const rt = project.runtime;
  const budget = computeBudgetRollup(plan, report, project);

  const nonPantryShop = plan.shopping
    .flatMap((s) => s.items)
    .filter((it) => {
      const inP =
        rt.pantryChecked[it.id] !== undefined
          ? rt.pantryChecked[it.id]
          : Boolean(it.in_pantry_default);
      return !inP;
    });
  const shopDoneCount = nonPantryShop.filter((it) => rt.cartChecked[it.id]).length;

  const d1Tasks =
    plan.timeline_phases.find((p) => p.phase_key === 'day_before')?.tasks || [];
  const d1DoneCount = d1Tasks.filter((t) => rt.checkedTasks[t.id]).length;

  const nightTasks = plan.timeline_phases
    .filter((p) => p.phase_key !== 'day_before')
    .flatMap((p) => p.tasks);
  const nightDoneCount = nightTasks.filter((t) => rt.checkedTasks[t.id]).length;

  const allComplete =
    (nonPantryShop.length === 0 || shopDoneCount === nonPantryShop.length) &&
    d1DoneCount === d1Tasks.length &&
    nightTasks.length > 0 &&
    nightDoneCount === nightTasks.length;

  const nextActionTab: MissionTabId = allComplete
    ? 'debrief'
    : shopDoneCount < nonPantryShop.length
      ? 'shop'
      : 'command';
  const nextActionLabel = allComplete
    ? 'All Steps Complete — Open Debrief →'
    : shopDoneCount < nonPantryShop.length
      ? 'Start Shopping & Gear Check →'
      : 'Open Mission Command →';

  return `
    <div class="stack">
      <!-- Dish Blueprint Strip -->
      <div class="grid" style="grid-template-columns:repeat(auto-fit, minmax(175px, 1fr));gap:12px;">
        ${plan.recipes
          .map(
            (r) => `
            <button
              type="button"
              class="card stack-sm"
              style="padding:10px;text-align:left;cursor:pointer;"
              data-action="jump-to-recipe"
              data-recipe="${esc(r.id)}"
            >
              <div class="sketch-frame">
                ${
                  r.plating.image_data
                    ? `<img src="${r.plating.image_data}" alt="${esc(r.title)}" style="display:block;width:100%;aspect-ratio:16/11;object-fit:cover;" />`
                    : renderChefSketchSvg(
                        r.plating.sketch_diagram,
                        r.title,
                        null,
                        r.id,
                        project.vesselPalette,
                      )
                }
              </div>
              <div>
                <div class="eyebrow">${esc(r.course)}</div>
                <div style="font-weight:700;font-size:13px;margin-top:2px;">${esc(r.short_title)}</div>
              </div>
            </button>
          `,
          )
          .join('')}
      </div>

      <!-- 3-Step Readiness Progress Bar -->
      <div class="card stack-sm">
        <div class="row-between">
          <div>
            <div class="eyebrow">Hosting Readiness</div>
            <h2 class="editorial" style="margin:2px 0 0;font-size:20px;">Three calm phases from market to table</h2>
          </div>
          <button type="button" class="btn btn-accent" data-action="set-mission-tab" data-tab="${nextActionTab}">
            ${esc(nextActionLabel)}
          </button>
        </div>

        <div class="grid grid-3">
          <div class="surface-alt">
            <div class="eyebrow">1. Shop &amp; Gear</div>
            <div class="kpi-value mono">${shopDoneCount}/${nonPantryShop.length}</div>
            <div class="small muted">Grocery items checked off</div>
          </div>
          <div class="surface-alt">
            <div class="eyebrow">2. Day-Before</div>
            <div class="kpi-value mono">${d1DoneCount}/${d1Tasks.length}</div>
            <div class="small muted">Make-ahead tasks completed</div>
          </div>
          <div class="surface-alt">
            <div class="eyebrow">3. Dinner Night</div>
            <div class="kpi-value mono">${nightDoneCount}/${nightTasks.length}</div>
            <div class="small muted">Prep, greeting &amp; service steps</div>
          </div>
        </div>
      </div>

      <!-- Buffer & Honest Budget KPIs -->
      <div class="grid-kpis">
        <div class="kpi-card">
          <div class="eyebrow">Built-In Buffer</div>
          <div class="kpi-value mono" style="color:var(--ok);">${report.total_buffer_minutes}m slack</div>
          <div class="small muted">${report.phase_buffer_minutes}m phase · ${report.step_buffer_minutes}m steps</div>
        </div>
        <div class="kpi-card">
          <div class="eyebrow">Budget Target</div>
          <div class="kpi-value mono">${esc(plan.budget_target)}</div>
          <div class="small muted">${esc(plan.budget_target_sub || `${plan.base_guests} guests`)}</div>
        </div>
        <div class="kpi-card">
          <div class="eyebrow">Est. to Buy</div>
          <div class="kpi-value mono">${formatMoney(budget.estToBuy)}</div>
          <div class="small muted">Excludes items in pantry</div>
        </div>
        <div class="kpi-card">
          <div class="eyebrow">Spent So Far</div>
          <div class="kpi-value mono">${formatMoney(budget.spentSoFar)}</div>
          <div class="small muted">${budget.hasAnyReceipts ? 'From entered receipts' : 'Enter receipts in Tab 2'}</div>
        </div>
        <div class="kpi-card ${budget.isOverTarget ? 'kpi-over' : ''}">
          <div class="eyebrow">Projected Total</div>
          <div class="kpi-value mono">${formatMoney(budget.projectedTotal)}</div>
          <div class="small muted">${budget.isOverTarget ? 'Above target ceiling' : 'Within target comfort'}</div>
        </div>
      </div>

      <!-- Clean Menu Summary Table -->
      <div class="card stack-sm">
        <div class="row-between">
          <h2 class="editorial" style="margin:0;font-size:20px;">Locked Menu Summary</h2>
          <span class="pill pill-ok">${report.solo_chef_conflicts === 0 ? '0 Active-Hands Conflicts' : `${report.solo_chef_conflicts} Overlap`} · ${esc(plan.oven_summary)}</span>
        </div>

        <table class="menu-table">
          <thead>
            <tr>
              <th>Course</th>
              <th>Dish</th>
              <th>Timing &amp; Rhythm</th>
              <th>Key Allergens</th>
              <th>Plating Effort</th>
            </tr>
          </thead>
          <tbody>
            ${plan.recipes
              .map((r) => {
                const timingLines = (r.make_ahead || 'Day-Of')
                  .split(';')
                  .map((s) => s.trim())
                  .filter(Boolean);
                const levelTone =
                  r.plating_level === 'Stretch'
                    ? 'pill-warn'
                    : r.plating_level === 'Effortless'
                      ? 'pill-ok'
                      : 'pill-accent';
                return `
                  <tr>
                    <td><span class="eyebrow">${esc(r.course)}</span></td>
                    <td>
                      <button type="button" class="btn btn-sm" style="border:none;padding:0;background:transparent;font-size:14px;font-weight:700;color:var(--accent);text-align:left;white-space:normal;" data-action="jump-to-recipe" data-recipe="${esc(r.id)}">
                        ${esc(r.title)} →
                      </button>
                    </td>
                    <td>
                      ${timingLines.map((ln) => `<div class="small">${esc(ln)}</div>`).join('')}
                    </td>
                    <td>
                      <div class="row">
                        ${
                          r.allergens.length
                            ? r.allergens.map((a) => `<span class="chip-hairline">${esc(a)}</span>`).join('')
                            : '<span class="small muted">None flagged</span>'
                        }
                      </div>
                    </td>
                    <td><span class="pill ${levelTone}">${esc(r.plating_level)}</span></td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>

        <div class="row-between small muted" style="padding-top:10px;border-top:1px solid var(--border);">
          <span>Progress auto-saves locally in this browser.</span>
          <button type="button" id="btn-reset-progress" class="btn btn-sm btn-danger-ghost" data-action="reset-runtime-progress">
            Reset Checkmarks
          </button>
        </div>
      </div>
    </div>
  `;
}

function renderShopTab(
  project: DinnerProjectState,
  plan: CompiledPlan,
  report: CompilationReport,
): string {
  const rt = project.runtime;
  const budget = computeBudgetRollup(plan, report, project);

  const allAisles = Array.from(new Set(plan.shopping.map((s) => s.aisle)));
  const flatItems = plan.shopping.flatMap((sec) =>
    sec.items.map((it) => ({ ...it, aisle: sec.aisle })),
  );

  const filteredItems = flatItems.filter((it) => {
    const inPantry =
      rt.pantryChecked[it.id] !== undefined
        ? rt.pantryChecked[it.id]
        : Boolean(it.in_pantry_default);
    const inCart = Boolean(rt.cartChecked[it.id]);
    if (rt.shopShowFilter === 'to_buy' && (inPantry || inCart)) return false;
    if (rt.shopCategoryFilter !== 'all' && it.aisle !== rt.shopCategoryFilter) return false;
    return true;
  });

  const groups: { key: BuyTiming; title: string; subtitle: string }[] = [
    {
      key: 'day_before',
      title: 'Buy by Day-Before',
      subtitle: 'Core groceries, braising items, and make-ahead foundations',
    },
    {
      key: 'day_of_fresh',
      title: 'Buy Fresh Day-Of',
      subtitle: 'Peak-fresh bakery, delicate herbs, and seafood',
    },
    {
      key: 'pantry_check',
      title: 'Pantry Check (Verify You Have)',
      subtitle: 'Defaulted to $0 in pantry — uncheck "In Pantry" if you need to restock',
    },
  ];

  return `
    <div class="stack">
      <!-- Live-Synced Budget Strip -->
      <div class="card row-between">
        <div class="row" style="gap:18px;">
          <div>
            <span class="eyebrow">Est. to Buy:</span>
            <strong class="mono" style="margin-left:6px;">${formatMoney(budget.estToBuy)}</strong>
          </div>
          <div>
            <span class="eyebrow">Spent So Far:</span>
            <strong class="mono" style="margin-left:6px;">${formatMoney(budget.spentSoFar)}</strong>
          </div>
          <div>
            <span class="eyebrow">Projected:</span>
            <strong class="mono" style="margin-left:6px;color:${budget.isOverTarget ? 'var(--warn)' : 'var(--ok)'};">${formatMoney(budget.projectedTotal)}</strong>
          </div>
        </div>
        <button type="button" id="btn-copy-shopping" class="btn btn-accent btn-sm" data-action="copy-shopping-list">
          Copy Shopping List
        </button>
      </div>

      <!-- Composable & Visually Distinct Filter Controls (Show: Segmented | Category: Hairline Chips) -->
      <div class="card stack-sm">
        <div class="row-between">
          <div class="row">
            <span class="eyebrow">Show:</span>
            <div class="segmented-control" role="group" aria-label="Filter shopping items by status">
              <button type="button" class="seg-btn ${rt.shopShowFilter === 'all' ? 'active' : ''}" data-action="set-shop-show" data-show="all">All Items</button>
              <button type="button" class="seg-btn ${rt.shopShowFilter === 'to_buy' ? 'active' : ''}" data-action="set-shop-show" data-show="to_buy">Still to Buy</button>
            </div>
          </div>
          <div class="small muted">${esc(plan.shared_ingredients_summary)}</div>
        </div>

        <div class="row">
          <span class="eyebrow">Category:</span>
          <button type="button" class="chip-hairline ${rt.shopCategoryFilter === 'all' ? 'active' : ''}" data-action="set-shop-cat" data-cat="all">
            All Categories
          </button>
          ${allAisles
            .map(
              (a) =>
                `<button type="button" class="chip-hairline ${rt.shopCategoryFilter === a ? 'active' : ''}" data-action="set-shop-cat" data-cat="${esc(a)}">${esc(a)}</button>`,
            )
            .join('')}
        </div>
      </div>

      ${
        filteredItems.length === 0
          ? `<div class="card row-between">
              <span class="muted">No shopping items match your active filters.</span>
              <button type="button" class="btn btn-sm" data-action="reset-shop-filters">Show All Items</button>
            </div>`
          : groups
              .map((grp) => {
                const items = filteredItems.filter((i) => i.buy_timing === grp.key);
                if (!items.length) return '';
                return `
                  <div class="card stack-sm" style="padding:14px 0 6px;">
                    <div style="padding:0 16px 8px;border-bottom:1px solid var(--border);">
                      <div class="row-between">
                        <h3 class="serif" style="margin:0;font-size:19px;">${esc(grp.title)}</h3>
                        <span class="pill pill-muted">${items.length} items</span>
                      </div>
                      <div class="small muted">${esc(grp.subtitle)}</div>
                    </div>

                    <div>
                      ${items
                        .map((it) => {
                          const inCart = Boolean(rt.cartChecked[it.id]);
                          const inPantry =
                            rt.pantryChecked[it.id] !== undefined
                              ? rt.pantryChecked[it.id]
                              : Boolean(it.in_pantry_default);
                          const qtyLbl = formatCulinaryQuantity(it.qty);
                          const actualVal = rt.actualCosts[it.id] || '';
                          return `
                            <div class="shop-row ${inCart ? 'done-row' : ''} ${inPantry ? 'pantry-row' : ''}">
                              <label class="row small" style="cursor:pointer;" title="Checked into cart">
                                <input type="checkbox" style="width:18px;height:18px;" data-action="toggle-shop-cart" data-id="${esc(it.id)}" ${inCart ? 'checked' : ''} ${inPantry ? 'disabled' : ''} />
                                <span class="small muted">Cart</span>
                              </label>

                              <label class="row small" style="cursor:pointer;" title="Already in pantry ($0)">
                                <input type="checkbox" style="width:16px;height:16px;" data-action="toggle-shop-pantry" data-id="${esc(it.id)}" ${inPantry ? 'checked' : ''} />
                                <span class="small muted">Pantry</span>
                              </label>

                              <span class="chip-hairline shop-cat-col" style="opacity:${inPantry ? '0.65' : '1'};justify-self:start;white-space:nowrap;">${esc(it.aisle)}</span>

                              <div style="min-width:0;">
                                <div style="${inCart ? 'text-decoration:line-through;' : ''}">
                                  ${qtyLbl ? `<strong class="mono">${esc(qtyLbl)}${it.unit ? ` ${esc(it.unit)}` : ''}</strong> ` : ''}
                                  <strong>${esc(it.item)}</strong>
                                  ${it.note ? `<span class="small muted"> · ${esc(it.note)}</span>` : ''}
                                </div>
                                ${it.substitute ? `<div class="small muted"><strong>If out:</strong> ${esc(it.substitute)}</div>` : ''}
                              </div>

                              <div class="mono small muted" style="text-align:right;">
                                ${inPantry ? '$0.00' : `Est. ${formatMoney(it.est_cost)}`}
                              </div>

                              <div>
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  placeholder="Actual $"
                                  aria-label="Actual cost for ${esc(it.item)}"
                                  value="${esc(actualVal)}"
                                  data-action="edit-actual-cost"
                                  data-id="${esc(it.id)}"
                                  ${inPantry ? 'disabled' : ''}
                                  style="padding:5px 7px;font-size:12px;"
                                />
                              </div>
                            </div>
                          `;
                        })
                        .join('')}
                    </div>
                  </div>
                `;
              })
              .join('')
      }

      <!-- Equipment & Serving Ware Check -->
      <div class="card stack-sm">
        <div>
          <div class="eyebrow">Equipment &amp; Serving Ware Staging</div>
          <h3 class="serif" style="margin:2px 0 0;font-size:19px;">Pull &amp; verify tools before Dinner-Night service</h3>
        </div>
        <div class="stack-sm">
          ${plan.equipment
            .map((eq) => {
              const checked = Boolean(rt.gearChecked[eq.id]);
              return `
                <label class="task-row ${checked ? 'checked-task' : ''}" style="cursor:pointer;align-items:center;">
                  <input type="checkbox" style="width:18px;height:18px;flex-shrink:0;" data-action="toggle-gear" data-id="${esc(eq.id)}" ${checked ? 'checked' : ''} />
                  <div style="min-width:0;flex:1;">
                    <div class="row">
                      ${eq.specialty ? `<span class="pill pill-warn">${eq.missing ? 'Using Fallback' : 'Specialty Check'}</span>` : ''}
                      <strong>${esc(eq.item)}</strong>
                      ${eq.note ? `<span class="small muted">(${esc(eq.note)})</span>` : ''}
                    </div>
                    ${eq.fallback ? `<div class="small muted" style="margin-top:2px;"><strong>Fallback:</strong> ${esc(eq.fallback)}</div>` : ''}
                  </div>
                </label>
              `;
            })
            .join('')}
        </div>
      </div>
    </div>
  `;
}

function renderRecipesTab(project: DinnerProjectState, plan: CompiledPlan): string {
  const filter = project.runtime.recipePrepFilter || 'all';
  const filtered = plan.recipes.filter((r) => {
    if (filter === 'all') return true;
    return r.prep_tags.includes(filter);
  });

  return `
    <div class="stack">
      <div class="card row-between">
        <div class="row">
          <span class="eyebrow">Prep Window:</span>
          <div class="segmented-control">
            <button type="button" class="seg-btn ${filter === 'all' ? 'active' : ''}" data-action="set-recipe-filter" data-filter="all">All (${plan.recipes.length})</button>
            <button type="button" class="seg-btn ${filter === 'day_before' ? 'active' : ''}" data-action="set-recipe-filter" data-filter="day_before">Day-Before</button>
            <button type="button" class="seg-btn ${filter === 'day_of' ? 'active' : ''}" data-action="set-recipe-filter" data-filter="day_of">Day-Of</button>
          </div>
        </div>
        ${
          project.guests !== project.baseGuests
            ? `<span class="pill pill-accent">Scaled live: ${project.baseGuests} → ${project.guests} guests (fixed batches preserved)</span>`
            : `<span class="small muted">Quantities scaled for ${project.guests} guests</span>`
        }
      </div>

      ${filtered
        .map((r) => {
          const url = safeUrl(r.source_url);
          const groups = new Map<string, typeof r.ingredients>();
          for (const ing of r.ingredients) {
            const g = ing.group || 'Main Ingredients';
            if (!groups.has(g)) groups.set(g, []);
            groups.get(g)!.push(ing);
          }

          return `
            <details class="recipe-card" id="s3-recipe-${esc(r.id)}" open>
              <summary>
                <div class="row" style="min-width:0;">
                  <span class="pill pill-accent">${esc(r.course)}</span>
                  <strong class="serif" style="font-size:19px;">${esc(r.title)}</strong>
                  ${r.fixed_batch ? `<span class="pill pill-muted">${esc(r.fixed_batch_label || 'Fixed batch')}</span>` : ''}
                </div>
                <div class="row">
                  <!-- Source Provenance Pill rendered ONCE in <summary> -->
                  ${
                    url
                      ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" class="chip-hairline" style="text-decoration:none;" data-stop-summary="1">Source: ${esc(r.source_label || 'Original')} ↗</a>`
                      : `<span class="chip-hairline">${esc(r.source_label || 'House Original')}</span>`
                  }
                  <span class="small muted">${esc(r.time_label)}</span>
                </div>
              </summary>

              <div class="recipe-body">
                <div class="recipe-columns">
                  <!-- Left: Ingredients + Presentation Jump -->
                  <div class="stack-sm">
                    ${Array.from(groups.entries())
                      .map(
                        ([grpName, items]) => `
                        <div>
                          <div class="eyebrow" style="margin-bottom:5px;">${esc(grpName)}</div>
                          <ul style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:4px;">
                            ${items
                              .map((ing) => {
                                const q = formatCulinaryQuantity(ing.qty);
                                return `<li>${q ? `<strong class="mono">${esc(q)}${ing.unit ? ` ${esc(ing.unit)}` : ''}</strong> ` : ''}<strong>${esc(ing.item)}</strong>${ing.note ? ` <span class="muted">(${esc(ing.note)})</span>` : ''}</li>`;
                              })
                              .join('')}
                          </ul>
                        </div>
                      `,
                      )
                      .join('')}

                    <div class="surface-alt row-between" style="margin-top:6px;">
                      <span class="small"><strong>Plating:</strong> ${esc(r.plating_level)}</span>
                      <button type="button" class="btn btn-sm" data-action="jump-to-plating" data-recipe="${esc(r.id)}">
                        View Blueprint →
                      </button>
                    </div>
                  </div>

                  <!-- Right: Bullet-First Method Steps -->
                  <div class="stack-sm">
                    <div class="eyebrow">Method</div>
                    <ol style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:10px;">
                      ${r.steps
                        .map((st) =>
                          typeof st === 'string'
                            ? `<li>${esc(st)}</li>`
                            : `<li>
                                <strong>${esc(st.title)}</strong>
                                <ul style="margin:4px 0 0;padding-left:16px;">
                                  ${st.bullets.map((b) => `<li>${esc(b)}</li>`).join('')}
                                </ul>
                              </li>`,
                        )
                        .join('')}
                    </ol>
                    ${r.host_note ? `<div class="surface-warm small"><strong>Host Note:</strong> ${esc(r.host_note)}</div>` : ''}
                  </div>
                </div>
              </div>
            </details>
          `;
        })
        .join('')}
    </div>
  `;
}

function renderPresentationWidget(
  project: DinnerProjectState,
  recipe: CompiledRecipe,
  scope: 'pass' | 'context',
): string {
  const rt = project.runtime;
  const hasPhoto = Boolean(recipe.plating.image_data);
  const mode =
    hasPhoto && rt.presViewMode[recipe.id] !== 'blueprint' ? 'photo' : 'blueprint';
  const activePin = rt.activeBlueprintPins[recipe.id] ?? null;
  const elements = recipe.plating.sketch_diagram?.elements || [];

  return `
    <div class="stack-sm">
      ${
        hasPhoto
          ? `<div class="segmented-control no-print">
              <button type="button" class="seg-btn ${mode === 'photo' ? 'active' : ''}" data-action="set-pres-mode" data-recipe="${esc(recipe.id)}" data-mode="photo">📸 Target Photo</button>
              <button type="button" class="seg-btn ${mode === 'blueprint' ? 'active' : ''}" data-action="set-pres-mode" data-recipe="${esc(recipe.id)}" data-mode="blueprint">📐 Placement Map</button>
            </div>`
          : ''
      }

      ${
        mode === 'photo' && recipe.plating.image_data
          ? `<div class="sketch-frame">
              <img src="${recipe.plating.image_data}" alt="${esc(recipe.title)} target look" style="display:block;width:100%;aspect-ratio:16/11;object-fit:cover;" />
            </div>`
          : `<div class="sketch-frame">
              ${renderChefSketchSvg(
                recipe.plating.sketch_diagram,
                recipe.title,
                activePin,
                recipe.id,
                project.vesselPalette,
              )}
            </div>`
      }

      <!-- Vessel & Temp / Garnish & Tools ABOVE Placement Key -->
      ${
        recipe.plating.vessel || recipe.plating.tools
          ? `<div class="surface-alt small">
              ${recipe.plating.vessel ? `<div><strong>Vessel &amp; Temp:</strong> ${esc(recipe.plating.vessel)}</div>` : ''}
              ${recipe.plating.tools ? `<div style="margin-top:2px;"><strong>Garnish &amp; Tools:</strong> ${esc(recipe.plating.tools)}</div>` : ''}
            </div>`
          : ''
      }

      ${
        mode === 'blueprint' && elements.length > 0
          ? `<div class="placement-key">
              ${scope === 'pass' ? `<div class="eyebrow">Chef’s Placement Key (tap to highlight pin)</div>` : ''}
              ${elements
                .map((el) => {
                  const isAct = activePin === el.pin;
                  return `
                    <button
                      type="button"
                      class="placement-item ${isAct ? 'active' : ''}"
                      data-action="focus-blueprint-pin"
                      data-recipe="${esc(recipe.id)}"
                      data-pin="${el.pin}"
                    >
                      <span class="placement-num">${el.pin}</span>
                      <div>
                        <strong>${esc(el.label)}</strong>${el.clock ? `<span class="placement-clock">${esc(el.clock)}</span>` : ''}
                        <div class="small muted">${esc(el.note)}</div>
                      </div>
                    </button>
                  `;
                })
                .join('')}
            </div>`
          : ''
      }
    </div>
  `;
}

function renderPlatingTab(project: DinnerProjectState, plan: CompiledPlan): string {
  return `
    <div class="stack">
      <div class="card row-between">
        <div>
          <div class="eyebrow">Target Looks — At the Pass</div>
          <h2 class="editorial" style="margin:2px 0 0;font-size:22px;">Pass-ready vessel cues &amp; numbered placement blueprints</h2>
        </div>
        ${plan.plating_focus ? `<span class="pill pill-accent">Focus: ${esc(plan.plating_focus)}</span>` : ''}
      </div>

      <!-- 2-Column Pass-First Grid -->
      <div class="grid grid-2" id="pass-dishes-grid">
        ${plan.recipes
          .map((r) => {
            const levelTone =
              r.plating_level === 'Stretch'
                ? 'pill-warn'
                : r.plating_level === 'Effortless'
                  ? 'pill-ok'
                  : 'pill-accent';
            return `
              <div class="card stack-sm" id="pass-card-${esc(r.id)}">
                <div class="row-between">
                  <span class="eyebrow">${esc(r.course)}</span>
                  <span class="pill ${levelTone}">${esc(r.plating_level)}</span>
                </div>
                <h3 class="serif" style="margin:0;font-size:20px;">${esc(r.title)}</h3>

                ${renderPresentationWidget(project, r, 'pass')}

                ${
                  r.plating.steps && r.plating.steps.length
                    ? `<div>
                        <div class="eyebrow" style="margin-bottom:4px;">Assembly Order</div>
                        <ul style="margin:0;padding-left:18px;font-size:13px;">
                          ${r.plating.steps.map((s) => `<li>${esc(s)}</li>`).join('')}
                        </ul>
                      </div>`
                    : ''
                }
                ${r.plating.tip ? `<div class="surface-warm small"><strong>${esc(r.plating.tip_title || 'Pass Tip')}:</strong> ${esc(r.plating.tip)}</div>` : ''}
              </div>
            `;
          })
          .join('')}
      </div>

      <!-- Locked Tablescape Hero & Guest Allergens Quick-Card -->
      <div class="grid grid-2">
        ${
          plan.tablescape
            ? `<div class="card stack-sm">
                <div class="row-between">
                  <span class="eyebrow">Locked Tablescape</span>
                  <span class="pill pill-ok">Light candles ${formatClockTime(plan.serve_time, plan.tablescape.candle_offset)}</span>
                </div>
                <h3 class="serif" style="margin:0;font-size:20px;">${esc(plan.tablescape.title)}</h3>
                ${
                  plan.tablescape.image_data
                    ? `<div class="sketch-frame">
                        <img src="${plan.tablescape.image_data}" alt="${esc(plan.tablescape.title)}" style="display:block;width:100%;aspect-ratio:16/11;object-fit:cover;" />
                      </div>`
                    : ''
                }
                <div class="sketch-frame">
                  ${renderTablescapeSvg(plan.tablescape.blueprint, plan.base_guests, project.vesselPalette)}
                </div>
                <div class="small muted">${esc(plan.tablescape.summary)}</div>
                ${
                  plan.tablescape.pacing_steps
                    ? `<div class="surface-alt small stack-sm">
                        ${plan.tablescape.pacing_steps
                          .map(
                            (ps) =>
                              `<div><strong class="mono">${formatClockTime(plan.serve_time, ps.offset)}</strong> · <strong>${esc(ps.label)}:</strong> ${esc(ps.text)}</div>`,
                          )
                          .join('')}
                      </div>`
                    : ''
                }
              </div>`
            : ''
        }

        <div class="card stack-sm">
          <div class="eyebrow">Guest Allergens &amp; Easy Modular Swaps</div>
          <h3 class="serif" style="margin:0;font-size:20px;">At-a-glance dietary safety card</h3>
          ${
            plan.dietary_swaps && plan.dietary_swaps.length
              ? `<div class="stack-sm">
                  ${plan.dietary_swaps
                    .map(
                      (sw) => `
                      <div class="surface-alt small">
                        <div><span class="chip-hairline">${esc(sw.allergen)}</span> <strong>${esc(sw.dishes)}</strong></div>
                        <div class="muted" style="margin-top:4px;"><strong>Easy Swap:</strong> ${esc(sw.swap)}</div>
                      </div>
                    `,
                    )
                    .join('')}
                </div>`
              : `<div class="surface-alt small muted">No major allergens detected across tonight’s ingredients.</div>`
          }
        </div>
      </div>
    </div>
  `;
}

function renderCommandTab(
  project: DinnerProjectState,
  plan: CompiledPlan,
  wakeLockActive: boolean,
): string {
  const rt = project.runtime;
  const allTasks = plan.timeline_phases.flatMap((p) =>
    p.tasks.map((t) => ({ ...t, phaseKey: p.phase_key, phaseTitle: p.title })),
  );
  const nowTask = allTasks.find((t) => !rt.checkedTasks[t.id]) || null;
  const nextAfterNow = nowTask
    ? allTasks.find((t) => !rt.checkedTasks[t.id] && t.id !== nowTask.id) || null
    : null;

  const activeContextTask: (ScheduledTask & { phaseKey: string }) | null =
    (rt.selectedTaskId && allTasks.find((t) => t.id === rt.selectedTaskId)) ||
    nowTask ||
    allTasks[allTasks.length - 1] ||
    null;

  // Identify primary NOW slot in swimlane (single badge rule!)
  let primaryNowSlotFound = false;
  let nowColIdx = -1;

  const legendSwatches: { tone: string; label: string }[] = [
    { tone: 'accent', label: 'High Heat / Service Fire' },
    { tone: 'warn', label: 'Active Prep / Watch' },
    { tone: 'ok', label: 'Calm Prep / Residual' },
    { tone: 'buffer', label: 'Built-In Buffer' },
    { tone: 'idle', label: 'Station Open' },
  ];

  const doneCount = allTasks.filter((t) => rt.checkedTasks[t.id]).length;

  return `
    <div class="stack">
      <!-- Oven & Stovetop Schedule (Shown by default on all viewports!) -->
      <div class="card stack-sm" id="schedule-card">
        <div class="row-between">
          <div class="row">
            <h2 class="editorial" style="margin:0;font-size:20px;">Oven &amp; Stovetop Schedule</h2>
            <span class="pill pill-ok">${doneCount}/${allTasks.length} steps complete</span>
          </div>
          <button type="button" class="btn btn-sm" data-action="toggle-swimlane">
            ${rt.swimlaneCollapsed ? 'Show Schedule ▾' : 'Hide Schedule ▴'}
          </button>
        </div>

        ${
          !rt.swimlaneCollapsed
            ? `
          <div class="swimlane-wrap">
            <div class="swimlane-grid" id="swimlane-grid">
              <div class="swim-hdr">Station</div>
              ${plan.swimlane.columns
                .map((col, cIdx) => {
                  const hasNowInCol =
                    nowTask &&
                    plan.swimlane.rows.some((r) => {
                      let cursor = 0;
                      for (const sl of r.slots) {
                        const match =
                          cursor === cIdx && (sl.task_ids || []).includes(nowTask.id);
                        cursor += sl.span;
                        if (match) return true;
                      }
                      return false;
                    });
                  if (hasNowInCol && nowColIdx < 0) nowColIdx = cIdx;
                  return `
                    <div class="swim-hdr ${hasNowInCol ? 'now-col' : ''}">
                      <div>${esc(col.label)}</div>
                      <div class="mono small muted">${col.offset === null ? 'D-1' : formatClockTime(plan.serve_time, col.offset)}</div>
                    </div>
                  `;
                })
                .join('')}

              ${plan.swimlane.rows
                .map((row) => {
                  const slotsHtml = row.slots
                    .map((sl) => {
                      const taskIds = sl.task_ids || [];
                      const isNowSlot =
                        !primaryNowSlotFound &&
                        Boolean(nowTask && taskIds.includes(nowTask.id));
                      if (isNowSlot) primaryNowSlotFound = true;
                      const allSlotDone =
                        taskIds.length > 0 && taskIds.every((id) => rt.checkedTasks[id]);
                      const dimmed =
                        Boolean(rt.swimlaneToneFilter) && rt.swimlaneToneFilter !== sl.tone;

                      return `
                        <button
                          type="button"
                          class="swim-slot tone-${esc(sl.tone)} ${allSlotDone ? 'done-wash' : ''} ${dimmed ? 'dimmed' : ''}"
                          style="grid-column: span ${sl.span};"
                          ${sl.target_task_id ? `data-action="focus-task" data-task="${esc(sl.target_task_id)}"` : 'disabled'}
                        >
                          ${isNowSlot ? `<span class="pill pill-accent" style="padding:1px 6px;font-size:10px;margin-right:4px;">● NOW</span>` : ''}
                          ${allSlotDone ? '✓ ' : ''}${esc(sl.text)}
                        </button>
                      `;
                    })
                    .join('');
                  return `<div class="swim-station">${esc(row.station)}</div>${slotsHtml}`;
                })
                .join('')}
            </div>
          </div>

          <!-- Foldable Color Key Footer (Collapsed by Default!) -->
          <div style="padding-top:6px;border-top:1px solid var(--border);">
            <div class="row-between">
              <button type="button" class="btn btn-sm" data-action="toggle-swimlane-legend">
                Color Key ${rt.swimlaneLegendOpen ? '▴' : '▾'}
              </button>
              ${
                rt.swimlaneToneFilter
                  ? `<button type="button" class="btn btn-sm" data-action="filter-swimlane-tone" data-tone="">Clear Highlight</button>`
                  : ''
              }
            </div>
            ${
              rt.swimlaneLegendOpen
                ? `<div class="row" style="margin-top:8px;">
                    ${legendSwatches
                      .map(
                        (sw) => `
                        <button
                          type="button"
                          class="swim-slot tone-${sw.tone}"
                          style="padding:5px 10px;"
                          data-action="filter-swimlane-tone"
                          data-tone="${rt.swimlaneToneFilter === sw.tone ? '' : sw.tone}"
                        >
                          ${esc(sw.label)}
                        </button>
                      `,
                      )
                      .join('')}
                  </div>`
                : ''
            }
          </div>
        `
            : ''
        }
      </div>

      <!-- Phase Filter Bar & Keep Screen Awake -->
      <div class="card row-between no-print" style="padding:12px 16px;">
        <div class="row">
          ${[
            ['all', 'All Phases'],
            ['day_before', 'Day-Before'],
            ['day_of_prep', 'Day-Of Prep'],
            ['table_arrival', 'Table & Arrival'],
            ['cook_plate', 'Cook & Plate'],
            ['dessert', 'Dessert'],
          ]
            .map(
              ([key, lbl]) => `
              <button
                type="button"
                class="chip-hairline ${rt.commandPhaseFilter === key ? 'active' : ''}"
                data-action="set-command-phase"
                data-phase="${key}"
              >
                ${lbl}
              </button>
            `,
            )
            .join('')}
        </div>
        <button type="button" id="btn-wake-lock" class="btn btn-sm ${wakeLockActive ? 'btn-ok' : ''}" data-action="toggle-wake-lock">
          ${wakeLockActive ? '☀ Screen Awake Active' : 'Keep Screen Awake'}
        </button>
      </div>

      <!-- Prominent NOW Action Banner -->
      ${
        nowTask
          ? `<div class="card surface-warm row-between">
              <div style="min-width:0;flex:1;">
                <div class="row">
                  <span class="pill pill-accent">● UP NOW</span>
                  <strong class="mono">${nowTask.offset !== undefined ? formatClockTime(plan.serve_time, nowTask.offset) : 'Day-Before'}</strong>
                  ${nowTask.dish ? `<span class="small muted">· ${esc(nowTask.dish)}</span>` : ''}
                </div>
                <div style="font-size:17px;font-weight:700;margin-top:4px;">${esc(nowTask.text)}</div>
                ${nextAfterNow ? `<div class="small muted" style="margin-top:2px;">Up next: ${esc(nextAfterNow.text)}</div>` : ''}
              </div>
              <div class="row">
                <button type="button" id="btn-mark-now-done" class="btn btn-accent btn-touch" data-action="mark-now-done">
                  Mark Done → Next
                </button>
                <button type="button" id="btn-undo-task" class="btn btn-touch" data-action="undo-last-task" ${rt.taskHistory.length === 0 ? 'disabled' : ''}>
                  Undo
                </button>
              </div>
            </div>`
          : `<div class="card surface-warm row-between">
              <div><strong>Every step on tonight’s timeline is complete!</strong> Enjoy the table and jot quick reflections in Debrief when ready.</div>
              <button type="button" class="btn btn-ok" data-action="set-mission-tab" data-tab="debrief">Open Debrief →</button>
            </div>`
      }

      <!-- 2-Column Mission Cockpit -->
      <div class="command-cockpit">
        <!-- Left Column: Single Chronological Timeline Stack -->
        <div class="stack">
          ${plan.timeline_phases
            .filter(
              (p) =>
                rt.commandPhaseFilter === 'all' || p.phase_key === rt.commandPhaseFilter,
            )
            .map(
              (phase) => `
              <div class="card stack-sm">
                <div class="row-between">
                  <div>
                    <h3 class="serif" style="margin:0;font-size:19px;">${esc(phase.title)}</h3>
                    <div class="small muted">${esc(phase.tag)}</div>
                  </div>
                  <span class="mono small muted">
                    ${
                      phase.when_label
                        ? esc(phase.when_label)
                        : phase.start_offset !== undefined
                          ? `${formatClockTime(plan.serve_time, phase.start_offset)} – ${formatClockTime(plan.serve_time, phase.end_offset)}`
                          : ''
                    }
                  </span>
                </div>

                <div class="stack-sm">
                  ${phase.tasks
                    .map((task) => {
                      const isChecked = Boolean(rt.checkedTasks[task.id]);
                      const isNow = nowTask?.id === task.id;
                      const isSel = activeContextTask?.id === task.id;
                      const timeStr =
                        task.offset !== undefined
                          ? formatClockTime(plan.serve_time, task.offset)
                          : task.when || 'Day-Before';

                      return `
                        <div
                          id="timeline-task-${esc(task.id)}"
                          class="task-row ${isNow ? 'now-task' : ''} ${isSel ? 'selected-task' : ''} ${task.is_buffer ? 'buffer-row' : ''} ${isChecked ? 'checked-task' : ''}"
                          data-action="select-context-task"
                          data-task="${esc(task.id)}"
                          style="cursor:pointer;"
                        >
                          <input
                            type="checkbox"
                            aria-label="Complete ${esc(task.text)}"
                            style="width:20px;height:20px;margin-top:2px;flex-shrink:0;"
                            data-action="toggle-task-done"
                            data-task="${esc(task.id)}"
                            ${isChecked ? 'checked' : ''}
                          />

                          <div style="min-width:0;flex:1;">
                            <div class="row-between">
                              <div class="row">
                                <strong class="mono">${esc(timeStr)}</strong>
                                ${task.dish ? `<span>${esc(task.dish)}</span>` : ''}
                                ${task.station ? `<span class="small muted">· ${esc(task.station)}</span>` : ''}
                                ${task.duration_minutes ? `<span class="small muted">(${task.duration_minutes}m)</span>` : ''}
                                ${isNow ? '<span class="pill pill-accent">NOW</span>' : ''}
                                ${task.critical_path ? '<span class="pill pill-danger">Critical Path</span>' : ''}
                                ${task.hands_mode === 'passive' && !task.is_buffer ? '<span class="pill pill-ok">Hands-Free</span>' : ''}
                                ${task.is_buffer ? `<span class="pill pill-ok">+${task.buffer_minutes || 10}m Buffer</span>` : ''}
                              </div>

                              ${
                                task.timer_minutes
                                  ? `<button
                                      type="button"
                                      class="btn btn-sm"
                                      data-action="start-timer"
                                      data-minutes="${task.timer_minutes}"
                                      data-label="${esc(task.timer_label || task.dish || task.text)}"
                                    >
                                      ⏱ ${task.timer_minutes}m
                                    </button>`
                                  : ''
                              }
                            </div>

                            <div style="font-weight:700;margin-top:3px;${isChecked ? 'text-decoration:line-through;' : ''}">${esc(task.text)}</div>

                            ${
                              task.substeps && task.substeps.length
                                ? `<ul style="margin:4px 0 0;padding-left:18px;font-size:13px;" class="muted">
                                    ${task.substeps.map((sb) => `<li>${esc(sb)}</li>`).join('')}
                                  </ul>`
                                : ''
                            }
                            ${task.step_buffer_note ? `<div class="small muted" style="margin-top:3px;">Cushion: ${esc(task.step_buffer_note)}</div>` : ''}
                          </div>
                        </div>
                      `;
                    })
                    .join('')}
                </div>
              </div>
            `,
            )
            .join('')}
        </div>

        <!-- Right Column: Sticky Live Context Deck & Reliable Step Timers -->
        <aside class="context-deck-sticky stack">
          ${renderContextDeckCard(project, plan, activeContextTask)}
          ${renderStepTimersCard(project)}
        </aside>
      </div>
    </div>
  `;
}

function renderContextDeckCard(
  project: DinnerProjectState,
  plan: CompiledPlan,
  activeTask: (ScheduledTask & { phaseKey: string }) | null,
): string {
  const recipe =
    (activeTask?.recipe_id &&
      plan.recipes.find((r) => r.id === activeTask.recipe_id)) ||
    (activeTask?.dish &&
      plan.recipes.find(
        (r) =>
          r.short_title.toLowerCase() === activeTask.dish?.toLowerCase() ||
          r.title.toLowerCase() === activeTask.dish?.toLowerCase(),
      )) ||
    null;

  const isServicePhase =
    activeTask?.phaseKey === 'cook_plate' || activeTask?.phaseKey === 'dessert';

  if (!recipe && plan.tablescape) {
    return `
      <div class="card stack-sm">
        <div class="eyebrow">Live Context Deck · Table &amp; Greeting</div>
        <h3 class="serif" style="margin:0;font-size:19px;">${esc(plan.tablescape.title)}</h3>
        <div class="sketch-frame">
          ${renderTablescapeSvg(plan.tablescape.blueprint, plan.base_guests, project.vesselPalette)}
        </div>
        <div class="small muted">${esc(plan.tablescape.summary)}</div>
      </div>
    `;
  }

  if (!recipe) {
    return `<div class="card small muted">Tap any timeline step on the left to inspect its plating blueprint and recipe peek.</div>`;
  }

  const url = safeUrl(recipe.source_url);
  return `
    <div class="card stack-sm">
      <div class="row-between">
        <span class="eyebrow">Live Context · ${esc(recipe.course)}</span>
        <span class="pill pill-accent">${esc(recipe.plating_level)}</span>
      </div>
      <h3 class="serif" style="margin:0;font-size:19px;">${esc(recipe.title)}</h3>

      ${renderPresentationWidget(project, recipe, 'context')}

      ${
        recipe.plating.steps && recipe.plating.steps.length
          ? `<details ${isServicePhase ? 'open' : ''}>
              <summary class="small" style="font-weight:700;cursor:pointer;padding:6px 0;">Plating Assembly (${recipe.plating.steps.length} steps)</summary>
              <ul style="margin:4px 0 0;padding-left:18px;font-size:12.5px;">
                ${recipe.plating.steps.map((s) => `<li>${esc(s)}</li>`).join('')}
              </ul>
            </details>`
          : ''
      }

      <!-- Default-Collapsed Inline Recipe Peek so Step Timers stay visible above fold! -->
      <details>
        <summary class="small" style="font-weight:700;cursor:pointer;padding:6px 0;">
          Inline Recipe Peek (${recipe.ingredients.length} items)
        </summary>
        <div class="surface-alt small stack-sm" style="margin-top:4px;">
          ${
            url
              ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" class="chip-hairline" style="text-decoration:none;width:fit-content;">Source: ${esc(recipe.source_label || 'Original')} ↗</a>`
              : `<span class="chip-hairline" style="width:fit-content;">${esc(recipe.source_label || 'House Original')}</span>`
          }
          <ul style="margin:0;padding-left:16px;">
            ${recipe.ingredients
              .map((ing) => {
                const q = formatCulinaryQuantity(ing.qty);
                return `<li>${q ? `<strong>${esc(q)}${ing.unit ? ` ${esc(ing.unit)}` : ''}</strong> ` : ''}${esc(ing.item)}</li>`;
              })
              .join('')}
          </ul>
        </div>
      </details>
    </div>
  `;
}

function renderStepTimersCard(project: DinnerProjectState): string {
  const timers = project.runtime.timers || [];
  return `
    <div class="card stack-sm" id="step-timers-card">
      <div class="row-between">
        <div class="eyebrow">Step Timers (Audio Chime)</div>
        <div class="row">
          ${[2, 5, 10, 15]
            .map(
              (m) =>
                `<button type="button" class="btn btn-sm" data-action="start-timer" data-minutes="${m}" data-label="${m}m Quick Timer">+${m}m</button>`,
            )
            .join('')}
        </div>
      </div>

      <div class="row" style="flex-wrap:nowrap;">
        <input type="number" id="input-custom-timer-min" min="1" max="240" placeholder="Custom min" style="max-width:120px;" />
        <input type="text" id="input-custom-timer-lbl" placeholder="Timer label (e.g., Rest roast)" />
        <button type="button" class="btn btn-sm btn-accent" data-action="add-custom-timer">Start</button>
      </div>

      ${
        timers.length === 0
          ? `<div class="small muted">No active timers. Tap any ⏱ button on a timeline step or quick-add above.</div>`
          : `<div class="stack-sm">
              ${timers
                .map(
                  (tm) => `
                  <div class="surface-alt row-between" style="${tm.ringing ? 'background:var(--accent-soft);border:1.5px solid var(--accent);' : ''}">
                    <div>
                      <div style="font-weight:700;font-size:13px;">${esc(tm.label)}</div>
                      <div class="mono" style="font-size:18px;font-weight:700;color:${tm.ringing ? 'var(--accent)' : 'var(--text)'};">
                        ${tm.ringing ? '🔔 DONE!' : formatTimerMMSS(tm.remainingSec)}
                      </div>
                    </div>
                    <div class="row">
                      ${
                        tm.ringing
                          ? `<button type="button" class="btn btn-sm btn-accent" data-action="dismiss-timer" data-id="${esc(tm.id)}">Dismiss</button>`
                          : `<button type="button" class="btn btn-sm" data-action="toggle-timer-pause" data-id="${esc(tm.id)}">${tm.running ? 'Pause' : 'Resume'}</button>`
                      }
                      <button type="button" class="btn btn-sm btn-danger-ghost" aria-label="Delete timer" data-action="delete-timer" data-id="${esc(tm.id)}">×</button>
                    </div>
                  </div>
                `,
                )
                .join('')}
            </div>`
      }
    </div>
  `;
}

function renderDebriefTab(
  project: DinnerProjectState,
  plan: CompiledPlan,
  report: CompilationReport,
  aiBusyLabel: string | null,
): string {
  const rt = project.runtime;
  const budget = computeBudgetRollup(plan, report, project);
  const allTasks = plan.timeline_phases.flatMap((p) => p.tasks);
  const doneTasks = allTasks.filter((t) => rt.checkedTasks[t.id]).length;
  const aiReady = hasAiStudioKey();

  const prompts = [
    'Timing & Buffer: Which step needed 5 extra minutes?',
    'Oven & Stove Quirks: Any hot spots or pan recovery notes?',
    'Guest Hits & Dietary Memory: Which dish disappeared first?',
    'Plating Wins & Tweaks: What felt effortless at the pass?',
  ];

  return `
    <div class="stack">
      <!-- After-Action Snapshot KPI Strip -->
      <div class="grid-kpis">
        <div class="kpi-card">
          <div class="eyebrow">Guests Hosted</div>
          <div class="kpi-value mono">${plan.base_guests}</div>
          <div class="small muted">Serve time ${esc(plan.serve_time)}</div>
        </div>
        <div class="kpi-card">
          <div class="eyebrow">Actual vs. Est.</div>
          <div class="kpi-value mono">${budget.hasAnyReceipts ? formatMoney(budget.spentSoFar) : '—'} / ${formatMoney(budget.estToBuy)}</div>
          <div class="small muted">${budget.hasAnyReceipts ? 'Recorded receipts' : 'No receipts entered'}</div>
        </div>
        <div class="kpi-card">
          <div class="eyebrow">Steps Completed</div>
          <div class="kpi-value mono">${doneTasks}/${allTasks.length}</div>
          <div class="small muted">Run-sheet progress</div>
        </div>
        <div class="kpi-card">
          <div class="eyebrow">Built-In Buffer</div>
          <div class="kpi-value mono">${report.total_buffer_minutes}m</div>
          <div class="small muted">${report.phase_buffer_minutes}m phase · ${report.step_buffer_minutes}m steps</div>
        </div>
      </div>

      <!-- Host Scratchpad & Debrief Notes -->
      <div class="card stack-sm">
        <div class="row-between">
          <div>
            <div class="eyebrow">Host Scratchpad &amp; Kitchen Memory</div>
            <h2 class="editorial" style="margin:2px 0 0;font-size:21px;">Jot quick after-dinner notes while they’re fresh</h2>
          </div>
          <div class="row">
            <button type="button" class="btn btn-sm" data-action="archive-to-kitchen">Save to My Kitchen Profile</button>
            <button type="button" class="btn btn-sm btn-accent" data-action="copy-debrief-notes">Copy Debrief Notes</button>
          </div>
        </div>

        <div class="row">
          ${prompts
            .map(
              (pr) =>
                `<button type="button" class="chip-hairline" data-action="insert-debrief-prompt" data-prompt="${esc(pr)}">+ ${esc(pr.split(':')[0])}</button>`,
            )
            .join('')}
        </div>

        <textarea
          id="textarea-debrief-notes"
          rows="6"
          placeholder="How did pacing feel? Which dish was the surprise favorite? Any plating or seasoning tweaks for next time?"
          data-action="edit-debrief-notes"
        >${esc(rt.debriefNotes)}</textarea>
      </div>

      <!-- Optional Free-Tier Gemini Multimodal Post-Dinner Plating Coach -->
      <div class="card surface-warm stack-sm">
        <div class="row-between">
          <div>
            <div class="row">
              <span class="eyebrow">Optional Multimodal Plating Coach</span>
              <span class="pill ${aiReady ? 'pill-ok' : 'pill-muted'}">${aiReady ? 'Free Gemini 4 Hydrogen Vision ($0)' : 'Free Google AI Studio Key Optional'}</span>
            </div>
            <h2 class="editorial" style="margin:3px 0 0;font-size:20px;">Upload plated photos from tonight for 2 Wins + 1–2 gentle Micro-Tweaks</h2>
          </div>

          <div class="row">
            <label class="btn btn-sm" style="cursor:pointer;">
              <span>+ Add Plated Photo(s)</span>
              <input type="file" accept="image/*" multiple hidden data-action="upload-debrief-photos" />
            </label>
            <button type="button" id="btn-run-debrief-coach" class="btn btn-accent btn-sm" data-action="run-debrief-coach" ${aiBusyLabel ? 'disabled' : ''}>
              ${aiBusyLabel ? esc(aiBusyLabel) : aiReady ? 'Get Gentle Plating Feedback' : 'Connect Free AI to Coach'}
            </button>
          </div>
        </div>

        ${
          rt.debriefPhotos.length > 0
            ? `<div class="row">
                ${rt.debriefPhotos
                  .map(
                    (ph, idx) => `
                    <div class="surface-alt row" style="padding:6px 10px;">
                      <img src="${ph.dataUri}" alt="${esc(ph.label)}" style="width:44px;height:44px;object-fit:cover;border-radius:6px;" />
                      <span class="small">${esc(ph.label)}</span>
                      <button type="button" class="btn btn-sm btn-danger-ghost" data-action="remove-debrief-photo" data-idx="${idx}">×</button>
                    </div>
                  `,
                  )
                  .join('')}
              </div>`
            : ''
        }

        ${
          rt.debriefCoaching
            ? `<div class="card stack-sm" style="margin-top:6px;">
                <h3 class="serif" style="margin:0;font-size:19px;">${esc(rt.debriefCoaching.headline)}</h3>
                <div class="grid grid-2">
                  <div class="surface-alt" style="background:var(--ok-soft);">
                    <div class="eyebrow" style="color:var(--ok);">What Worked Beautifully</div>
                    <ul style="margin:6px 0 0;padding-left:18px;font-size:13px;">
                      ${rt.debriefCoaching.wins.map((w) => `<li>${esc(w)}</li>`).join('')}
                    </ul>
                  </div>
                  <div class="surface-alt">
                    <div class="eyebrow">Gentle Micro-Tweaks Next Time</div>
                    <ul style="margin:6px 0 0;padding-left:18px;font-size:13px;">
                      ${rt.debriefCoaching.microTweaks.map((t) => `<li>${esc(t)}</li>`).join('')}
                    </ul>
                  </div>
                </div>
                <div class="row-between">
                  <div class="small muted">${esc(rt.debriefCoaching.encouragement)}</div>
                  <button type="button" class="btn btn-sm" data-action="save-skill-to-bank" data-skill="${esc(rt.debriefCoaching.suggestedNextSkill)}">
                    + Save "${esc(rt.debriefCoaching.suggestedNextSkill)}" to Skill Bank
                  </button>
                </div>
              </div>`
            : ''
        }
      </div>
    </div>
  `;
}
