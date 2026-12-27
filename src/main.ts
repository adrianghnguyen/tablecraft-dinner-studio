import './styles/index.css';
import type {
  CourseSlot,
  PlatingLevel,
  VariationKey,
  VesselPaletteKey,
} from './types/plan';
import {
  type DinnerProjectState,
  type MissionTabId,
  type Stage1Step,
  type StudioStage,
  buildDinnerSpecFromProject,
  createDefaultRuntime,
  createProjectFromPreset,
  getProjectTablescapeOptions,
  loadActiveProject,
  loadImportedLibrary,
  loadKitchenProfile,
  loadProjectById,
  loadSavedProjectsMeta,
  replaceCourseRecipe,
  saveActiveProject,
  saveImportedLibrary,
  saveKitchenProfile,
} from './state/store';
import { compileDinnerPlan, slugDash } from './compiler/compileDinnerPlan';
import { getCatalogDishById } from './catalog/curatedMenus';
import {
  VESSEL_THEMES,
  buildDefaultDishMatrix,
  renderChefSketchSvg,
} from './blueprints/svgRenderer';
import {
  convertImportedToRecipeSpec,
  importCopyMeThatFile,
  parsePastedRecipeText,
} from './importers/recipeImporters';
import { analyzeFreeTextLocally } from './intake/analyzeFreeText';
import {
  type FreeTierTextModel,
  type KeyPersistenceScope,
  adaptDishWithGemini,
  auditMenuWithDecisionsApi,
  coachPostDinnerDebriefWithGemini,
  extractRecipeWithGemini,
  forgetAiStudioKey,
  formatFriendlyGeminiError,
  generateCustomPlatingMatrixWithGemini,
  generateMenuWithGemini,
  hasAiStudioKey,
  proposeMenusOffline,
  proposeMenusWithGemini,
  saveAiStudioKey,
  scorePlatingPhotoWithDecisions,
  setPreferredFreeModel,
  verifyFreeTierConnection,
} from './ai/geminiFreeTier';
import {
  populateAllStage2Visuals,
  populateDishTierVisuals,
  populateTablescapeVisuals,
} from './ai/visualPlatingEngine';
import {
  deleteVisualAsset,
  dishVisualKey,
  getVisualAsset,
  hasAnyProjectVisuals,
  hydrateVisualStore,
  tablescapeVisualKey,
} from './state/visualStore';
import { renderStage1View } from './ui/stage1View';
import { renderStage2View } from './ui/stage2View';
import { computeBudgetRollup, renderStage3View } from './ui/stage3View';
import { type ActiveModalType, renderActiveModal } from './ui/modals';
import {
  buildObsidianNoteMarkdown,
  buildStandaloneKitchenHtml,
  formatShoppingListClipboard,
  triggerBrowserDownload,
} from './exporters/exportBundles';
import {
  esc,
  formatTimerMMSS,
  playKitchenThreeChime,
  readImageFileCompressed,
  unlockKitchenAudio,
} from './ui/helpers';

let project: DinnerProjectState = loadActiveProject();
let kitchen = loadKitchenProfile();
let importedLibrary = loadImportedLibrary();
const expandedRecipeIds = new Set<string>();

let activeModal: ActiveModalType = null;
let importCourse: CourseSlot = 'Star Main';
let importTab: 'cmt' | 'text' | 'url' | 'photo' = 'text';
let importAsAnchor = false;
let librarySearch = '';
let zoomSvgHtml = '';
let zoomTitle = '';
let aiStatusMessage = '';
let aiBusyLabel: string | null = null;
let toastText: string | null = null;
let toastTimer: number | null = null;
let wakeLockSentinel: WakeLockSentinel | null = null;

function showToast(msg: string): void {
  toastText = msg;
  if (toastTimer) window.clearTimeout(toastTimer);
  renderApp();
  toastTimer = window.setTimeout(() => {
    toastText = null;
    renderApp();
  }, 3800);
}

function applyTheme(): void {
  document.documentElement.setAttribute('data-theme', project.theme || 'light');
}

function getCompiledState() {
  const spec = buildDinnerSpecFromProject(project);
  return compileDinnerPlan(spec);
}

function renderGlobalTimerBar(): string {
  const activeTimers = (project.runtime.timers || []).filter(
    (t) => t.running || t.ringing,
  );
  if (!activeTimers.length) return '';
  const ringing = activeTimers.find((t) => t.ringing);
  const featured = ringing || activeTimers[0];

  return `
    <div class="global-timer-bar ${ringing ? 'ringing' : ''}" id="global-timer-bar" role="status" aria-live="polite">
      <span class="mono" style="font-weight:700;">
        ${ringing ? `🔔 ${esc(ringing.label)} DONE!` : `⏱ ${esc(featured.label)}: ${formatTimerMMSS(featured.remainingSec)}`}
      </span>
      ${
        activeTimers.length > 1
          ? `<span class="small" style="opacity:0.86;">(+${activeTimers.length - 1} more)</span>`
          : ''
      }
      ${
        ringing
          ? `<button type="button" class="btn btn-sm" data-action="dismiss-timer" data-id="${esc(ringing.id)}">Dismiss</button>`
          : `<button type="button" class="btn btn-sm" data-action="jump-to-timers">Timers</button>`
      }
    </div>
  `;
}

export function renderApp(): void {
  applyTheme();
  const root = document.getElementById('app');
  if (!root) return;

  const { plan, report } = getCompiledState();
  const aiConnected = hasAiStudioKey();

  const navHtml = `
    <header class="top-nav">
      <div class="top-nav-inner">
        <div class="brand-lockup">
          <div class="brand-mark" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="9" stroke="var(--accent)" stroke-width="2"/>
              <circle cx="10.5" cy="11" r="3" fill="var(--accent)"/>
              <circle cx="15.5" cy="14" r="1.8" fill="var(--ok)"/>
            </svg>
          </div>
          <div>
            <span class="brand-name">Tablecraft</span>
            <span class="brand-sub">Solo-Chef Hosting Studio · Free Tier</span>
          </div>
        </div>

        <nav class="stage-stepper" aria-label="Hosting workflow stages">
          <button type="button" id="nav-stage-1" class="stage-step-btn ${project.stage === 1 ? 'active' : ''}" data-action="go-stage" data-stage="1">
            <span class="step-num">1</span>
            <span>Menu &amp; Kitchen</span>
          </button>
          <button type="button" id="nav-stage-2" class="stage-step-btn ${project.stage === 2 ? 'active' : ''}" data-action="go-stage" data-stage="2">
            <span class="step-num">2</span>
            <span>Plating &amp; Table</span>
          </button>
          <button type="button" id="nav-stage-3" class="stage-step-btn ${project.stage === 3 ? 'active' : ''}" data-action="go-stage" data-stage="3">
            <span class="step-num">3</span>
            <span>Mission Center</span>
          </button>
        </nav>

        <div class="nav-actions">
          <button type="button" id="btn-nav-ai-status" class="btn btn-sm ${aiConnected ? 'btn-ok' : ''}" data-action="open-ai-modal">
            ${aiConnected ? '✦ Free Gemini Active' : '✦ Free Gemini ($0 · Optional)'}
          </button>
          <button type="button" id="btn-nav-my-dinners" class="btn btn-sm" data-action="open-kitchen-modal">
            My Dinners &amp; Kitchen
          </button>
          <button type="button" id="btn-theme-toggle" class="btn btn-sm" data-action="toggle-theme" aria-label="Toggle light or dark mode">
            ${project.theme === 'dark' ? '☀ Light' : '☾ Dark'}
          </button>
        </div>
      </div>
    </header>
  `;

  let mainHtml = '';
  if (project.stage === 1) {
    mainHtml = renderStage1View({
      project,
      previewPlan: plan,
      previewReport: report,
      importedLibrary,
      expandedRecipeIds,
      aiBusyLabel,
    });
  } else if (project.stage === 2) {
    mainHtml = renderStage2View({
      project,
      aiBusyLabel,
    });
  } else {
    mainHtml = renderStage3View({
      project,
      plan,
      report,
      wakeLockActive: Boolean(wakeLockSentinel),
      aiBusyLabel,
    });
  }

  const modalHtml = renderActiveModal({
    modal: activeModal,
    project,
    kitchen,
    savedProjects: loadSavedProjectsMeta(),
    importedLibrary,
    importCourse,
    importTab,
    librarySearch,
    zoomSvgHtml,
    zoomTitle,
    aiStatusMessage,
    aiBusyLabel,
  });

  const toastHtml = toastText
    ? `<div class="toast-banner" role="status" aria-live="polite">${esc(toastText)}</div>`
    : '';

  root.innerHTML = `
    <div class="app-shell">
      ${navHtml}
      <main id="main-content">${mainHtml}</main>
    </div>
    ${renderGlobalTimerBar()}
    ${modalHtml}
    ${toastHtml}
  `;
}

function persistAndRender(): void {
  saveActiveProject(project);
  renderApp();
}

async function handleToggleWakeLock(): Promise<void> {
  try {
    if (wakeLockSentinel) {
      await wakeLockSentinel.release();
      wakeLockSentinel = null;
      showToast('Screen wake lock turned off.');
      return;
    }
    if ('wakeLock' in navigator) {
      wakeLockSentinel = await navigator.wakeLock.request('screen');
      wakeLockSentinel.addEventListener('release', () => {
        wakeLockSentinel = null;
        renderApp();
      });
      showToast('Screen will stay awake at the stove.');
    } else {
      showToast('Keep Screen Awake is not supported in this browser.');
    }
  } catch {
    showToast('Could not activate screen wake lock.');
  }
  renderApp();
}

function addTimer(label: string, minutes: number): void {
  unlockKitchenAudio();
  const mins = Math.max(1, Math.min(360, Math.round(minutes)));
  project.runtime.timers.unshift({
    id: `tm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    label: label || `${mins}m Timer`,
    durationSec: mins * 60,
    remainingSec: mins * 60,
    running: true,
    ringing: false,
    lastTickMs: Date.now(),
  });
  persistAndRender();
}

function setupTimerInterval(): void {
  let chimeRepeatTick = 0;
  window.setInterval(() => {
    const timers = project.runtime.timers || [];
    if (!timers.some((t) => t.running || t.ringing)) return;

    const now = Date.now();
    let changed = false;
    let shouldChime = false;

    for (const tm of timers) {
      if (tm.running) {
        const elapsed = Math.max(1, Math.round((now - tm.lastTickMs) / 1000));
        tm.lastTickMs = now;
        tm.remainingSec = Math.max(0, tm.remainingSec - elapsed);
        changed = true;
        if (tm.remainingSec === 0) {
          tm.running = false;
          tm.ringing = true;
          shouldChime = true;
        }
      }
    }

    if (timers.some((t) => t.ringing)) {
      chimeRepeatTick = (chimeRepeatTick + 1) % 4;
      if (chimeRepeatTick === 0) shouldChime = true;
    } else {
      chimeRepeatTick = 0;
    }

    if (shouldChime) playKitchenThreeChime();
    if (changed) {
      // Avoid stealing focus while user types inside an input or textarea
      const activeEl = document.activeElement;
      const isTyping =
        activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.tagName === 'SELECT');
      saveActiveProject(project);
      if (!isTyping) renderApp();
    }
  }, 1000);
}

async function runStage2VisualHydration(opts: {
  preferWebPhotosOnly?: boolean;
  forceRefresh?: boolean;
} = {}): Promise<void> {
  if (aiBusyLabel) return;
  aiBusyLabel = opts.preferWebPhotosOnly
    ? 'Loading real culinary photos...'
    : hasAiStudioKey()
      ? 'Generating distinct A / B / C plating photos...'
      : 'Loading distinct culinary plating photos...';
  renderApp();
  try {
    const res = await populateAllStage2Visuals({
      projectId: project.id,
      recipes: project.recipes,
      activeLevels: project.activeMatrixTab,
      tablescapeOptions: getProjectTablescapeOptions(project),
      guests: project.guests,
      vesselPalette: project.vesselPalette,
      exclusions: project.exclusions,
      styleHints: project.platingStyleHints,
      themeContext: `${project.title}${project.subtitle ? ` — ${project.subtitle}` : ''}`,
      preferWebPhotosOnly: opts.preferWebPhotosOnly,
      forceRefresh: opts.forceRefresh,
      onProgress: (status) => {
        aiBusyLabel = status;
        renderApp();
      },
    });
    const total = res.generatedCount + res.webPhotoCount;
    if (total > 0) {
      showToast(
        res.generatedCount > 0
          ? `Loaded ${res.generatedCount} AI plating visuals${res.webPhotoCount ? ` + ${res.webPhotoCount} real photos` : ''}!`
          : `Loaded ${res.webPhotoCount} distinct culinary plating photos!`,
      );
    }
  } catch (err) {
    showToast(formatFriendlyGeminiError(err));
  } finally {
    aiBusyLabel = null;
    renderApp();
  }
}

async function runFreeTextBreakdownAndPropose(opts: {
  feedbackNote?: string;
  explicitPrompt?: string;
} = {}): Promise<void> {
  const box = document.getElementById('input-ai-menu-craving') as HTMLTextAreaElement | null;
  const searchChk = document.getElementById('chk-ai-web-search') as HTMLInputElement | null;
  const rawInput = (
    opts.explicitPrompt !== undefined
      ? opts.explicitPrompt
      : (box?.value ?? project.cravingPrompt ?? '')
  ).trim();
  const prompt = rawInput || 'Not sure what to cook — help me design a calm 5-course dinner';
  project.cravingPrompt = rawInput;

  const { breakdown, parsedAnchorRecipe } = analyzeFreeTextLocally(prompt, project.anchorRecipe);
  project.intakeBreakdown = breakdown;

  let logisticsChanged = false;
  if (breakdown.extracted_guests) {
    project.guests = breakdown.extracted_guests;
    logisticsChanged = true;
  }
  if (breakdown.extracted_serve_time) {
    project.serveTime = breakdown.extracted_serve_time;
    logisticsChanged = true;
  }
  if (breakdown.extracted_budget_max) {
    project.budgetMax = breakdown.extracted_budget_max;
    if (project.budgetMin > project.budgetMax - 10) {
      project.budgetMin = Math.max(15, project.budgetMax - 25);
    }
    logisticsChanged = true;
  }
  for (const diet of breakdown.extracted_dietary) {
    if (!project.dietaryRestrictions.includes(diet)) {
      project.dietaryRestrictions.push(diet);
      logisticsChanged = true;
    }
  }
  for (const ex of breakdown.extracted_exclusions) {
    if (!project.exclusions.some((cur) => cur.toLowerCase() === ex.toLowerCase())) {
      project.exclusions.push(ex);
      logisticsChanged = true;
    }
  }
  if (parsedAnchorRecipe) {
    project.anchorRecipe = structuredClone(parsedAnchorRecipe);
    logisticsChanged = true;
  }
  if (logisticsChanged) {
    project.menuDecisionAudit = null;
  }

  // If the user pasted a recipe URL and AI key is connected with no anchor yet, extract & pin it first
  if (breakdown.detected_url && hasAiStudioKey() && !project.anchorRecipe) {
    aiBusyLabel = 'Extracting recipe link as your anchor dish...';
    renderApp();
    try {
      const { recipe } = await extractRecipeWithGemini({
        course: 'Star Main',
        url: breakdown.detected_url,
        exclusions: project.exclusions,
      });
      project.anchorRecipe = structuredClone(recipe);
      project.intakeBreakdown = analyzeFreeTextLocally(prompt, project.anchorRecipe).breakdown;
    } catch (err) {
      showToast(formatFriendlyGeminiError(err));
    }
  }

  if (!hasAiStudioKey()) {
    project.menuProposals = proposeMenusOffline({
      prompt,
      dietaryRestrictions: project.dietaryRestrictions,
      exclusions: project.exclusions,
      breakdown: project.intakeBreakdown,
      anchorRecipe: project.anchorRecipe,
      vesselPalette: project.vesselPalette,
    });
    project.selectedProposalId = undefined;
    aiBusyLabel = null;
    saveActiveProject(project);
    showToast(
      project.anchorRecipe
        ? `Pinned "${project.anchorRecipe.title}" verbatim and proposed 3 themes!`
        : `Broke down brief (${project.intakeBreakdown.mode_label}) & proposed 3 themes!`,
    );
    return;
  }

  aiBusyLabel = project.anchorRecipe
    ? `Designing 3 themes around "${project.anchorRecipe.short_title || project.anchorRecipe.title}"...`
    : 'Breaking down brief & proposing 3 themes...';
  renderApp();
  try {
    const res = await proposeMenusWithGemini({
      prompt,
      guests: project.guests,
      dietaryRestrictions: project.dietaryRestrictions,
      exclusions: project.exclusions,
      breakdown: project.intakeBreakdown,
      anchorRecipe: project.anchorRecipe,
      feedbackNote: opts.feedbackNote,
      vesselPalette: project.vesselPalette,
      useWebSearch: Boolean(searchChk?.checked),
    });
    project.menuProposals = res.proposals;
    project.selectedProposalId = undefined;
    saveActiveProject(project);
    showToast(
      project.anchorRecipe
        ? `Built ${res.proposals.length} themes keeping "${project.anchorRecipe.title}" verbatim (${res.modelUsed})!`
        : `Proposed ${res.proposals.length} themes via ${res.modelUsed}!`,
    );
  } catch (err) {
    showToast(formatFriendlyGeminiError(err));
  } finally {
    aiBusyLabel = null;
    renderApp();
  }
}

async function handleActionClick(target: HTMLElement, ev: Event): Promise<void> {
  const action = target.dataset.action;
  if (!action) return;

  switch (action) {
    case 'toggle-theme': {
      project.theme = project.theme === 'dark' ? 'light' : 'dark';
      persistAndRender();
      break;
    }
    case 'go-stage': {
      const st = Number(target.dataset.stage) as StudioStage;
      if (st === 1 || st === 2 || st === 3) {
        project.stage = st;
        persistAndRender();
        if (!navigator.userAgent.includes('jsdom')) {
          try {
            window.scrollTo(0, 0);
            document.documentElement.scrollTop = 0;
          } catch {
            // ignore in headless test environments
          }
          if (
            st === 2 &&
            !hasAnyProjectVisuals(
              project.id,
              project.recipes.map((r) => r.id),
            )
          ) {
            void runStage2VisualHydration();
          }
        }
      }
      break;
    }
    case 'set-s1-step': {
      const step = target.dataset.step as Stage1Step;
      if (step === '1A' || step === '1B' || step === '1C') {
        project.stage1Step = step;
        persistAndRender();
        if (!navigator.userAgent.includes('jsdom')) {
          try {
            window.scrollTo(0, 0);
            document.documentElement.scrollTop = 0;
          } catch {
            // ignore in headless test environments
          }
        }
      }
      break;
    }
    case 'adjust-guests': {
      const delta = Number(target.dataset.delta || 0);
      project.guests = Math.max(1, Math.min(20, project.guests + delta));
      persistAndRender();
      break;
    }
    case 'clear-dietary': {
      project.dietaryRestrictions = [];
      project.menuDecisionAudit = null;
      persistAndRender();
      break;
    }
    case 'toggle-dietary': {
      const diet = target.dataset.diet || '';
      if (!diet) break;
      if (project.dietaryRestrictions.includes(diet)) {
        project.dietaryRestrictions = project.dietaryRestrictions.filter((d) => d !== diet);
      } else {
        project.dietaryRestrictions.push(diet);
      }
      project.menuDecisionAudit = null;
      persistAndRender();
      break;
    }
    case 'add-exclusion': {
      const inp = document.getElementById('input-hard-exclusion') as HTMLInputElement | null;
      const val = (inp?.value || '').trim();
      if (val && !project.exclusions.includes(val)) {
        project.exclusions.push(val);
        project.menuDecisionAudit = null;
        persistAndRender();
      }
      break;
    }
    case 'remove-exclusion': {
      const idx = Number(target.dataset.idx);
      if (Number.isFinite(idx)) {
        project.exclusions.splice(idx, 1);
        project.menuDecisionAudit = null;
        persistAndRender();
      }
      break;
    }
    case 'pick-preset': {
      const presetId = target.dataset.preset || '';
      const preservedGuests = project.guests;
      const preservedDiet = [...project.dietaryRestrictions];
      const preservedExcl = [...project.exclusions];
      const preservedTheme = project.theme;
      project = createProjectFromPreset(presetId, kitchen);
      project.guests = preservedGuests;
      project.dietaryRestrictions = preservedDiet;
      project.exclusions = preservedExcl;
      project.theme = preservedTheme;
      project.stage1Step = '1B';
      showToast(`Loaded "${project.title}" — customize any course below!`);
      saveActiveProject(project);
      break;
    }
    case 'toggle-recipe-drawer': {
      const rid = target.dataset.id || '';
      if (expandedRecipeIds.has(rid)) expandedRecipeIds.delete(rid);
      else expandedRecipeIds.add(rid);
      renderApp();
      break;
    }
    case 'toggle-fixed-batch': {
      const rid = target.dataset.id || '';
      const rec = project.recipes.find((r) => r.id === rid);
      if (rec) {
        rec.fixed_batch = !rec.fixed_batch;
        persistAndRender();
      }
      break;
    }
    case 'remove-course': {
      const rid = target.dataset.id || '';
      if (project.recipes.length > 1) {
        project.recipes = project.recipes.filter((r) => r.id !== rid);
        persistAndRender();
      }
      break;
    }
    case 'clear-missing-gear': {
      project.missingGearNames = [];
      persistAndRender();
      break;
    }
    case 'toggle-missing-gear': {
      const gear = target.dataset.gear || '';
      if (!gear) break;
      const exists = project.missingGearNames.some(
        (g) => g.toLowerCase() === gear.toLowerCase(),
      );
      project.missingGearNames = exists
        ? project.missingGearNames.filter((g) => g.toLowerCase() !== gear.toLowerCase())
        : [...project.missingGearNames, gear];
      persistAndRender();
      break;
    }
    case 'pick-vessel-palette': {
      const pal = target.dataset.palette as VesselPaletteKey;
      if (pal && VESSEL_THEMES[pal]) {
        project.vesselPalette = pal;
        kitchen.vessel_colors = [pal];
        saveKitchenProfile(kitchen);
        persistAndRender();
      }
      break;
    }

    // ================= STAGE 2 ACTIONS =================
    case 'pick-tablescape': {
      const key = target.dataset.key as VariationKey;
      if (key === 'A' || key === 'B' || key === 'C') {
        project.tablescapeKey = key;
        persistAndRender();
      }
      break;
    }
    case 'set-matrix-level': {
      const dishId = target.dataset.dish || '';
      const level = target.dataset.level as PlatingLevel;
      if (dishId && level) {
        project.activeMatrixTab[dishId] = level;
        persistAndRender();
        const rec = project.recipes.find((r) => r.id === dishId);
        const alreadyLoaded = (['A', 'B', 'C'] as const).some((v) =>
          Boolean(getVisualAsset(dishVisualKey(project.id, dishId, level, v))),
        );
        if (rec && !alreadyLoaded && !aiBusyLabel && !navigator.userAgent.includes('jsdom')) {
          aiBusyLabel = `Loading ${level} A / B / C visuals for ${rec.short_title || rec.title}...`;
          renderApp();
          try {
            await populateDishTierVisuals({
              projectId: project.id,
              recipe: rec,
              level,
              vesselPalette: project.vesselPalette,
              exclusions: project.exclusions,
              styleHint: project.platingStyleHints?.[dishId],
            });
          } finally {
            aiBusyLabel = null;
            renderApp();
          }
        }
      }
      break;
    }
    case 'toggle-stage2-card-view': {
      ev.stopPropagation();
      const cardKey = target.dataset.card || '';
      if (cardKey) {
        if (!project.runtime.stage2CardViewMode) {
          project.runtime.stage2CardViewMode = {};
        }
        const cur = project.runtime.stage2CardViewMode[cardKey] || 'photo';
        project.runtime.stage2CardViewMode[cardKey] = cur === 'photo' ? 'map' : 'photo';
        persistAndRender();
      }
      break;
    }
    case 'populate-all-visuals': {
      if (!hasAiStudioKey()) {
        activeModal = 'ai_setup';
        renderApp();
        break;
      }
      await runStage2VisualHydration({ forceRefresh: true });
      break;
    }
    case 'populate-web-visuals': {
      await runStage2VisualHydration({ preferWebPhotosOnly: true, forceRefresh: true });
      break;
    }
    case 'populate-tablescape-visuals': {
      if (aiBusyLabel) break;
      aiBusyLabel = 'Refreshing A / B / C tablescape visuals...';
      renderApp();
      try {
        const res = await populateTablescapeVisuals({
          projectId: project.id,
          options: getProjectTablescapeOptions(project),
          guests: project.guests,
          vesselPalette: project.vesselPalette,
          themeContext: `${project.title}${project.subtitle ? ` — ${project.subtitle}` : ''}`,
        });
        showToast(
          res.sourceKind === 'generated'
            ? `Generated 3 distinct tablescape photos (${res.modelUsed})!`
            : `Loaded ${res.count} distinct tablescape photos!`,
        );
      } catch (err) {
        showToast(formatFriendlyGeminiError(err));
      } finally {
        aiBusyLabel = null;
        renderApp();
      }
      break;
    }
    case 'populate-dish-tier-visuals': {
      ev.stopPropagation();
      if (aiBusyLabel) break;
      const dishId = target.dataset.dish || '';
      const rec = project.recipes.find((r) => r.id === dishId);
      if (!rec) break;
      const level =
        (target.dataset.level as PlatingLevel) ||
        project.activeMatrixTab[dishId] ||
        'Elevated';
      aiBusyLabel = `Creating ${level} A / B / C visuals for ${rec.short_title || rec.title}...`;
      renderApp();
      try {
        const res = await populateDishTierVisuals({
          projectId: project.id,
          recipe: rec,
          level,
          vesselPalette: project.vesselPalette,
          exclusions: project.exclusions,
          styleHint: project.platingStyleHints?.[dishId],
        });
        showToast(
          res.sourceKind === 'generated'
            ? `Generated 3 distinct ${level} plating photos (${res.modelUsed})!`
            : `Loaded ${res.count} distinct ${level} culinary photos!`,
        );
      } catch (err) {
        showToast(formatFriendlyGeminiError(err));
      } finally {
        aiBusyLabel = null;
        renderApp();
      }
      break;
    }
    case 'pick-plating-cell': {
      // Ignore if clicking a nested button/input inside the card
      const orig = ev.target as HTMLElement;
      if (
        orig !== target &&
        orig.closest('button, label, input') &&
        orig.closest('button, label, input') !== target
      ) {
        return;
      }
      const dishId = target.dataset.dish || '';
      const level = target.dataset.level as PlatingLevel;
      const variant = target.dataset.variant as VariationKey;
      if (dishId && level && variant) {
        const prev = project.platingPicks[dishId];
        project.platingPicks[dishId] = {
          level,
          variant,
          custom_image_data:
            prev?.level === level && prev?.variant === variant
              ? prev.custom_image_data
              : undefined,
        };
        persistAndRender();
      }
      break;
    }
    case 'zoom-blueprint': {
      ev.stopPropagation();
      const dishId = target.dataset.dish || '';
      const level = (target.dataset.level || 'Elevated') as PlatingLevel;
      const variant = (target.dataset.variant || 'A') as VariationKey;
      const rec = project.recipes.find((r) => r.id === dishId);
      if (rec) {
        const matrix = rec.matrix || buildDefaultDishMatrix(rec, project.vesselPalette);
        const cell = matrix[level].variations[variant];
        const asset = getVisualAsset(dishVisualKey(project.id, rec.id, level, variant));
        const pick = project.platingPicks[rec.id];
        const customImg =
          pick?.level === level && pick?.variant === variant
            ? pick.custom_image_data
            : undefined;
        const photoUrl = customImg || asset?.imageUrl;
        zoomTitle = `${rec.title} — ${level} Variation ${variant} (${cell.title})`;
        const svgHtml = renderChefSketchSvg(
          cell.sketch_diagram,
          zoomTitle,
          null,
          rec.id,
          project.vesselPalette,
        );
        zoomSvgHtml = photoUrl
          ? `<div class="grid grid-2" style="padding:8px;gap:10px;">
              <div>
                <div class="eyebrow" style="margin-bottom:4px;">Visual Plating Inspiration</div>
                <img src="${photoUrl}" alt="${esc(zoomTitle)}" style="display:block;width:100%;border-radius:8px;aspect-ratio:16/11;object-fit:cover;" />
              </div>
              <div>
                <div class="eyebrow" style="margin-bottom:4px;">Numbered Chef Placement Map</div>
                ${svgHtml}
              </div>
            </div>`
          : svgHtml;
        activeModal = 'blueprint_zoom';
        renderApp();
      }
      break;
    }
    case 'skip-plating-skills': {
      project.skipPlatingSkillFocus = true;
      project.selectedPlatingSkills = [];
      persistAndRender();
      break;
    }
    case 'toggle-plating-skill': {
      const skill = target.dataset.skill || '';
      if (!skill) break;
      project.skipPlatingSkillFocus = false;
      if (project.selectedPlatingSkills.includes(skill)) {
        project.selectedPlatingSkills = project.selectedPlatingSkills.filter((s) => s !== skill);
      } else {
        project.selectedPlatingSkills = [...project.selectedPlatingSkills.slice(-1), skill];
      }
      persistAndRender();
      break;
    }

    // ================= STAGE 3 ACTIONS =================
    case 'set-mission-tab': {
      const tab = target.dataset.tab as MissionTabId;
      if (tab) {
        project.runtime.activeTab = tab;
        persistAndRender();
      }
      break;
    }
    case 'jump-to-recipe': {
      const rid = target.dataset.recipe || '';
      project.runtime.activeTab = 'recipes';
      project.runtime.recipePrepFilter = 'all';
      persistAndRender();
      setTimeout(() => {
        document.getElementById(`s3-recipe-${rid}`)?.scrollIntoView({ behavior: 'smooth' });
      }, 40);
      break;
    }
    case 'jump-to-plating': {
      const rid = target.dataset.recipe || '';
      project.runtime.activeTab = 'plating';
      persistAndRender();
      setTimeout(() => {
        document.getElementById(`pass-card-${rid}`)?.scrollIntoView({ behavior: 'smooth' });
      }, 40);
      break;
    }
    case 'reset-runtime-progress': {
      if (window.confirm('Reset all shopping, gear, and timeline checkmarks for this dinner?')) {
        const currentTab = project.runtime.activeTab;
        project.runtime = { ...createDefaultRuntime(), activeTab: currentTab };
        persistAndRender();
      }
      break;
    }
    case 'set-shop-show': {
      project.runtime.shopShowFilter =
        target.dataset.show === 'to_buy' ? 'to_buy' : 'all';
      persistAndRender();
      break;
    }
    case 'set-shop-cat': {
      project.runtime.shopCategoryFilter = target.dataset.cat || 'all';
      persistAndRender();
      break;
    }
    case 'reset-shop-filters': {
      project.runtime.shopShowFilter = 'all';
      project.runtime.shopCategoryFilter = 'all';
      persistAndRender();
      break;
    }
    case 'copy-shopping-list': {
      const { plan } = getCompiledState();
      const text = formatShoppingListClipboard(plan, project);
      await navigator.clipboard?.writeText(text);
      showToast('Unchecked shopping list copied to clipboard!');
      break;
    }
    case 'set-recipe-filter': {
      const f = target.dataset.filter;
      project.runtime.recipePrepFilter =
        f === 'day_before' || f === 'day_of' ? f : 'all';
      persistAndRender();
      break;
    }
    case 'set-pres-mode': {
      const rid = target.dataset.recipe || '';
      const mode = target.dataset.mode === 'photo' ? 'photo' : 'blueprint';
      project.runtime.presViewMode[rid] = mode;
      persistAndRender();
      break;
    }
    case 'focus-blueprint-pin': {
      const rid = target.dataset.recipe || '';
      const pin = Number(target.dataset.pin);
      const prev = project.runtime.activeBlueprintPins[rid];
      project.runtime.activeBlueprintPins[rid] = prev === pin ? null : pin;
      persistAndRender();
      break;
    }
    case 'toggle-swimlane': {
      project.runtime.swimlaneCollapsed = !project.runtime.swimlaneCollapsed;
      persistAndRender();
      break;
    }
    case 'toggle-swimlane-legend': {
      project.runtime.swimlaneLegendOpen = !project.runtime.swimlaneLegendOpen;
      persistAndRender();
      break;
    }
    case 'filter-swimlane-tone': {
      const tone = target.dataset.tone || null;
      project.runtime.swimlaneToneFilter = tone;
      persistAndRender();
      break;
    }
    case 'set-command-phase': {
      project.runtime.commandPhaseFilter = target.dataset.phase || 'all';
      persistAndRender();
      break;
    }
    case 'toggle-wake-lock': {
      await handleToggleWakeLock();
      break;
    }
    case 'focus-task':
    case 'select-context-task': {
      if ((ev.target as HTMLElement).tagName === 'INPUT') return;
      const tid = target.dataset.task || '';
      if (tid) {
        project.runtime.selectedTaskId = tid;
        persistAndRender();
        if (action === 'focus-task') {
          document.getElementById(`timeline-task-${tid}`)?.scrollIntoView({
            behavior: 'smooth',
            block: 'center',
          });
        }
      }
      break;
    }
    case 'mark-now-done': {
      const { plan } = getCompiledState();
      const allTasks = plan.timeline_phases.flatMap((p) => p.tasks);
      const nowTask = allTasks.find((t) => !project.runtime.checkedTasks[t.id]);
      if (nowTask) {
        project.runtime.checkedTasks[nowTask.id] = true;
        project.runtime.taskHistory.push(nowTask.id);
        const nxt = allTasks.find((t) => !project.runtime.checkedTasks[t.id]);
        project.runtime.selectedTaskId = nxt?.id || null;
        persistAndRender();
      }
      break;
    }
    case 'undo-last-task': {
      const last = project.runtime.taskHistory.pop();
      if (last) {
        delete project.runtime.checkedTasks[last];
        project.runtime.selectedTaskId = last;
        persistAndRender();
      }
      break;
    }
    case 'start-timer': {
      ev.stopPropagation();
      const mins = Number(target.dataset.minutes || 5);
      const lbl = target.dataset.label || `${mins}m Timer`;
      addTimer(lbl, mins);
      showToast(`Started ${mins}m timer: ${lbl}`);
      break;
    }
    case 'add-custom-timer': {
      const minInp = document.getElementById('input-custom-timer-min') as HTMLInputElement | null;
      const lblInp = document.getElementById('input-custom-timer-lbl') as HTMLInputElement | null;
      const mins = Number(minInp?.value || 5);
      addTimer(lblInp?.value.trim() || `${mins}m Custom Timer`, mins);
      break;
    }
    case 'toggle-timer-pause': {
      const id = target.dataset.id || '';
      const tm = project.runtime.timers.find((t) => t.id === id);
      if (tm) {
        tm.running = !tm.running;
        tm.lastTickMs = Date.now();
        persistAndRender();
      }
      break;
    }
    case 'dismiss-timer':
    case 'delete-timer': {
      const id = target.dataset.id || '';
      project.runtime.timers = project.runtime.timers.filter((t) => t.id !== id);
      persistAndRender();
      break;
    }
    case 'jump-to-timers': {
      project.stage = 3;
      project.runtime.activeTab = 'command';
      persistAndRender();
      setTimeout(() => {
        document.getElementById('step-timers-card')?.scrollIntoView({ behavior: 'smooth' });
      }, 40);
      break;
    }
    case 'insert-debrief-prompt': {
      const pr = target.dataset.prompt || '';
      const cur = project.runtime.debriefNotes.trim();
      project.runtime.debriefNotes = cur ? `${cur}\n\n• ${pr}\n  ` : `• ${pr}\n  `;
      persistAndRender();
      break;
    }
    case 'copy-debrief-notes': {
      const { plan, report } = getCompiledState();
      const md = buildObsidianNoteMarkdown(plan, report, project);
      await navigator.clipboard?.writeText(md);
      showToast('Debrief summary copied to clipboard!');
      break;
    }
    case 'archive-to-kitchen': {
      const { plan, report } = getCompiledState();
      const budget = computeBudgetRollup(plan, report, project);
      kitchen.hosted_dinners = [
        {
          id: project.id,
          date: project.dateLabel,
          title: project.title,
          guests: project.guests,
          courses_summary: plan.recipes.map((r) => r.short_title).join(' · '),
          actual_spent: budget.hasAnyReceipts ? budget.spentSoFar : undefined,
        },
        ...kitchen.hosted_dinners.filter((h) => h.id !== project.id),
      ];
      saveKitchenProfile(kitchen);
      showToast('Saved dinner snapshot to My Kitchen Profile!');
      break;
    }
    case 'remove-debrief-photo': {
      const idx = Number(target.dataset.idx);
      if (Number.isFinite(idx)) {
        project.runtime.debriefPhotos.splice(idx, 1);
        persistAndRender();
      }
      break;
    }
    case 'save-skill-to-bank': {
      const sk = target.dataset.skill || '';
      if (sk && !kitchen.plating_skill_bank.includes(sk)) {
        kitchen.plating_skill_bank.push(sk);
        saveKitchenProfile(kitchen);
        showToast(`Added "${sk}" to your Plating Skill Bank!`);
      }
      break;
    }

    // ================= MODALS & EXPORTS =================
    case 'open-ai-modal': {
      aiStatusMessage = '';
      activeModal = 'ai_setup';
      renderApp();
      break;
    }
    case 'open-import-modal': {
      importAsAnchor = false;
      importCourse = (target.dataset.course as CourseSlot) || 'Star Main';
      activeModal = 'recipe_import';
      renderApp();
      break;
    }
    case 'open-anchor-import-modal': {
      importAsAnchor = true;
      importCourse = 'Star Main';
      importTab = 'text';
      activeModal = 'recipe_import';
      renderApp();
      break;
    }
    case 'open-kitchen-modal': {
      activeModal = 'kitchen_projects';
      renderApp();
      break;
    }
    case 'open-export-modal': {
      activeModal = 'export_share';
      renderApp();
      break;
    }
    case 'close-modal': {
      importAsAnchor = false;
      activeModal = null;
      renderApp();
      break;
    }
    case 'backdrop-close': {
      if (ev.target === target) {
        importAsAnchor = false;
        activeModal = null;
        renderApp();
      }
      break;
    }
    case 'set-import-tab': {
      const tab = target.dataset.tab as 'cmt' | 'text' | 'url' | 'photo';
      if (tab) {
        importTab = tab;
        renderApp();
      }
      break;
    }
    case 'submit-pasted-recipe': {
      const titleEl = document.getElementById('import-text-title') as HTMLInputElement | null;
      const urlEl = document.getElementById('import-text-url') as HTMLInputElement | null;
      const bodyEl = document.getElementById('import-text-body') as HTMLTextAreaElement | null;
      try {
        const spec = parsePastedRecipeText(
          bodyEl?.value || '',
          importCourse,
          titleEl?.value,
          urlEl?.value,
        );
        const asAnchor = importAsAnchor;
        importAsAnchor = false;
        activeModal = null;
        if (asAnchor) {
          project.anchorRecipe = structuredClone(spec);
          project.cravingPrompt = `Build a complete 5-course dinner theme around ${spec.title}`;
          project.stage1Step = '1A';
          await runFreeTextBreakdownAndPropose({ explicitPrompt: project.cravingPrompt });
        } else {
          replaceCourseRecipe(project, importCourse, spec);
          project.stage1Step = '1B';
          showToast(`Added "${spec.title}" to ${importCourse}!`);
          saveActiveProject(project);
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Please paste recipe details.');
      }
      break;
    }
    case 'pick-cmt-recipe': {
      const id = target.dataset.id || '';
      const found = importedLibrary.find((r) => r.id === id);
      if (found) {
        const spec = convertImportedToRecipeSpec(found, importCourse);
        const asAnchor = importAsAnchor;
        importAsAnchor = false;
        activeModal = null;
        if (asAnchor) {
          project.anchorRecipe = structuredClone(spec);
          project.cravingPrompt = `Build a complete 5-course dinner theme around ${spec.title}`;
          project.stage1Step = '1A';
          await runFreeTextBreakdownAndPropose({ explicitPrompt: project.cravingPrompt });
        } else {
          replaceCourseRecipe(project, importCourse, spec);
          project.stage1Step = '1B';
          showToast(`Loaded "${spec.title}" from CopyMeThat into ${importCourse}!`);
          saveActiveProject(project);
        }
      }
      break;
    }
    case 'new-dinner-project': {
      project = createProjectFromPreset(undefined, kitchen);
      activeModal = null;
      persistAndRender();
      showToast('Started a fresh dinner plan!');
      break;
    }
    case 'load-saved-project': {
      const id = target.dataset.id || '';
      const loaded = loadProjectById(id);
      if (loaded) {
        project = loaded;
        activeModal = null;
        persistAndRender();
      }
      break;
    }
    case 'export-standalone-html': {
      const { plan, report } = getCompiledState();
      const html = buildStandaloneKitchenHtml(plan, report, project);
      const fname = `dinner-${project.dateLabel}-${slugDash(plan.title)}.html`;
      triggerBrowserDownload(fname, html, 'text/html;charset=utf-8');
      activeModal = null;
      showToast(`Downloaded offline Kitchen HTML: ${fname}`);
      break;
    }
    case 'export-project-json': {
      const fname = `tablecraft-${slugDash(project.title)}.json`;
      triggerBrowserDownload(
        fname,
        JSON.stringify(project, null, 2),
        'application/json;charset=utf-8',
      );
      activeModal = null;
      showToast(`Downloaded project backup: ${fname}`);
      break;
    }
    case 'export-obsidian-md': {
      const { plan, report } = getCompiledState();
      const md = buildObsidianNoteMarkdown(plan, report, project);
      const fname = `Dinner - ${project.dateLabel} ${plan.title}.md`;
      triggerBrowserDownload(fname, md, 'text/markdown;charset=utf-8');
      activeModal = null;
      showToast(`Downloaded Obsidian note: ${fname}`);
      break;
    }
    case 'print-runsheet': {
      activeModal = null;
      renderApp();
      window.print();
      break;
    }

    // ================= GOOGLE AI STUDIO FREE TIER ACTIONS =================
    case 'save-and-verify-ai-key': {
      const inp = document.getElementById('input-ai-studio-key') as HTMLInputElement | null;
      const scopeRadio = document.querySelector(
        'input[name="key-scope"]:checked',
      ) as HTMLInputElement | null;
      const rawKey = (inp?.value || '').trim();
      const scope: KeyPersistenceScope =
        scopeRadio?.value === 'session' ? 'session' : 'device';
      if (!rawKey) {
        aiStatusMessage = 'Paste your Google AI Studio key first, or click Continue Without Key.';
        renderApp();
        break;
      }
      aiBusyLabel = 'Verifying Free Tier...';
      renderApp();
      try {
        const res = await verifyFreeTierConnection(rawKey);
        saveAiStudioKey(rawKey, scope);
        aiStatusMessage = `✓ ${res.message}`;
        showToast(res.message);
      } catch (err) {
        aiStatusMessage = formatFriendlyGeminiError(err);
      } finally {
        aiBusyLabel = null;
        renderApp();
      }
      break;
    }
    case 'forget-ai-key': {
      forgetAiStudioKey();
      aiStatusMessage = 'Removed stored key from this browser.';
      renderApp();
      break;
    }
    case 'propose-menus': {
      await runFreeTextBreakdownAndPropose();
      break;
    }
    case 'refine-proposals': {
      const fbInp = document.getElementById('input-proposal-feedback') as HTMLInputElement | null;
      const feedbackNote = (fbInp?.value ?? project.proposalFeedback ?? '').trim();
      project.proposalFeedback = feedbackNote;
      await runFreeTextBreakdownAndPropose({ feedbackNote });
      break;
    }
    case 'fill-example-prompt': {
      const prompt = (target.dataset.prompt || '').trim();
      project.cravingPrompt = prompt;
      project.anchorRecipe = null;
      await runFreeTextBreakdownAndPropose({ explicitPrompt: prompt });
      break;
    }
    case 'apply-refinement-chip': {
      const append = (target.dataset.append || '').trim();
      const box = document.getElementById('input-ai-menu-craving') as HTMLTextAreaElement | null;
      const cur = (box?.value ?? project.cravingPrompt ?? '').trim();
      const next = cur
        ? cur.toLowerCase().includes(append.toLowerCase())
          ? cur
          : `${cur}, ${append}`
        : append;
      project.cravingPrompt = next;
      await runFreeTextBreakdownAndPropose({ explicitPrompt: next });
      break;
    }
    case 'clear-anchor-recipe': {
      project.anchorRecipe = null;
      project.intakeBreakdown = null;
      persistAndRender();
      showToast('Cleared pinned anchor recipe.');
      break;
    }
    case 'build-theme-around-dish': {
      const rid = target.dataset.id || '';
      const rec = project.recipes.find((r) => r.id === rid);
      if (!rec) break;
      project.anchorRecipe = structuredClone(rec);
      project.cravingPrompt = `Build a complete 5-course dinner theme around ${rec.title}`;
      project.stage1Step = '1A';
      await runFreeTextBreakdownAndPropose({ explicitPrompt: project.cravingPrompt });
      break;
    }
    case 'apply-menu-proposal': {
      const pIdx = Number(target.dataset.propIdx);
      const prop = project.menuProposals?.[pIdx];
      if (!prop) break;
      project.selectedProposalId = prop.id;
      project.title = prop.title;
      project.subtitle = prop.subtitle;
      project.recipes = structuredClone(prop.recipes);
      project.tablescapeOptions =
        prop.tablescape_options && prop.tablescape_options.length === 3
          ? structuredClone(prop.tablescape_options)
          : undefined;
      project.tablescapeKey = 'A';
      for (const tk of ['A', 'B', 'C'] as const) {
        deleteVisualAsset(tablescapeVisualKey(project.id, tk));
      }
      project.platingPicks = {};
      project.activeMatrixTab = {};
      project.recipes.forEach((r) => {
        const lvl: PlatingLevel = r.plating_level || 'Elevated';
        project.platingPicks[r.id] = { level: lvl, variant: 'A' };
        project.activeMatrixTab[r.id] = lvl;
      });
      project.menuDecisionAudit = null;
      project.stage1Step = '1B';
      persistAndRender();
      showToast(`Selected "${prop.title}" — customize any course below or lock kitchen & dishware!`);
      break;
    }
    case 'swap-proposal-dish': {
      const pIdx = Number(target.dataset.propIdx);
      const rIdx = Number(target.dataset.recIdx);
      const dish = project.menuProposals?.[pIdx]?.recipes?.[rIdx];
      if (!dish) break;
      replaceCourseRecipe(project, dish.course, dish);
      persistAndRender();
      showToast(`Swapped "${dish.title}" into ${dish.course}!`);
      break;
    }
    case 'generate-ai-menu': {
      if (!hasAiStudioKey()) {
        activeModal = 'ai_setup';
        renderApp();
        break;
      }
      const box = document.getElementById('input-ai-menu-craving') as HTMLTextAreaElement | null;
      const searchChk = document.getElementById('chk-ai-web-search') as HTMLInputElement | null;
      const prompt = (box?.value || '').trim() || 'Cozy candlelit seasonal 5-course dinner for friends';
      aiBusyLabel = 'Designing 5-course menu...';
      renderApp();
      try {
        const res = await generateMenuWithGemini({
          prompt,
          guests: project.guests,
          dietaryRestrictions: project.dietaryRestrictions,
          exclusions: project.exclusions,
          useWebSearch: Boolean(searchChk?.checked),
        });
        project.title = res.title;
        project.subtitle = res.subtitle;
        project.recipes = res.recipes;
        project.platingPicks = {};
        project.activeMatrixTab = {};
        res.recipes.forEach((r) => {
          project.platingPicks[r.id] = { level: 'Elevated', variant: 'A' };
          project.activeMatrixTab[r.id] = 'Elevated';
        });
        project.stage1Step = '1B';
        saveActiveProject(project);
        showToast(`Created "${res.title}" on ${res.modelUsed} (Free Tier)!`);
      } catch (err) {
        showToast(formatFriendlyGeminiError(err));
      } finally {
        aiBusyLabel = null;
        renderApp();
      }
      break;
    }
    case 'run-menu-decisions': {
      if (!hasAiStudioKey()) {
        activeModal = 'ai_setup';
        renderApp();
        break;
      }
      aiBusyLabel = 'Auditing menu (0 output tokens)...';
      renderApp();
      try {
        const spec = buildDinnerSpecFromProject(project);
        project.menuDecisionAudit = await auditMenuWithDecisionsApi(spec);
        saveActiveProject(project);
      } catch (err) {
        showToast(formatFriendlyGeminiError(err));
      } finally {
        aiBusyLabel = null;
        renderApp();
      }
      break;
    }
    case 'ai-adapt-dish': {
      if (!hasAiStudioKey()) {
        activeModal = 'ai_setup';
        renderApp();
        break;
      }
      const rid = target.dataset.id || '';
      const rec = project.recipes.find((r) => r.id === rid);
      const inp = document.getElementById(`ai-adapt-${rid}`) as HTMLInputElement | null;
      const instruction = (inp?.value || '').trim();
      if (!rec || !instruction) {
        showToast('Type how you would like to adapt this dish first.');
        break;
      }
      aiBusyLabel = `Adapting ${rec.short_title || rec.title}...`;
      renderApp();
      try {
        const { recipe, modelUsed } = await adaptDishWithGemini({
          recipe: rec,
          instruction,
          exclusions: project.exclusions,
        });
        replaceCourseRecipe(project, rec.course, recipe);
        expandedRecipeIds.add(recipe.id);
        saveActiveProject(project);
        showToast(`Adapted "${recipe.title}" via ${modelUsed}!`);
      } catch (err) {
        showToast(formatFriendlyGeminiError(err));
      } finally {
        aiBusyLabel = null;
        renderApp();
      }
      break;
    }
    case 'submit-url-recipe': {
      const urlInp = document.getElementById('import-ai-url') as HTMLInputElement | null;
      const noteInp = document.getElementById('import-ai-url-notes') as HTMLInputElement | null;
      const url = (urlInp?.value || '').trim();
      if (!url) {
        showToast('Paste a public https:// recipe URL first.');
        break;
      }
      aiBusyLabel = 'Extracting recipe from URL...';
      renderApp();
      try {
        const { recipe, modelUsed } = await extractRecipeWithGemini({
          course: importCourse,
          url,
          notes: noteInp?.value,
          exclusions: project.exclusions,
        });
        const asAnchor = importAsAnchor;
        importAsAnchor = false;
        activeModal = null;
        if (asAnchor) {
          project.anchorRecipe = structuredClone(recipe);
          project.cravingPrompt = `Build a complete 5-course dinner theme around ${recipe.title}`;
          project.stage1Step = '1A';
          await runFreeTextBreakdownAndPropose({ explicitPrompt: project.cravingPrompt });
        } else {
          replaceCourseRecipe(project, importCourse, recipe);
          project.stage1Step = '1B';
          saveActiveProject(project);
          showToast(`Extracted "${recipe.title}" via ${modelUsed}!`);
        }
      } catch (err) {
        showToast(formatFriendlyGeminiError(err));
      } finally {
        aiBusyLabel = null;
        renderApp();
      }
      break;
    }
    case 'submit-photo-recipe': {
      const fileInp = document.getElementById('import-ai-photo-file') as HTMLInputElement | null;
      const noteInp = document.getElementById('import-ai-photo-notes') as HTMLInputElement | null;
      const file = fileInp?.files?.[0];
      if (!file) {
        showToast('Select a cookbook or recipe screenshot photo first.');
        break;
      }
      aiBusyLabel = 'Scanning recipe photo...';
      renderApp();
      try {
        const compressed = await readImageFileCompressed(file);
        const { recipe, modelUsed } = await extractRecipeWithGemini({
          course: importCourse,
          imageBase64: compressed.base64,
          imageMimeType: compressed.mimeType,
          notes: noteInp?.value,
          exclusions: project.exclusions,
        });
        const asAnchor = importAsAnchor;
        importAsAnchor = false;
        activeModal = null;
        if (asAnchor) {
          project.anchorRecipe = structuredClone(recipe);
          project.cravingPrompt = `Build a complete 5-course dinner theme around ${recipe.title}`;
          project.stage1Step = '1A';
          await runFreeTextBreakdownAndPropose({ explicitPrompt: project.cravingPrompt });
        } else {
          replaceCourseRecipe(project, importCourse, recipe);
          project.stage1Step = '1B';
          saveActiveProject(project);
          showToast(`Scanned "${recipe.title}" via ${modelUsed}!`);
        }
      } catch (err) {
        showToast(formatFriendlyGeminiError(err));
      } finally {
        aiBusyLabel = null;
        renderApp();
      }
      break;
    }
    case 'ai-refresh-matrix': {
      if (!hasAiStudioKey()) {
        activeModal = 'ai_setup';
        renderApp();
        break;
      }
      const dishId = target.dataset.dish || '';
      const rec = project.recipes.find((r) => r.id === dishId);
      if (!rec) break;
      aiBusyLabel = `Tailoring 3×3 blueprints for ${rec.short_title || rec.title}...`;
      renderApp();
      try {
        const { matrix, modelUsed } = await generateCustomPlatingMatrixWithGemini({
          recipe: rec,
          vesselPalette: project.vesselPalette,
          exclusions: project.exclusions,
          styleHint: project.platingStyleHints?.[dishId],
        });
        rec.matrix = matrix;
        saveActiveProject(project);
        showToast(`Generated 9 custom plating blueprints (${modelUsed})!`);
      } catch (err) {
        showToast(formatFriendlyGeminiError(err));
      } finally {
        aiBusyLabel = null;
        renderApp();
      }
      break;
    }
    case 'score-dish-photo': {
      ev.stopPropagation();
      if (!hasAiStudioKey()) {
        activeModal = 'ai_setup';
        renderApp();
        break;
      }
      const dishId = target.dataset.dish || '';
      const rec = project.recipes.find((r) => r.id === dishId);
      const pick = project.platingPicks[dishId];
      if (!rec || !pick) break;
      const storedAsset = getVisualAsset(
        dishVisualKey(project.id, dishId, pick.level, pick.variant),
      );
      const dataUri = pick.custom_image_data || storedAsset?.imageUrl || '';
      if (!dataUri.startsWith('data:image/')) {
        showToast('Upload a reference photo or generate an AI plating visual first to score.');
        break;
      }
      const [header, b64] = dataUri.split(',');
      const mime = /data:([^;]+);/.exec(header || '')?.[1] || 'image/jpeg';
      aiBusyLabel = 'Scoring look via Decisions API...';
      renderApp();
      try {
        const scored = await scorePlatingPhotoWithDecisions({
          imageBase64: b64,
          mimeType: mime,
          dishTitle: rec.title,
          level: pick.level,
          vesselLabel: VESSEL_THEMES[project.vesselPalette]?.label || 'Warm Stoneware',
          exclusions: project.exclusions,
        });
        pick.decision_audit = {
          passed: scored.passed,
          score: scored.candidacyScore,
          confidence: scored.confidence,
          gates: scored.gates,
          summary: scored.summary,
        };
        saveActiveProject(project);
      } catch (err) {
        showToast(formatFriendlyGeminiError(err));
      } finally {
        aiBusyLabel = null;
        renderApp();
      }
      break;
    }
    case 'run-debrief-coach': {
      if (!hasAiStudioKey()) {
        activeModal = 'ai_setup';
        renderApp();
        break;
      }
      aiBusyLabel = 'Reviewing plated photos & notes...';
      renderApp();
      try {
        const { plan } = getCompiledState();
        const dishesSummary = plan.recipes
          .map((r) => `${r.course}: ${r.title} (${r.plating_level})`)
          .join('; ');
        const { coaching, modelUsed } = await coachPostDinnerDebriefWithGemini({
          dinnerTitle: plan.title,
          dishesSummary,
          scratchpadNotes: project.runtime.debriefNotes,
          photos: project.runtime.debriefPhotos,
        });
        project.runtime.debriefCoaching = coaching;
        saveActiveProject(project);
        showToast(`Coaching ready (${modelUsed})!`);
      } catch (err) {
        showToast(formatFriendlyGeminiError(err));
      } finally {
        aiBusyLabel = null;
        renderApp();
      }
      break;
    }
    default:
      break;
  }
}

function attachGlobalListeners(): void {
  document.addEventListener('click', (ev) => {
    const rawTarget = ev.target as HTMLElement | null;
    if (!rawTarget) return;

    if (rawTarget.closest('[data-stop-summary="1"]')) {
      ev.stopPropagation();
      return;
    }

    const actionEl = rawTarget.closest<HTMLElement>('[data-action]');
    if (!actionEl) return;

    // Let change/input events handle form controls rather than click
    if (
      ['INPUT', 'SELECT', 'TEXTAREA'].includes(actionEl.tagName) &&
      actionEl.getAttribute('type') !== 'checkbox' &&
      actionEl.getAttribute('type') !== 'radio'
    ) {
      return;
    }
    if (actionEl.tagName === 'INPUT' && actionEl.getAttribute('type') === 'file') {
      return;
    }
    if (
      actionEl.tagName === 'INPUT' &&
      actionEl.getAttribute('type') === 'checkbox'
    ) {
      return;
    }

    void handleActionClick(actionEl, ev);
  });

  // Keyboard activation for div[role="button"] cards and ARIA tablist arrow navigation
  document.addEventListener('keydown', (ev) => {
    const target = ev.target as HTMLElement | null;
    if (!target) return;

    if (
      (ev.key === 'Enter' || ev.key === ' ') &&
      target.getAttribute('role') === 'button' &&
      target.dataset.action
    ) {
      ev.preventDefault();
      void handleActionClick(target, ev);
      return;
    }

    if (
      target.classList.contains('mission-tab-btn') &&
      ['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(ev.key)
    ) {
      ev.preventDefault();
      const tabs: MissionTabId[] = [
        'overview',
        'shop',
        'recipes',
        'plating',
        'command',
        'debrief',
      ];
      const curIdx = tabs.indexOf(project.runtime.activeTab);
      let nextIdx = curIdx;
      if (ev.key === 'ArrowRight') nextIdx = (curIdx + 1) % tabs.length;
      else if (ev.key === 'ArrowLeft') nextIdx = (curIdx - 1 + tabs.length) % tabs.length;
      else if (ev.key === 'Home') nextIdx = 0;
      else if (ev.key === 'End') nextIdx = tabs.length - 1;
      project.runtime.activeTab = tabs[nextIdx];
      persistAndRender();
      document.getElementById(`tab-btn-${tabs[nextIdx]}`)?.focus();
    }
  });

  document.addEventListener('change', async (ev) => {
    const target = ev.target as HTMLInputElement | HTMLSelectElement | null;
    if (!target) return;
    const action = target.dataset.action;

    switch (action) {
      case 'swap-catalog-dish': {
        const course = target.dataset.course as CourseSlot;
        const dishId = target.value;
        const found = getCatalogDishById(dishId);
        if (found && course) {
          replaceCourseRecipe(project, course, found);
          persistAndRender();
        }
        break;
      }
      case 'toggle-fixed-batch': {
        const rid = target.dataset.id || '';
        const rec = project.recipes.find((r) => r.id === rid);
        if (rec && target instanceof HTMLInputElement) {
          rec.fixed_batch = target.checked;
          persistAndRender();
        }
        break;
      }
      case 'edit-date': {
        project.dateLabel = target.value || project.dateLabel;
        persistAndRender();
        break;
      }
      case 'edit-serve-time': {
        project.serveTime = target.value || '19:30';
        persistAndRender();
        break;
      }
      case 'edit-serving-format': {
        project.servingFormat = target.value;
        persistAndRender();
        break;
      }
      case 'edit-budget-min': {
        project.budgetMin = Math.max(5, Number(target.value) || 50);
        persistAndRender();
        break;
      }
      case 'edit-budget-max': {
        project.budgetMax = Math.max(project.budgetMin, Number(target.value) || 85);
        persistAndRender();
        break;
      }
      case 'toggle-shop-cart': {
        const id = target.dataset.id || '';
        if (target instanceof HTMLInputElement) {
          project.runtime.cartChecked[id] = target.checked;
          persistAndRender();
        }
        break;
      }
      case 'toggle-shop-pantry': {
        const id = target.dataset.id || '';
        if (target instanceof HTMLInputElement) {
          project.runtime.pantryChecked[id] = target.checked;
          persistAndRender();
        }
        break;
      }
      case 'toggle-gear': {
        const id = target.dataset.id || '';
        if (target instanceof HTMLInputElement) {
          project.runtime.gearChecked[id] = target.checked;
          persistAndRender();
        }
        break;
      }
      case 'toggle-task-done': {
        const id = target.dataset.task || '';
        if (target instanceof HTMLInputElement) {
          if (target.checked) {
            project.runtime.checkedTasks[id] = true;
            project.runtime.taskHistory.push(id);
          } else {
            delete project.runtime.checkedTasks[id];
          }
          persistAndRender();
        }
        break;
      }
      case 'change-preferred-model': {
        setPreferredFreeModel(target.value as FreeTierTextModel);
        break;
      }
      case 'set-import-course': {
        importCourse = target.value as CourseSlot;
        renderApp();
        break;
      }
      case 'upload-cmt-file': {
        if (target instanceof HTMLInputElement && target.files?.[0]) {
          try {
            const parsed = await importCopyMeThatFile(target.files[0]);
            if (!parsed.length) {
              showToast('No CopyMeThat recipes found in that file.');
              break;
            }
            importedLibrary = parsed;
            saveImportedLibrary(parsed);
            showToast(`Imported ${parsed.length} CopyMeThat recipes into your browser!`);
          } catch (err) {
            showToast(err instanceof Error ? err.message : 'Failed to parse CopyMeThat file.');
          }
        }
        break;
      }
      case 'attach-dish-photo': {
        const dishId = target.dataset.dish || '';
        if (dishId && target instanceof HTMLInputElement && target.files?.[0]) {
          const compressed = await readImageFileCompressed(target.files[0]);
          const cur = project.platingPicks[dishId] || { level: 'Elevated', variant: 'A' };
          cur.custom_image_data = compressed.dataUri;
          cur.decision_audit = undefined;
          project.platingPicks[dishId] = cur;
          persistAndRender();
          showToast('Attached reference photo to locked target look!');
        }
        break;
      }
      case 'upload-debrief-photos': {
        if (target instanceof HTMLInputElement && target.files?.length) {
          for (const f of Array.from(target.files).slice(0, 3)) {
            const compressed = await readImageFileCompressed(f);
            project.runtime.debriefPhotos.push({
              label: f.name.replace(/\.[^.]+$/, '').slice(0, 24),
              mimeType: compressed.mimeType,
              base64: compressed.base64,
              dataUri: compressed.dataUri,
            });
          }
          persistAndRender();
        }
        break;
      }
      case 'import-project-json': {
        if (target instanceof HTMLInputElement && target.files?.[0]) {
          try {
            const txt = await target.files[0].text();
            const parsed = JSON.parse(txt) as DinnerProjectState;
            if (parsed && Array.isArray(parsed.recipes) && parsed.recipes.length > 0) {
              project = parsed;
              activeModal = null;
              persistAndRender();
              showToast(`Imported "${project.title}"!`);
            }
          } catch {
            showToast('Invalid Dinner Project JSON file.');
          }
        }
        break;
      }
      default:
        break;
    }
  });

  // Live text inputs that save without re-rendering the entire DOM on every keystroke
  document.addEventListener('input', (ev) => {
    const target = ev.target as HTMLInputElement | HTMLTextAreaElement | null;
    if (!target) return;
    const action = target.dataset.action;

    if (action === 'edit-title') {
      project.title = target.value;
      saveActiveProject(project);
    } else if (action === 'edit-actual-cost') {
      const id = target.dataset.id || '';
      project.runtime.actualCosts[id] = target.value;
      saveActiveProject(project);
    } else if (action === 'edit-debrief-notes') {
      project.runtime.debriefNotes = target.value;
      saveActiveProject(project);
    } else if (action === 'search-cmt-library') {
      librarySearch = target.value;
      const pos = target.selectionStart || librarySearch.length;
      renderApp();
      const restored = document.getElementById('input-cmt-search') as HTMLInputElement | null;
      if (restored) {
        restored.focus();
        restored.setSelectionRange(pos, pos);
      }
    } else if (action === 'save-kitchen-notes') {
      kitchen.oven_notes = target.value;
      saveKitchenProfile(kitchen);
    } else if (action === 'sync-craving-input') {
      project.cravingPrompt = target.value;
      saveActiveProject(project);
    } else if (action === 'sync-proposal-feedback') {
      project.proposalFeedback = target.value;
      saveActiveProject(project);
    } else if (action === 'edit-plating-steer') {
      const dishId = target.dataset.dish || '';
      if (dishId) {
        if (!project.platingStyleHints) project.platingStyleHints = {};
        project.platingStyleHints[dishId] = target.value;
        saveActiveProject(project);
      }
    } else if (action === 'save-kitchen-guest-notes') {
      kitchen.recurring_guest_notes = target.value;
      saveKitchenProfile(kitchen);
    }
  });

  // Refresh KPI strip when user finishes editing a receipt amount (on blur/focusout)
  document.addEventListener('focusout', (ev) => {
    const target = ev.target as HTMLElement | null;
    if (target?.dataset.action === 'edit-actual-cost') {
      renderApp();
    }
  });
}

attachGlobalListeners();
setupTimerInterval();
renderApp();
void hydrateVisualStore(() => renderApp());
