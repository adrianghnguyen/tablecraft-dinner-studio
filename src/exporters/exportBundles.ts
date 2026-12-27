import type { CompilationReport, CompiledPlan } from '../types/plan';
import type { DinnerProjectState } from '../state/store';
import {
  renderChefSketchSvg,
  renderTablescapeSvg,
} from '../blueprints/svgRenderer';
import {
  formatClockTime,
  formatCulinaryQuantity,
  slugDash,
} from '../compiler/compileDinnerPlan';
import { computeBudgetRollup } from '../ui/stage3View';
import { esc, formatMoney } from '../ui/helpers';

export function formatShoppingListClipboard(
  plan: CompiledPlan,
  project: DinnerProjectState,
): string {
  const rt = project.runtime;
  const lines: string[] = [`# ${plan.title} — Shopping List (${plan.base_guests} guests)`, ''];

  const timingGroups: [string, string][] = [
    ['day_before', 'Buy by Day-Before'],
    ['day_of_fresh', 'Buy Fresh Day-Of'],
  ];

  for (const [key, heading] of timingGroups) {
    const bucket: string[] = [];
    for (const sec of plan.shopping) {
      for (const it of sec.items) {
        if (it.buy_timing !== key) continue;
        const inPantry =
          rt.pantryChecked[it.id] !== undefined
            ? rt.pantryChecked[it.id]
            : Boolean(it.in_pantry_default);
        if (inPantry || rt.cartChecked[it.id]) continue;
        const q = formatCulinaryQuantity(it.qty);
        const qtyPart = q ? `${q}${it.unit ? ` ${it.unit}` : ''} ` : '';
        const subPart = it.substitute ? ` (If out: ${it.substitute})` : '';
        bucket.push(`- [ ] ${qtyPart}${it.item}${it.note ? ` — ${it.note}` : ''}${subPart}`);
      }
    }
    if (bucket.length) {
      lines.push(`## ${heading}`, ...bucket, '');
    }
  }

  return lines.join('\n').trim();
}

export function buildObsidianNoteMarkdown(
  plan: CompiledPlan,
  report: CompilationReport,
  project: DinnerProjectState,
): string {
  const today = new Date().toISOString().slice(0, 10);
  const dateStr = project.dateLabel || today;
  const slug = slugDash(plan.title, 'dinner');
  const budget = computeBudgetRollup(plan, report, project);

  const exclSummary =
    [...project.dietaryRestrictions, ...project.exclusions].join(', ') || 'none';

  const selectedLooks = project.recipes
    .map((r) => {
      const p = project.platingPicks[r.id] || { level: 'Elevated', variant: 'A' };
      return `${r.course} -> ${p.level}, Variation ${p.variant}`;
    })
    .join('; ');

  return [
    '---',
    'aliases: []',
    'tags: []',
    'description: ""',
    'categories: []',
    'topics: []',
    `file-created: ${today}`,
    `file-modified: ${today}`,
    '---',
    '',
    `# Dinner - ${dateStr} ${plan.title}`,
    '',
    `Part of [[dinner hosting|Dinner Hosting]] - [[dinner-${dateStr}-${slug}.html|Interactive Planner]]`,
    '',
    '## Snapshot',
    `- Date & Serve Time: ${dateStr} at ${plan.serve_time}`,
    `- Guests: ${plan.base_guests} (including host) - dietary notes & exclusions: ${exclSummary}`,
    `- Serving Format: ${plan.serving_format}`,
    `- Budget Target: ${plan.budget_target}${plan.budget_target_sub ? ` (${plan.budget_target_sub})` : ''}`,
    `- Built-In Dinner-Night Buffer: ${report.total_buffer_minutes}m slack (${report.phase_buffer_minutes}m phase, ${report.step_buffer_minutes}m steps)`,
    `- Optional Plating Focus: ${plan.plating_focus || 'none'}`,
    '',
    '## Menu',
    ...plan.recipes.map(
      (r) =>
        `- ${r.course}: ${r.title} (${r.source_label || 'House Original'}${r.fixed_batch ? ' - fixed batch' : ''})`,
    ),
    '',
    '## Locked Target Looks & Tablescape',
    `- Tablescape Direction: ${plan.tablescape?.title || 'Warm Bistro Candlelight'}`,
    `- Selected Looks: ${selectedLooks}`,
    '',
    '---',
    '',
    '## Post-Dinner Debrief & Plating Notes',
    `- Actual Spend: ${budget.hasAnyReceipts ? formatMoney(budget.spentSoFar) : '-'}`,
    `- Notes: ${project.runtime.debriefNotes || '-'}`,
    ...(project.runtime.debriefCoaching
      ? [
          '- Plating Critique:',
          ...project.runtime.debriefCoaching.wins.map((w) => `  - Win: ${w}`),
          ...project.runtime.debriefCoaching.microTweaks.map((t) => `  - Micro-Tweak: ${t}`),
        ]
      : []),
    '',
  ].join('\n');
}

/**
 * Generates a 100% self-contained, single-file offline HTML Kitchen Mission Center
 * with inline CSS, pre-rendered SVG blueprints, shopping check-offs, and interactive JS tabs/timers.
 */
export function buildStandaloneKitchenHtml(
  plan: CompiledPlan,
  report: CompilationReport,
  project: DinnerProjectState,
): string {
  const budget = computeBudgetRollup(plan, report, project);
  const safePlanJson = JSON.stringify({
    id: plan.id,
    title: plan.title,
    serve_time: plan.serve_time,
    timers: plan.timers,
  })
    .replace(/<\//g, '<\\/')
    .replace(new RegExp('<' + '!--', 'g'), '<\\!--');

  const recipesHtml = plan.recipes
    .map((r) => {
      const ings = r.ingredients
        .map((i) => {
          const q = formatCulinaryQuantity(i.qty);
          return `<li>${q ? `<strong>${esc(q)}${i.unit ? ` ${esc(i.unit)}` : ''}</strong> ` : ''}${esc(i.item)}${i.note ? ` <span class="muted">(${esc(i.note)})</span>` : ''}</li>`;
        })
        .join('');
      const steps = r.steps
        .map((st) =>
          typeof st === 'string'
            ? `<li>${esc(st)}</li>`
            : `<li><strong>${esc(st.title)}:</strong> ${st.bullets.map((b) => esc(b)).join(' ')}</li>`,
        )
        .join('');
      return `
        <div class="card">
          <div class="eyebrow">${esc(r.course)} · ${esc(r.plating_level)} · ${esc(r.time_label)}</div>
          <h2>${esc(r.title)}</h2>
          <div class="two-col">
            <div>
              <h3>Ingredients</h3>
              <ul>${ings}</ul>
            </div>
            <div>
              <h3>Method</h3>
              <ol>${steps}</ol>
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  const platingHtml = plan.recipes
    .map(
      (r) => `
      <div class="card">
        <div class="eyebrow">${esc(r.course)} · ${esc(r.plating_level)}</div>
        <h3>${esc(r.title)}</h3>
        <div class="svg-box">
          ${
            r.plating.image_data
              ? `<img src="${r.plating.image_data}" alt="${esc(r.title)}" style="width:100%;display:block;border-radius:8px;" />`
              : renderChefSketchSvg(r.plating.sketch_diagram, r.title, null, r.id, project.vesselPalette)
          }
        </div>
        ${r.plating.vessel ? `<p class="small"><strong>Vessel:</strong> ${esc(r.plating.vessel)}</p>` : ''}
        ${r.plating.tools ? `<p class="small"><strong>Tools:</strong> ${esc(r.plating.tools)}</p>` : ''}
        <ul>${(r.plating.steps || []).map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
      </div>
    `,
    )
    .join('');

  const shoppingHtml = plan.shopping
    .map(
      (sec) => `
      <div class="card">
        <h3>${esc(sec.aisle)}</h3>
        ${sec.items
          .map((it) => {
            const q = formatCulinaryQuantity(it.qty);
            return `<label class="chk-row"><input type="checkbox" data-persist="shop_${esc(it.id)}" ${it.in_pantry_default ? 'checked' : ''} /> <span>${q ? `<strong>${esc(q)}${it.unit ? ` ${esc(it.unit)}` : ''}</strong> ` : ''}${esc(it.item)}${it.note ? ` <em class="muted">(${esc(it.note)})</em>` : ''}${it.substitute ? ` <span class="muted">· If out: ${esc(it.substitute)}</span>` : ''}</span></label>`;
          })
          .join('')}
      </div>
    `,
    )
    .join('');

  const timelineHtml = plan.timeline_phases
    .map(
      (ph) => `
      <div class="card">
        <div class="eyebrow">${esc(ph.tag)}</div>
        <h3>${esc(ph.title)}</h3>
        ${ph.tasks
          .map((t) => {
            const clock =
              t.offset !== undefined
                ? formatClockTime(plan.serve_time, t.offset)
                : t.when || 'Day-Before';
            return `
              <label class="chk-row ${t.is_buffer ? 'buf' : ''}">
                <input type="checkbox" data-persist="task_${esc(t.id)}" />
                <span>
                  <strong class="mono">${esc(clock)}</strong>
                  ${t.dish ? ` · <em>${esc(t.dish)}</em>` : ''} —
                  <strong>${esc(t.text)}</strong>
                  ${t.substeps?.length ? `<br/><span class="muted small">${t.substeps.map((s) => esc(s)).join(' · ')}</span>` : ''}
                </span>
              </label>
            `;
          })
          .join('')}
      </div>
    `,
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(plan.title)} — Offline Kitchen Mission Center</title>
  <style>
    :root { --bg:#FAF6F0; --surface:#FFFFFF; --border:#E4D7C5; --text:#28201A; --muted:#65564A; --accent:#A44528; --ok:#266344; }
    * { box-sizing:border-box; }
    body { margin:0; padding:18px 14px 60px; background:var(--bg); color:var(--text); font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif; font-size:14px; line-height:1.5; }
    .wrap { max-width:1040px; margin:0 auto; }
    h1, h2, h3 { font-family:Georgia,serif; font-weight:600; margin:4px 0 8px; }
    .eyebrow { font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.05em; color:var(--muted); }
    .muted { color:var(--muted); }
    .small { font-size:12px; }
    .mono { font-family:ui-monospace,monospace; }
    .tabs { display:flex; gap:6px; overflow-x:auto; background:var(--surface); padding:6px; border:1px solid var(--border); border-radius:12px; margin:14px 0; }
    .tab-btn { border:none; background:transparent; padding:9px 14px; border-radius:8px; font-weight:600; cursor:pointer; white-space:nowrap; }
    .tab-btn.active { background:var(--accent); color:#FFF; }
    .card { background:var(--surface); border:1px solid var(--border); border-radius:14px; padding:16px; margin-bottom:14px; }
    .grid-2, .two-col { display:grid; grid-template-columns:repeat(auto-fit, minmax(280px, 1fr)); gap:14px; }
    .svg-box { border:1px solid var(--border); border-radius:10px; overflow:hidden; background:#FBF6EC; margin:8px 0; }
    .svg-box svg { display:block; width:100%; height:auto; }
    .chk-row { display:flex; gap:10px; align-items:flex-start; padding:8px 6px; border-bottom:1px solid var(--border); cursor:pointer; }
    .chk-row.buf { background:#E3F1E9; border-radius:8px; border:1px dashed var(--ok); margin:4px 0; }
    [hidden] { display:none !important; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="eyebrow">Tablecraft · Standalone Offline Kitchen Planner</div>
    <h1>${esc(plan.title)}</h1>
    <div class="muted">${esc(plan.date_label)} · ${plan.base_guests} guests · Serve ${esc(plan.serve_time)} · ${report.total_buffer_minutes}m built-in buffer · Est. Buy ${formatMoney(budget.estToBuy)}</div>

    <nav class="tabs" role="tablist">
      <button class="tab-btn active" data-tab="command">1. Timeline &amp; Service</button>
      <button class="tab-btn" data-tab="shop">2. Shopping List</button>
      <button class="tab-btn" data-tab="recipes">3. Scaled Recipes</button>
      <button class="tab-btn" data-tab="plating">4. Plating &amp; Table</button>
      <button class="tab-btn" data-tab="debrief">5. Debrief Scratchpad</button>
    </nav>

    <section id="panel-command">${timelineHtml}</section>
    <section id="panel-shop" hidden>${shoppingHtml}</section>
    <section id="panel-recipes" hidden>${recipesHtml}</section>
    <section id="panel-plating" hidden>
      ${plan.tablescape ? `<div class="card"><div class="eyebrow">Locked Tablescape</div><h3>${esc(plan.tablescape.title)}</h3>${plan.tablescape.image_data ? `<div class="svg-box"><img src="${plan.tablescape.image_data}" alt="${esc(plan.tablescape.title)}" style="width:100%;display:block;" /></div>` : ''}<div class="svg-box">${renderTablescapeSvg(plan.tablescape.blueprint, plan.base_guests, project.vesselPalette)}</div><p class="small muted">${esc(plan.tablescape.summary)}</p></div>` : ''}
      <div class="grid-2">${platingHtml}</div>
    </section>
    <section id="panel-debrief" hidden>
      <div class="card">
        <h3>Post-Dinner Scratchpad</h3>
        <textarea id="offline-notes" rows="7" style="width:100%;padding:10px;border-radius:8px;border:1px solid var(--border);font:inherit;" placeholder="Timing wins, guest favorites, and tweaks for next time...">${esc(project.runtime.debriefNotes)}</textarea>
      </div>
    </section>
  </div>
  <script>
    const META = ${safePlanJson};
    const KEY = 'tc_offline_' + META.id;
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {}
    document.querySelectorAll('[data-persist]').forEach(cb => {
      const k = cb.getAttribute('data-persist');
      if (saved[k] !== undefined) cb.checked = Boolean(saved[k]);
      cb.addEventListener('change', () => {
        saved[k] = cb.checked;
        try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) {}
      });
    });
    const notesEl = document.getElementById('offline-notes');
    if (notesEl) {
      if (saved.__notes) notesEl.value = saved.__notes;
      notesEl.addEventListener('input', () => {
        saved.__notes = notesEl.value;
        try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) {}
      });
    }
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-tab');
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b === btn));
        ['command','shop','recipes','plating','debrief'].forEach(id => {
          const el = document.getElementById('panel-' + id);
          if (el) el.hidden = id !== target;
        });
      });
    });
  </script>
</body>
</html>`;
}

export function triggerBrowserDownload(
  filename: string,
  content: string,
  mimeType = 'text/plain;charset=utf-8',
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
