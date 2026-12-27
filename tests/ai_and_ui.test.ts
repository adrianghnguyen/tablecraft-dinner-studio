import { beforeEach, describe, expect, it } from 'vitest';
import {
  FREE_TIER_MODELS,
  forgetAiStudioKey,
  formatFriendlyGeminiError,
  getKeyScope,
  getPreferredFreeModel,
  getStoredAiStudioKey,
  hasAiStudioKey,
  proposeMenusOffline,
  saveAiStudioKey,
  setPreferredFreeModel,
} from '../src/ai/geminiFreeTier';
import { CURATED_MENU_PRESETS } from '../src/catalog/curatedMenus';
import { compileDinnerPlan } from '../src/compiler/compileDinnerPlan';
import {
  buildDinnerSpecFromProject,
  createProjectFromPreset,
  loadKitchenProfile,
  replaceCourseRecipe,
} from '../src/state/store';
import {
  clearVisualMemoryForTests,
  dishVisualKey,
  setVisualAsset,
  tablescapeVisualKey,
} from '../src/state/visualStore';
import {
  buildDefaultDishMatrix,
  renderChefSketchSvg,
} from '../src/blueprints/svgRenderer';
import { parsePastedRecipeText } from '../src/importers/recipeImporters';
import { buildStandaloneKitchenHtml } from '../src/exporters/exportBundles';
import { esc, safeUrl } from '../src/ui/helpers';
import { renderStage1View } from '../src/ui/stage1View';
import { renderStage2View } from '../src/ui/stage2View';
import { computeBudgetRollup, renderStage3View } from '../src/ui/stage3View';
import { renderActiveModal } from '../src/ui/modals';

describe('Google AI Studio Free-Tier Client Guardrails & Key Isolation', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('exposes only verified $0 Google AI Studio Free-Tier text models and isolates session vs device keys', () => {
    const modelIds = FREE_TIER_MODELS.map((m) => m.id);
    expect(modelIds).toEqual([
      'gemini-4-hydrogen',
      'gemini-3.5-flash-lite',
      'gemini-3.8-flash',
    ]);

    expect(hasAiStudioKey()).toBe(false);

    // Session-only scope must write to sessionStorage and NEVER persist to localStorage
    saveAiStudioKey('test-session-placeholder-token', 'session');
    expect(hasAiStudioKey()).toBe(true);
    expect(getKeyScope()).toBe('session');
    expect(sessionStorage.getItem('tablecraft_ai_studio_session_key_v1')).toBe(
      'test-session-placeholder-token',
    );
    expect(localStorage.getItem('tablecraft_ai_studio_key_v1')).toBeNull();

    // Switching to device scope moves storage cleanly
    saveAiStudioKey('test-device-placeholder-token', 'device');
    expect(getKeyScope()).toBe('device');
    expect(getStoredAiStudioKey()).toBe('test-device-placeholder-token');
    expect(sessionStorage.getItem('tablecraft_ai_studio_session_key_v1')).toBeNull();

    // 1-click Disconnect wipes both storages
    forgetAiStudioKey();
    expect(hasAiStudioKey()).toBe(false);
    expect(getStoredAiStudioKey()).toBe('');

    setPreferredFreeModel('gemini-3.5-flash-lite');
    expect(getPreferredFreeModel()).toBe('gemini-3.5-flash-lite');
  });

  it('formats friendly non-technical guidance for free-tier rate limits and invalid keys', () => {
    const rateMsg = formatFriendlyGeminiError(new Error('429 RESOURCE_EXHAUSTED quota exceeded'));
    expect(rateMsg.toLowerCase()).toMatch(/free|minute|limit|wait/);

    const authMsg = formatFriendlyGeminiError(new Error('400 API_KEY_INVALID'));
    expect(authMsg.toLowerCase()).toMatch(/ai studio|key/);
  });
});

describe('3-Stage Non-Technical Web UI Flow & XSS Hardening', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('sanitizes untrusted strings and blocks unsafe javascript: URLs', () => {
    expect(esc('<img src=x onerror=alert(1)>')).toBe(
      '&lt;img src=x onerror=alert(1)&gt;',
    );
    expect(safeUrl('javascript:alert(1)')).toBe('');
    expect(safeUrl('data:text/html,<script>alert(1)</script>')).toBe('');
    expect(safeUrl('https://aistudio.google.com/apikey')).toBe(
      'https://aistudio.google.com/apikey',
    );
  });

  it('renders Stage 1 (1A/1B/1C), Stage 2 (Effort Mix + 3x3 Matrix), Stage 3 (all 6 tabs + live budget math), and onboarding modal', () => {
    const project = createProjectFromPreset(CURATED_MENU_PRESETS[0].id);
    const kitchen = loadKitchenProfile();
    project.vesselPalette = 'charcoal_slate';
    project.guests = 6;

    const spec = buildDinnerSpecFromProject(project);
    const { plan, report } = compileDinnerPlan(spec);

    // Stage 1A, 1B, 1C
    for (const step of ['1A', '1B', '1C'] as const) {
      project.stage1Step = step;
      const html1 = renderStage1View({
        project,
        previewPlan: plan,
        previewReport: report,
        importedLibrary: [],
        expandedRecipeIds: new Set(),
        aiBusyLabel: null,
      });
      expect(html1.length).toBeGreaterThan(400);
    }

    // Stage 2: trigger multiple Stretch (L3) picks to verify Solo-Chef Effort Mix warning
    for (const r of project.recipes.slice(0, 3)) {
      project.platingPicks[r.id] = { level: 'Stretch', variant: 'B' };
    }
    const html2 = renderStage2View({
      project,
      aiBusyLabel: null,
    });
    expect(html2).toContain('viewBox="0 0 320 220"');
    expect(html2).toMatch(/Stretch/i);

    // Stage 3: live receipt budget rollup & all 6 Mission Center tabs
    const firstBuyItem = plan.shopping
      .flatMap((s) => s.items)
      .find((it) => !it.in_pantry_default);
    expect(firstBuyItem).toBeDefined();
    project.runtime.actualCosts[firstBuyItem!.id] = '19.50';

    const budget = computeBudgetRollup(plan, report, project);
    expect(budget.hasAnyReceipts).toBe(true);
    expect(budget.spentSoFar).toBeCloseTo(19.5);

    const tabs = ['overview', 'shop', 'recipes', 'plating', 'command', 'debrief'] as const;
    for (const tab of tabs) {
      project.runtime.activeTab = tab;
      const html3 = renderStage3View({
        project,
        plan,
        report,
        aiBusyLabel: null,
        wakeLockActive: false,
      });
      expect(html3.length).toBeGreaterThan(500);
    }

    // AI Studio Free-Tier Onboarding Modal
    const modalHtml = renderActiveModal({
      modal: 'ai_setup',
      project,
      kitchen,
      importedLibrary: [],
      savedProjects: [],
      importCourse: 'Star Main',
      importTab: 'text',
      librarySearch: '',
      zoomSvgHtml: '',
      zoomTitle: '',
      aiStatusMessage: '',
      aiBusyLabel: null,
    });
    expect(modalHtml).toContain('aistudio.google.com');
    expect(modalHtml).toContain('gemini-4-hydrogen');
  });

  it('drives interactive Stage 1 -> Stage 2 -> Stage 3 navigation and modal toggles via main.ts event delegation', async () => {
    document.body.innerHTML = '<div id="app"></div>';
    const { renderApp } = await import('../src/main');
    renderApp();

    const app = document.getElementById('app')!;
    expect(app.textContent).toContain('Tablecraft');
    expect(app.textContent).toContain('Solo-Chef Hosting Studio');

    // Navigate to Stage 2 via top stepper button
    const stage2Btn = document.getElementById('nav-stage-2') as HTMLButtonElement;
    expect(stage2Btn).not.toBeNull();
    stage2Btn.click();
    expect(app.innerHTML).toContain('viewBox="0 0 320 220"');

    // Navigate to Stage 3 via top stepper button
    const stage3Btn = document.getElementById('nav-stage-3') as HTMLButtonElement;
    expect(stage3Btn).not.toBeNull();
    stage3Btn.click();
    expect(app.textContent).toContain('5. Mission Command');

    // Open Free Gemini AI setup modal via data-action="open-modal"
    const aiModalTrigger = app.querySelector('[data-modal="ai_setup"]') as HTMLElement | null;
    if (aiModalTrigger) {
      aiModalTrigger.click();
      expect(document.body.innerHTML).toContain('aistudio.google.com');
    }
  });

  it('flags pre-receipt budget overruns, updates menu subtitle on course swap, and trims blueprint copy cleanly', () => {
    const project = createProjectFromPreset(CURATED_MENU_PRESETS[0].id);
    project.guests = 6; // scales estToBuy ($90.63) above $85 max target

    const spec = buildDinnerSpecFromProject(project);
    const { plan, report } = compileDinnerPlan(spec);
    const preReceiptBudget = computeBudgetRollup(plan, report, project);
    expect(preReceiptBudget.hasAnyReceipts).toBe(false);
    expect(preReceiptBudget.isOverTarget).toBe(true);

    // Replace Counterpoint and verify dynamic subtitle updates and blueprint copy stays clean
    const carrots = parsePastedRecipeText(
      `Roasted Baby Carrots with Tahini\nServes: 6\nIngredients:\n- 2 lbs baby carrots\n- 3 tbsp tahini\n- 1 lemon\nInstructions:\n1. Roast carrots.`,
      'Counterpoint',
    );
    replaceCourseRecipe(project, 'Counterpoint', carrots);
    expect(project.subtitle).toContain('Roasted Baby Carrots with Tahini');
    expect(project.subtitle.toLowerCase()).not.toContain('green mango');

    const carrotMatrix = buildDefaultDishMatrix(carrots, 'charcoal_slate');
    const stretchSteps = carrotMatrix.Stretch.variations.B.steps.join(' ');
    expect(stretchSteps).not.toContain('Carrots with on');

    const flan = project.recipes.find((r) => r.title.toLowerCase().includes('flan'))!;
    const flanMatrix = buildDefaultDishMatrix(flan, 'charcoal_slate');
    const flanSteps = flanMatrix.Elevated.variations.A.steps.join(' ');
    expect(flanSteps).not.toMatch(/\bEggs\b/);
  });

  it('proposes 3 selectable menu directions, renders distinct glassware/dish maps, and propagates visual photos through Stage 2, Stage 3, and offline HTML', () => {
    clearVisualMemoryForTests();
    const proposals = proposeMenusOffline({
      prompt: 'candlelit pork belly bistro citrus',
      dietaryRestrictions: [],
      exclusions: ['no shellfish'],
    });
    expect(proposals).toHaveLength(3);
    expect(proposals[0].recipes).toHaveLength(5);

    const project = createProjectFromPreset(CURATED_MENU_PRESETS[0].id);
    project.menuProposals = proposals;

    // Drink variations A, B, C must produce visually distinct SVG geometries (highball vs carafe vs rocks)
    const drink = project.recipes[0];
    const drinkMatrix = buildDefaultDishMatrix(drink, 'charcoal_slate');
    const svgA = renderChefSketchSvg(drinkMatrix.Effortless.variations.A.sketch_diagram, 'Drink A');
    const svgB = renderChefSketchSvg(drinkMatrix.Effortless.variations.B.sketch_diagram, 'Drink B');
    const svgC = renderChefSketchSvg(drinkMatrix.Effortless.variations.C.sketch_diagram, 'Drink C');
    expect(svgA).not.toBe(svgB);
    expect(svgB).not.toBe(svgC);

    // Non-drink courses locked on Elevated A (e.g. Star Main vs Dessert) must also produce distinct SVG geometries
    const mainDish = project.recipes[2];
    const dessertDish = project.recipes[4];
    const mainSvg = renderChefSketchSvg(
      buildDefaultDishMatrix(mainDish, 'charcoal_slate').Elevated.variations.A.sketch_diagram,
      mainDish.title,
    );
    const dessertSvg = renderChefSketchSvg(
      buildDefaultDishMatrix(dessertDish, 'charcoal_slate').Elevated.variations.A.sketch_diagram,
      dessertDish.title,
    );
    expect(mainSvg).not.toBe(dessertSvg);

    // Store visual plating photo + tablescape photo in visualStore and verify propagation to Stage 2, Stage 3, and offline HTML
    const mainPick = project.platingPicks[mainDish.id];
    setVisualAsset(
      dishVisualKey(project.id, mainDish.id, mainPick.level, mainPick.variant),
      {
        imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/test-pork-belly.jpg',
        sourceKind: 'web_photo',
        credit: 'Wikimedia Test Credit',
        updatedAt: Date.now(),
      },
    );
    setVisualAsset(tablescapeVisualKey(project.id, project.tablescapeKey), {
      imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/test-tablescape.jpg',
      sourceKind: 'web_photo',
      credit: 'Wikimedia Table Credit',
      updatedAt: Date.now(),
    });

    const stage2Html = renderStage2View({ project, aiBusyLabel: null });
    expect(stage2Html).toContain('https://upload.wikimedia.org/wikipedia/commons/test-pork-belly.jpg');
    expect(stage2Html).toContain('https://upload.wikimedia.org/wikipedia/commons/test-tablescape.jpg');
    expect(stage2Html).toContain('Placement Map');

    const spec = buildDinnerSpecFromProject(project);
    const { plan, report } = compileDinnerPlan(spec);
    expect(plan.tablescape?.image_data).toBe(
      'https://upload.wikimedia.org/wikipedia/commons/test-tablescape.jpg',
    );
    const compiledMain = plan.recipes.find((r) => r.id === mainDish.id)!;
    expect(compiledMain.plating.image_data).toBe(
      'https://upload.wikimedia.org/wikipedia/commons/test-pork-belly.jpg',
    );

    project.runtime.activeTab = 'plating';
    const stage3PlatingHtml = renderStage3View({
      project,
      plan,
      report,
      aiBusyLabel: null,
      wakeLockActive: false,
    });
    expect(stage3PlatingHtml).toContain('https://upload.wikimedia.org/wikipedia/commons/test-pork-belly.jpg');
    expect(stage3PlatingHtml).toContain('https://upload.wikimedia.org/wikipedia/commons/test-tablescape.jpg');

    const exportedHtml = buildStandaloneKitchenHtml(plan, report, project);
    expect(exportedHtml).toContain('https://upload.wikimedia.org/wikipedia/commons/test-pork-belly.jpg');
    expect(exportedHtml).toContain('https://upload.wikimedia.org/wikipedia/commons/test-tablescape.jpg');
  });
});
