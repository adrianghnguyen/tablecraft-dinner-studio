import { describe, expect, it } from 'vitest';
import {
  compileDinnerPlan,
  detectAllergensInRecipe,
  formatClockTime,
  formatCulinaryQuantity,
  parseQuantity,
  recommendedBufferDefaults,
  scaleQuantity,
  synthesizeTasksFromRecipes,
} from '../src/compiler/compileDinnerPlan';
import { CURATED_MENU_PRESETS } from '../src/catalog/curatedMenus';
import {
  buildDinnerSpecFromProject,
  createProjectFromPreset,
} from '../src/state/store';
import type { DinnerSpec, RecipeSpec } from '../src/types/plan';

describe('Solo-Chef Dinner Plan Compiler', () => {
  it('parses and formats culinary fractions, guest scaling, fixed_batch, and discrete packages', () => {
    expect(parseQuantity('1 1/2')).toBeCloseTo(1.5);
    expect(parseQuantity('½')).toBeCloseTo(0.5);
    expect(parseQuantity('2-3')).toBeCloseTo(2.5);
    expect(formatCulinaryQuantity(1.5)).toBe('1 ½');
    expect(formatCulinaryQuantity(0.25)).toBe('¼');

    // Standard linear scaling (4 -> 6 guests = 1.5x)
    expect(scaleQuantity(2, 4, 6)).toBeCloseTo(3);
    // fixed_batch stays unscaled
    expect(scaleQuantity(1, 4, 8, { fixed: true })).toBe(1);
    // discrete package rounds up in compiled shopping list (1 bottle * 1.5 -> 2 bottles)
    const discreteSpec: DinnerSpec = {
      id: 'discrete-bottle',
      title: 'Discrete Bottle Test',
      serve_time: '19:00',
      base_guests: 4,
      guests: 6,
      recipes: [
        {
          id: 'spritz',
          course: 'Aperitif',
          title: 'Prosecco Aperitif',
          base_guests: 4,
          ingredients: [{ item: 'Dry Prosecco', qty: 1, unit: 'bottle', est_cost: 16 }],
          steps: ['Pour chilled Prosecco into flutes.'],
        },
      ],
    };
    const { plan } = compileDinnerPlan(discreteSpec);
    const prosecco = plan.shopping
      .flatMap((s) => s.items)
      .find((i) => i.item.toLowerCase().includes('prosecco'));
    expect(prosecco).toBeDefined();
    expect(prosecco!.qty).toBe(2);
  });

  it('compiles all 5 curated 5-course menu presets with zero errors and zero solo-chef hands conflicts', () => {
    expect(CURATED_MENU_PRESETS.length).toBe(5);

    for (const preset of CURATED_MENU_PRESETS) {
      const project = createProjectFromPreset(preset.id);
      project.guests = 6;
      const spec = buildDinnerSpecFromProject(project);
      const { plan, report } = compileDinnerPlan(spec);

      expect(
        report.errors,
        `Preset ${preset.id} had errors: ${JSON.stringify(report.errors)}`,
      ).toHaveLength(0);
      expect(report.solo_chef_conflicts).toBe(0);
      expect(report.coverage.coverage_pct).toBe(100);
      expect(plan.recipes).toHaveLength(5);
      expect(plan.swimlane.columns).toHaveLength(6);
      expect(report.total_buffer_minutes).toBeGreaterThan(0);
    }
  });

  it('serializes unpinned active hands-on tasks backwards from T-0 and flags pinned hands overlaps', () => {
    const project = createProjectFromPreset(CURATED_MENU_PRESETS[0].id);
    const spec = buildDinnerSpecFromProject(project);

    // 1. Unpinned active tasks in cook_plate are automatically serialized backwards with 0 conflicts
    spec.recipes = spec.recipes.map((r) => ({ ...r, tasks_seed: undefined }));
    spec.tasks_seed = [
      {
        id: 't1',
        phase: 'cook_plate',
        duration_minutes: 10,
        hands_mode: 'active',
        dish: 'Star Main',
        recipe_id: spec.recipes[2].id,
        text: 'Sear protein in skillet',
      },
      {
        id: 't2',
        phase: 'cook_plate',
        duration_minutes: 8,
        hands_mode: 'active',
        dish: 'Counterpoint',
        recipe_id: spec.recipes[3].id,
        text: 'Toss bitter greens with vinaigrette',
      },
      {
        id: 't3',
        phase: 'cook_plate',
        duration_minutes: 6,
        hands_mode: 'active',
        dish: 'Welcome Snack',
        recipe_id: spec.recipes[1].id,
        text: 'Plate crostini on platter',
      },
    ];

    const { plan, report } = compileDinnerPlan(spec);
    expect(report.solo_chef_conflicts).toBe(0);

    const activeTasks = plan.timeline_phases
      .flatMap((p) => p.tasks)
      .filter((t) => t.hands_mode === 'active' && !t.is_buffer && typeof t.offset === 'number')
      .sort((a, b) => (a.offset ?? 0) - (b.offset ?? 0));

    expect(activeTasks.length).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < activeTasks.length - 1; i++) {
      const endOfCurr = (activeTasks[i].offset ?? 0) + (activeTasks[i].duration_minutes ?? 0);
      expect(endOfCurr).toBeLessThanOrEqual(activeTasks[i + 1].offset ?? 0);
    }

    // 2. Pinned overlapping active offsets are strictly caught by solo_chef_active_overlap
    const pinnedSpec: DinnerSpec = {
      ...spec,
      tasks_seed: spec.tasks_seed.map((t) => ({ ...t, offset: -20 })),
    };
    const pinnedRes = compileDinnerPlan(pinnedSpec);
    expect(pinnedRes.report.solo_chef_conflicts).toBe(3);
    expect(pinnedRes.report.errors.some((e) => e.code === 'solo_chef_active_overlap')).toBe(true);
  });

  it('consolidates shared shopping ingredients across courses with 100% atomic coverage', () => {
    const r1: RecipeSpec = {
      id: 'dish-a',
      course: 'Welcome Snack',
      title: 'Whipped Ricotta Toast',
      base_guests: 4,
      ingredients: [
        { item: 'Unsalted butter', qty: 2, unit: 'tbsp', aisle: 'Dairy & Eggs', est_cost: 1.0 },
      ],
      steps: ['Melt butter and toast bread.'],
    };
    const r2: RecipeSpec = {
      id: 'dish-b',
      course: 'Star Main',
      title: 'Brown Butter Scallops',
      base_guests: 4,
      ingredients: [
        { item: 'Unsalted butter', qty: 6, unit: 'tbsp', aisle: 'Dairy & Eggs', est_cost: 3.0 },
      ],
      steps: ['Baste scallops in brown butter.'],
    };

    const spec: DinnerSpec = {
      id: 'shared-ing-test',
      title: 'Shared Ingredient Test',
      serve_time: '19:30',
      base_guests: 4,
      guests: 4,
      recipes: [r1, r2],
      tasks_seed: synthesizeTasksFromRecipes([r1, r2]),
    };

    const { plan, report } = compileDinnerPlan(spec);
    expect(report.coverage.coverage_pct).toBe(100);

    const allItems = plan.shopping.flatMap((s) => s.items);
    const butter = allItems.find((i) => i.item.toLowerCase().includes('unsalted butter'));
    expect(butter).toBeDefined();
    expect(butter!.qty).toBeCloseTo(8);
    expect(butter!.est_cost).toBeCloseTo(4.0);
    expect(plan.shared_ingredients_summary.toLowerCase()).toContain('butter');
  });

  it('detects hidden allergen derivatives and enforces negation-aware hard exclusions', () => {
    const sneakyRecipe = {
      title: 'Savory Farro & Pecorino Gratin',
      ingredients: [
        { item: 'Pearled farro', qty: 1, unit: 'cup' },
        { item: 'Worcestershire sauce', qty: 1, unit: 'tbsp' },
        { item: 'Aged Pecorino Romano', qty: 2, unit: 'oz' },
      ],
      steps: ['Simmer farro, fold in Worcestershire and grated Pecorino; no pate used here.'],
    };

    const detected = detectAllergensInRecipe(sneakyRecipe);
    expect(detected).toEqual(expect.arrayContaining(['Gluten', 'Fish', 'Dairy']));

    // Negation-aware hard exclusion: "STRICTLY NO PÂTÉ" must flag real pâté,
    // while ignoring "no pate used here" in sneakyRecipe.
    const specCleanOfPate: DinnerSpec = {
      id: 'excl-safe',
      title: 'Safe Exclusion Test',
      serve_time: '19:00',
      base_guests: 4,
      guests: 4,
      exclusions: ['STRICTLY NO PÂTÉ'],
      recipes: [
        {
          id: 'farro-dish',
          course: 'Star Main',
          title: sneakyRecipe.title,
          base_guests: 4,
          ingredients: sneakyRecipe.ingredients,
          steps: sneakyRecipe.steps,
        },
      ],
    };
    const cleanRes = compileDinnerPlan(specCleanOfPate);
    expect(cleanRes.report.errors.filter((e) => e.code.includes('EXCLUSION'))).toHaveLength(0);

    // Put actual Chicken Liver Pâté on the menu -> must trigger hard exclusion error!
    const specViolating: DinnerSpec = {
      ...specCleanOfPate,
      recipes: [
        {
          id: 'pate-snack',
          course: 'Welcome Snack',
          title: 'Chicken Liver Pâté Crostini',
          base_guests: 4,
          ingredients: [{ item: 'Chicken liver pâté', qty: 6, unit: 'oz' }],
          steps: ['Spread pâté onto warm toast.'],
        },
      ],
    };
    const badRes = compileDinnerPlan(specViolating);
    expect(badRes.report.errors.length).toBeGreaterThan(0);
    expect(JSON.stringify(badRes.report.errors)).toMatch(/p[aâ]t[eé]/i);
  });

  it('flags single-oven temperature collisions > 25°F and scales buffers for larger guest counts', () => {
    const b4 = recommendedBufferDefaults(4);
    const b10 = recommendedBufferDefaults(10);
    expect(b10.pre_arrival_minutes).toBeGreaterThan(b4.pre_arrival_minutes);
    expect(formatClockTime('19:30', -90)).toBe('6:00 PM');

    const r1: RecipeSpec = {
      id: 'roast-1',
      course: 'Star Main',
      title: 'High-Heat Roast Chicken',
      base_guests: 4,
      ingredients: [{ item: 'Whole chicken', qty: 1, unit: 'bird' }],
      steps: ['Roast at 450°F.'],
    };
    const r2: RecipeSpec = {
      id: 'bake-2',
      course: 'Dessert',
      title: 'Low-Bake Custard Tart',
      base_guests: 4,
      ingredients: [{ item: 'Heavy cream', qty: 2, unit: 'cups' }],
      steps: ['Bake gently at 300°F.'],
    };

    const spec: DinnerSpec = {
      id: 'oven-clash',
      title: 'Oven Clash Test',
      serve_time: '19:30',
      base_guests: 4,
      guests: 4,
      recipes: [r1, r2],
      tasks_seed: [
        {
          id: 'ov-1',
          phase: 'cook_plate',
          offset: -50,
          duration_minutes: 40,
          hands_mode: 'passive',
          dish: 'Star Main',
          recipe_id: 'roast-1',
          text: 'Roast chicken',
          oven: { temp_f: 450, mode: 'roast' },
        },
        {
          id: 'ov-2',
          phase: 'cook_plate',
          offset: -45,
          duration_minutes: 35,
          hands_mode: 'passive',
          dish: 'Dessert',
          recipe_id: 'bake-2',
          text: 'Bake custard tart',
          oven: { temp_f: 300, mode: 'bake' },
        },
      ],
    };

    const { report } = compileDinnerPlan(spec);
    expect(report.oven_conflicts).toBeGreaterThan(0);
    expect(report.warnings.some((w) => w.code === 'oven_conflict')).toBe(true);
  });
});
