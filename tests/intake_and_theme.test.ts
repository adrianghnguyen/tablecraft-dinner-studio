import { describe, expect, it } from 'vitest';
import {
  analyzeFreeTextLocally,
  buildThemeTablescapes,
} from '../src/intake/analyzeFreeText';
import { proposeMenusOffline } from '../src/ai/geminiFreeTier';
import {
  buildDinnerSpecFromProject,
  createProjectFromPreset,
} from '../src/state/store';
import { renderStage2View } from '../src/ui/stage2View';
import { renderStage1View } from '../src/ui/stage1View';
import { compileDinnerPlan } from '../src/compiler/compileDinnerPlan';

describe('universal free-flow intake analyzer', () => {
  it('detects ingredient_spark mode for ingredient-only prompts', () => {
    const { breakdown, parsedAnchorRecipe } = analyzeFreeTextLocally(
      'just wild mushrooms and thyme for 6 at 7pm, no shellfish',
    );
    expect(parsedAnchorRecipe).toBeUndefined();
    expect(breakdown.mode).toBe('ingredient_spark');
    expect(breakdown.anchor_ingredients).toContain('mushrooms');
    expect(breakdown.anchor_ingredients).toContain('thyme');
    expect(breakdown.extracted_guests).toBe(6);
    expect(breakdown.extracted_serve_time).toBe('19:00');
    expect(breakdown.extracted_dietary).toContain('Shellfish-Free');
    expect(breakdown.refinement_chips.length).toBeGreaterThanOrEqual(2);
  });

  it('detects full_theme mode and extracts inline logistics without false exclusions', () => {
    const { breakdown } = analyzeFreeTextLocally(
      'Candlelit French bistro for eight guests at 7:30pm, under $110, vegetarian, no cilantro, strictly no pate, no rush, no problem',
    );
    expect(breakdown.mode).toBe('full_theme');
    expect(breakdown.extracted_guests).toBe(8);
    expect(breakdown.extracted_serve_time).toBe('19:30');
    expect(breakdown.extracted_budget_max).toBe(110);
    expect(breakdown.extracted_dietary).toContain('Vegetarian');
    expect(breakdown.extracted_exclusions).toContain('no cilantro');
    expect(breakdown.extracted_exclusions).toContain('STRICTLY NO PATE');
    expect(breakdown.extracted_exclusions.join(' ').toLowerCase()).not.toContain('rush');
    expect(breakdown.extracted_exclusions.join(' ').toLowerCase()).not.toContain('problem');
    expect(breakdown.vibe_tags.some((v) => /French|Candlelit/i.test(v))).toBe(true);
  });

  it('detects help_me_design mode for indecisive prompts without false exclusions on "no idea"', () => {
    const { breakdown } = analyzeFreeTextLocally(
      '6 friends Saturday, no idea what to cook, not sure — no rush, keep it chill',
    );
    expect(breakdown.mode).toBe('help_me_design');
    expect(breakdown.needs_help_designing).toBe(true);
    expect(breakdown.extracted_guests).toBe(6);
    expect(breakdown.extracted_exclusions).toEqual([]);
    expect(breakdown.refinement_chips.length).toBeGreaterThanOrEqual(3);
  });

  it('detects anchor_recipe mode and parses full pasted arbitrary recipes', () => {
    const pasted = `Honey Harissa Roasted Duck Breast with Blood Orange

Ingredients:
- 4 duck breasts, scored
- 3 tbsp wildflower honey
- 2 tbsp rose harissa paste
- 2 blood oranges, segmented
- 1 tbsp flaky sea salt

Instructions:
1. Score duck skin in a diamond crosshatch and season generously with salt.
2. Render duck skin-side down in a cold skillet over medium heat until crisp, 10 minutes.
3. Glaze with warm honey and harissa, roast at 400F for 6 minutes, rest 8 minutes, and slice over blood orange.`;

    const { breakdown, parsedAnchorRecipe } = analyzeFreeTextLocally(pasted);
    expect(breakdown.mode).toBe('anchor_recipe');
    expect(parsedAnchorRecipe).toBeDefined();
    expect(parsedAnchorRecipe!.title).toBe('Honey Harissa Roasted Duck Breast with Blood Orange');
    expect(parsedAnchorRecipe!.course).toBe('Star Main');
    expect(parsedAnchorRecipe!.ingredients.length).toBeGreaterThanOrEqual(4);
    expect(breakdown.anchor_recipe_title).toBe(parsedAnchorRecipe!.title);
    expect(breakdown.extracted_guests).toBeUndefined();
  });

  it('preserves anchorRecipe verbatim across all 3 offline proposals and attaches theme tablescapes', () => {
    const pasted = `Crispy Miso Eggplant Tartine

Ingredients:
- 2 Japanese eggplants, halved
- 2 tbsp white miso paste
- 1 tbsp toasted sesame oil
- 4 slices sourdough bread

Steps:
1. Whisk miso and sesame oil; brush over scored eggplants.
2. Roast cut-side up at 425F for 22 minutes until caramelized and serve on warm sourdough.`;

    const { breakdown, parsedAnchorRecipe } = analyzeFreeTextLocally(pasted);
    expect(parsedAnchorRecipe).toBeDefined();

    const proposals = proposeMenusOffline({
      prompt: pasted,
      dietaryRestrictions: [],
      exclusions: [],
      breakdown,
      anchorRecipe: parsedAnchorRecipe,
      vesselPalette: 'warm_cream',
    });

    expect(proposals.length).toBe(3);
    for (const prop of proposals) {
      expect(prop.keeps_anchor_recipe).toBe(true);
      expect(prop.anchor_course).toBe('Star Main');
      const main = prop.recipes.find((r) => r.course === 'Star Main');
      expect(main).toBeDefined();
      expect(main!.title).toBe(parsedAnchorRecipe!.title);
      expect(main!.ingredients).toEqual(parsedAnchorRecipe!.ingredients);
      expect(prop.tablescape_options).toHaveLength(3);
      expect(prop.tablescape_options!.map((t) => t.key)).toEqual(['A', 'B', 'C']);
    }
  });
});

describe('theme-matched tablescapes and Stage 1/2 studio UI', () => {
  it('generates distinct theme tablescapes for izakaya vs mediterranean vs french', () => {
    const izakaya = buildThemeTablescapes('Midnight Tokyo Izakaya', 'miso yuzu', 'charcoal_slate');
    const med = buildThemeTablescapes('Amalfi Lemon Table', 'coastal olive', 'warm_cream');
    const french = buildThemeTablescapes('Left-Bank Bistro Night', 'candlelit', 'terracotta_clay');

    expect(izakaya[0].title).not.toBe(med[0].title);
    expect(med[0].title).not.toBe(french[0].title);
    expect(izakaya[0].title).toMatch(/Hinoki|Tokyo|Izakaya|Amber/i);
    expect(med[0].title).toMatch(/Citrus|Linen|Terracotta|Olive/i);
    expect(french[0].title).toMatch(/Parisian|Brass|Brasserie|Linen/i);
  });

  it('propagates project.tablescapeOptions through buildDinnerSpecFromProject and Stage 2 view', () => {
    const project = createProjectFromPreset();
    const themeTables = buildThemeTablescapes('Tokyo Izakaya Night', 'miso yuzu', project.vesselPalette);
    project.tablescapeOptions = themeTables;
    project.tablescapeKey = 'B';
    project.platingStyleHints = {
      [project.recipes[0].id]: 'minimalist negative space with citrus peel',
    };

    const spec = buildDinnerSpecFromProject(project);
    expect(spec.tablescape?.title).toBe(themeTables[1].title);

    const stage2Html = renderStage2View({ project, aiBusyLabel: null });
    expect(stage2Html).toContain(themeTables[0].title.replace(/&/g, '&amp;'));
    expect(stage2Html).toContain(themeTables[1].title.replace(/&/g, '&amp;'));
    expect(stage2Html).toContain('edit-plating-steer');
    expect(stage2Html).toContain('minimalist negative space with citrus peel');
  });

  it('renders Stage 1A free-flow brief studio, breakdown card, pinned anchor, and 1B build-theme button', () => {
    const project = createProjectFromPreset();
    const { breakdown } = analyzeFreeTextLocally('Wild mushrooms and thyme for 6 at 7pm');
    project.intakeBreakdown = breakdown;
    project.anchorRecipe = structuredClone(project.recipes[2]);
    project.menuProposals = proposeMenusOffline({
      prompt: 'Wild mushrooms and thyme',
      dietaryRestrictions: [],
      exclusions: [],
      breakdown,
      anchorRecipe: project.anchorRecipe,
      vesselPalette: project.vesselPalette,
    });
    const compiled = compileDinnerPlan(buildDinnerSpecFromProject(project));

    project.stage1Step = '1A';
    const html1A = renderStage1View({
      project,
      previewPlan: compiled.plan,
      previewReport: compiled.report,
      importedLibrary: [],
      expandedRecipeIds: new Set(),
      aiBusyLabel: null,
    });
    expect(html1A.indexOf('free-flow-brief-card')).toBeLessThan(html1A.indexOf('btn-guests-inc'));
    expect(html1A).toContain('pinned-anchor-banner');
    expect(html1A).toContain('intake-breakdown-card');
    expect(html1A).toContain('★ Your Anchor Dish');
    expect(html1A).toContain('input-proposal-feedback');
    expect(html1A).toContain('Table moods:');

    project.stage1Step = '1B';
    const html1B = renderStage1View({
      project,
      previewPlan: compiled.plan,
      previewReport: compiled.report,
      importedLibrary: [],
      expandedRecipeIds: new Set(),
      aiBusyLabel: null,
    });
    expect(html1B).toContain('build-theme-around-dish');
  });
});
