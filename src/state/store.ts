import type {
  CourseSlot,
  DinnerSpec,
  ImportedLibraryRecipe,
  IntakeBreakdown,
  KitchenProfile,
  MenuProposal,
  PlatingLevel,
  PlatingSelection,
  RecipeSpec,
  TablescapeOption,
  VariationKey,
  VesselPaletteKey,
} from '../types/plan';
import type {
  MenuDecisionAuditResult,
  PostDinnerCoachingResult,
} from '../ai/geminiFreeTier';
import {
  CURATED_MENU_PRESETS,
  DEFAULT_TABLESCAPE_OPTIONS,
  getCatalogDishById,
} from '../catalog/curatedMenus';
import { getLockedPlatingFromMatrix } from '../blueprints/svgRenderer';
import {
  dishVisualKey,
  getVisualAsset,
  tablescapeVisualKey,
} from './visualStore';

export type StudioStage = 1 | 2 | 3;
export type Stage1Step = '1A' | '1B' | '1C';
export type MissionTabId =
  | 'overview'
  | 'shop'
  | 'recipes'
  | 'plating'
  | 'command'
  | 'debrief';

export interface ActiveTimer {
  id: string;
  label: string;
  durationSec: number;
  remainingSec: number;
  running: boolean;
  ringing: boolean;
  lastTickMs: number;
}

export interface DinnerRuntimeState {
  activeTab: MissionTabId;
  checkedTasks: Record<string, boolean>;
  taskHistory: string[];
  cartChecked: Record<string, boolean>;
  pantryChecked: Record<string, boolean>;
  gearChecked: Record<string, boolean>;
  actualCosts: Record<string, string>;
  shopShowFilter: 'all' | 'to_buy';
  shopCategoryFilter: string;
  recipePrepFilter: 'all' | 'day_before' | 'day_of';
  commandPhaseFilter: string;
  selectedTaskId: string | null;
  swimlaneCollapsed: boolean;
  swimlaneLegendOpen: boolean;
  swimlaneToneFilter: string | null;
  presViewMode: Record<string, 'blueprint' | 'photo'>;
  stage2CardViewMode?: Record<string, 'photo' | 'map'>;
  activeBlueprintPins: Record<string, number | null>;
  timers: ActiveTimer[];
  debriefNotes: string;
  debriefPhotos: { label: string; mimeType: string; base64: string; dataUri: string }[];
  debriefCoaching: PostDinnerCoachingResult | null;
}

export interface DinnerProjectState {
  id: string;
  updatedAt: string;
  theme: 'light' | 'dark';
  stage: StudioStage;
  stage1Step: Stage1Step;
  selectedPresetId: string;
  cravingPrompt?: string;
  intakeBreakdown?: IntakeBreakdown | null;
  anchorRecipe?: RecipeSpec | null;
  tablescapeOptions?: TablescapeOption[];
  proposalFeedback?: string;
  platingStyleHints?: Record<string, string>;
  menuProposals?: MenuProposal[];
  selectedProposalId?: string;
  title: string;
  subtitle: string;
  dateLabel: string;
  serveTime: string;
  baseGuests: number;
  guests: number;
  servingFormat: string;
  budgetMin: number;
  budgetMax: number;
  dietaryRestrictions: string[];
  exclusions: string[];
  recipes: RecipeSpec[];
  consumables: { item: string; qty?: number; unit?: string; buy_timing?: 'pantry_check' | 'day_before' }[];
  missingGearNames: string[];
  vesselPalette: VesselPaletteKey;
  tablescapeKey: VariationKey;
  platingPicks: Record<string, PlatingSelection>;
  activeMatrixTab: Record<string, PlatingLevel>;
  selectedPlatingSkills: string[];
  skipPlatingSkillFocus: boolean;
  menuDecisionAudit: MenuDecisionAuditResult | null;
  runtime: DinnerRuntimeState;
}

const ACTIVE_PROJECT_KEY = 'tablecraft_active_project_v1';
const SAVED_PROJECTS_KEY = 'tablecraft_saved_projects_v1';
const KITCHEN_PROFILE_KEY = 'tablecraft_kitchen_profile_v1';
const CMT_LIBRARY_KEY = 'tablecraft_cmt_library_v1';

export function createDefaultRuntime(): DinnerRuntimeState {
  return {
    activeTab: 'overview',
    checkedTasks: {},
    taskHistory: [],
    cartChecked: {},
    pantryChecked: {},
    gearChecked: {},
    actualCosts: {},
    shopShowFilter: 'all',
    shopCategoryFilter: 'all',
    recipePrepFilter: 'all',
    commandPhaseFilter: 'all',
    selectedTaskId: null,
    swimlaneCollapsed: false,
    swimlaneLegendOpen: false,
    swimlaneToneFilter: null,
    presViewMode: {},
    activeBlueprintPins: {},
    timers: [],
    debriefNotes: '',
    debriefPhotos: [],
    debriefCoaching: null,
  };
}

export function createProjectFromPreset(
  presetId = CURATED_MENU_PRESETS[0].id,
  kitchen?: KitchenProfile,
): DinnerProjectState {
  const preset =
    CURATED_MENU_PRESETS.find((p) => p.id === presetId) || CURATED_MENU_PRESETS[0];
  const recipes: RecipeSpec[] = preset.recipe_ids
    .map((id) => getCatalogDishById(id))
    .filter((r): r is RecipeSpec => Boolean(r))
    .map((r) => structuredClone(r));

  const platingPicks: Record<string, PlatingSelection> = {};
  const activeMatrixTab: Record<string, PlatingLevel> = {};
  recipes.forEach((r) => {
    const defLvl: PlatingLevel = r.plating_level || 'Elevated';
    platingPicks[r.id] = { level: defLvl, variant: 'A' };
    activeMatrixTab[r.id] = defLvl;
  });

  const nextSat = new Date();
  nextSat.setDate(nextSat.getDate() + ((6 - nextSat.getDay() + 7) % 7 || 7));
  const dateStr = nextSat.toISOString().slice(0, 10);

  return {
    id: `dinner-${Date.now().toString(36)}`,
    updatedAt: new Date().toISOString(),
    theme: 'light',
    stage: 1,
    stage1Step: '1A',
    selectedPresetId: preset.id,
    title: preset.title,
    subtitle: preset.tagline,
    dateLabel: dateStr,
    serveTime: '19:30',
    baseGuests: 4,
    guests: 4,
    servingFormat: preset.default_serving_format,
    budgetMin: preset.default_budget.min,
    budgetMax: preset.default_budget.max,
    dietaryRestrictions: [],
    exclusions: [],
    recipes,
    consumables: structuredClone(preset.consumables),
    missingGearNames: [],
    vesselPalette: kitchen?.vessel_colors?.[0] || 'warm_cream',
    tablescapeKey: 'A',
    platingPicks,
    activeMatrixTab,
    selectedPlatingSkills: [],
    skipPlatingSkillFocus: false,
    menuDecisionAudit: null,
    runtime: createDefaultRuntime(),
  };
}

export function loadKitchenProfile(): KitchenProfile {
  try {
    const raw = localStorage.getItem(KITCHEN_PROFILE_KEY);
    if (raw) return JSON.parse(raw) as KitchenProfile;
  } catch {
    // Ignore
  }
  return {
    vessel_colors: ['warm_cream'],
    confirmed_specialty_gear: [],
    oven_notes: 'Standard single home oven + 4-burner stove',
    recurring_guest_notes: '',
    plating_skill_bank: [],
    hosted_dinners: [],
  };
}

export function saveKitchenProfile(profile: KitchenProfile): void {
  try {
    localStorage.setItem(KITCHEN_PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore
  }
}

export function loadImportedLibrary(): ImportedLibraryRecipe[] {
  try {
    const raw = localStorage.getItem(CMT_LIBRARY_KEY);
    if (raw) return JSON.parse(raw) as ImportedLibraryRecipe[];
  } catch {
    // Ignore
  }
  return [];
}

export function saveImportedLibrary(recipes: ImportedLibraryRecipe[]): void {
  try {
    // Cap stored library at 400 items to respect browser localStorage quota comfortably
    localStorage.setItem(CMT_LIBRARY_KEY, JSON.stringify(recipes.slice(0, 400)));
  } catch {
    // Ignore
  }
}

export function loadActiveProject(): DinnerProjectState {
  const kitchen = loadKitchenProfile();
  try {
    const raw = localStorage.getItem(ACTIVE_PROJECT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DinnerProjectState;
      if (parsed && Array.isArray(parsed.recipes) && parsed.recipes.length > 0) {
        parsed.runtime = { ...createDefaultRuntime(), ...(parsed.runtime || {}) };
        return parsed;
      }
    }
  } catch {
    // Ignore
  }
  return createProjectFromPreset(CURATED_MENU_PRESETS[0].id, kitchen);
}

export function saveActiveProject(project: DinnerProjectState): void {
  project.updatedAt = new Date().toISOString();
  try {
    localStorage.setItem(ACTIVE_PROJECT_KEY, JSON.stringify(project));
    // Also index into saved projects list
    const list = loadSavedProjectsMeta();
    const summary = {
      id: project.id,
      title: project.title,
      dateLabel: project.dateLabel,
      guests: project.guests,
      updatedAt: project.updatedAt,
    };
    const filtered = list.filter((p) => p.id !== project.id);
    filtered.unshift(summary);
    localStorage.setItem(SAVED_PROJECTS_KEY, JSON.stringify(filtered.slice(0, 15)));
    localStorage.setItem(`tablecraft_proj_${project.id}`, JSON.stringify(project));
  } catch {
    // Ignore storage quota
  }
}

export interface SavedProjectMeta {
  id: string;
  title: string;
  dateLabel: string;
  guests: number;
  updatedAt: string;
}

export function loadSavedProjectsMeta(): SavedProjectMeta[] {
  try {
    const raw = localStorage.getItem(SAVED_PROJECTS_KEY);
    if (raw) return JSON.parse(raw) as SavedProjectMeta[];
  } catch {
    // Ignore
  }
  return [];
}

export function loadProjectById(id: string): DinnerProjectState | null {
  try {
    const raw = localStorage.getItem(`tablecraft_proj_${id}`);
    if (raw) return JSON.parse(raw) as DinnerProjectState;
  } catch {
    // Ignore
  }
  return null;
}

export function getProjectTablescapeOptions(
  project: Pick<DinnerProjectState, 'tablescapeOptions'>,
): TablescapeOption[] {
  return project.tablescapeOptions && project.tablescapeOptions.length === 3
    ? project.tablescapeOptions
    : DEFAULT_TABLESCAPE_OPTIONS;
}

export function buildDinnerSpecFromProject(project: DinnerProjectState): DinnerSpec {
  const tablescapePool = getProjectTablescapeOptions(project);
  const tsOption =
    tablescapePool.find((t) => t.key === project.tablescapeKey) || tablescapePool[0];

  const recipesWithPlating: RecipeSpec[] = project.recipes.map((r) => {
    const pick = project.platingPicks[r.id] || {
      level: r.plating_level || 'Elevated',
      variant: 'A',
    };
    const storedVisual = getVisualAsset(
      dishVisualKey(project.id, r.id, pick.level, pick.variant),
    );
    const lockedPlating = getLockedPlatingFromMatrix(
      r,
      pick.level,
      pick.variant,
      project.vesselPalette,
      pick.custom_image_data || storedVisual?.imageUrl,
    );
    if (storedVisual && !pick.custom_image_data) {
      lockedPlating.source_kind =
        storedVisual.sourceKind === 'generated' ? 'generated' : 'web_photo';
      lockedPlating.source_credit = storedVisual.credit;
      lockedPlating.source_url = storedVisual.sourcePageUrl;
    }
    return {
      ...r,
      plating_level: pick.level,
      plating: lockedPlating,
    };
  });

  const allSpecialtyGear = project.recipes.flatMap((r) => r.specialty_gear || []);
  const missingEntries = project.missingGearNames.map((name) => {
    const found = allSpecialtyGear.find((g) => g.item.toLowerCase() === name.toLowerCase());
    return {
      item: name,
      fallback: found?.fallback || 'Use standard skillet, pot, or serving spoon fallback.',
    };
  });

  const platingFocus =
    project.skipPlatingSkillFocus || project.selectedPlatingSkills.length === 0
      ? undefined
      : project.selectedPlatingSkills.join(' · ');

  const tableVisual = getVisualAsset(
    tablescapeVisualKey(project.id, project.tablescapeKey),
  );

  return {
    id: project.id,
    title: project.title,
    subtitle: project.subtitle,
    date_label: project.dateLabel,
    base_guests: project.baseGuests,
    guests: project.guests,
    serve_time: project.serveTime,
    serving_format: project.servingFormat,
    target_budget: {
      min: project.budgetMin,
      max: project.budgetMax,
      currency: '$',
    },
    dietary_restrictions: project.dietaryRestrictions,
    exclusions: project.exclusions,
    plating_focus: platingFocus,
    tablescape: {
      ...tsOption,
      image_data: tableVisual?.imageUrl || tsOption.image_data,
      caption: tableVisual?.credit ? `Visual inspiration · ${tableVisual.credit}` : undefined,
      status: 'Locked',
      blueprint: {
        ...tsOption.blueprint,
        vessel_palette: project.vesselPalette,
      },
    },
    recipes: recipesWithPlating,
    consumables: project.consumables,
    missing_equipment: missingEntries,
  };
}

export function replaceCourseRecipe(
  project: DinnerProjectState,
  course: CourseSlot | string,
  newRecipe: RecipeSpec,
): void {
  const copy = structuredClone(newRecipe);
  copy.course = course;
  const idx = project.recipes.findIndex(
    (r) => r.course.toLowerCase() === course.toLowerCase(),
  );
  if (idx >= 0) {
    project.recipes[idx] = copy;
  } else {
    project.recipes.push(copy);
  }
  const lvl: PlatingLevel = copy.plating_level || 'Elevated';
  project.platingPicks[copy.id] = { level: lvl, variant: 'A' };
  project.activeMatrixTab[copy.id] = lvl;
  project.menuDecisionAudit = null;

  const featuredCourses = project.recipes
    .filter((r) => ['Star Main', 'Counterpoint', 'Dessert'].includes(String(r.course)))
    .map((r) => r.short_title || r.title);
  if (featuredCourses.length >= 2) {
    project.subtitle = featuredCourses.join(' · ');
  }
}
