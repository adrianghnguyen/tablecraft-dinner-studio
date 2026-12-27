export type PlatingLevel = 'Effortless' | 'Elevated' | 'Stretch';
export type VariationKey = 'A' | 'B' | 'C';
export type CourseSlot =
  | 'Aperitif'
  | 'Welcome Snack'
  | 'Star Main'
  | 'Counterpoint'
  | 'Dessert';

export type PhaseKey =
  | 'day_before'
  | 'day_of_prep'
  | 'table_arrival'
  | 'cook_plate'
  | 'dessert';

export type BuyTiming = 'day_before' | 'day_of_fresh' | 'pantry_check';
export type HandsMode = 'active' | 'passive';
export type VesselShape = 'round' | 'oval' | 'bowl' | 'platter' | 'glass';
export type SketchView = 'overhead' | 'side';
export type SketchElementKind =
  | 'hero'
  | 'lean'
  | 'crescent'
  | 'mound'
  | 'sauce'
  | 'dots'
  | 'arc'
  | 'garnish'
  | 'scatter'
  | 'side'
  | 'glass_fill'
  | 'shingle'
  | 'swoosh'
  | 'ring_stack'
  | 'mirror_pool'
  | 'rosette'
  | 'trio';

export type VesselPaletteKey =
  | 'warm_cream'
  | 'white_porcelain'
  | 'charcoal_slate'
  | 'celadon_sage'
  | 'terracotta_clay'
  | 'clear_glass';

export interface SketchElement {
  pin: number;
  label: string;
  clock?: string;
  kind: SketchElementKind;
  x: number;
  y: number;
  rx?: number;
  ry?: number;
  rotate?: number;
  color?: string;
  pin_x?: number;
  pin_y?: number;
  note: string;
}

export interface SketchDiagram {
  vessel_shape: VesselShape;
  view?: SketchView;
  glass_style?: 'highball' | 'coupe' | 'rocks' | 'carafe';
  vessel_color?: VesselPaletteKey;
  rim_note?: string;
  axis_deg?: number;
  elements: SketchElement[];
}

export type IntakeMode =
  | 'ingredient_spark'
  | 'anchor_recipe'
  | 'full_theme'
  | 'help_me_design';

export interface IntakeBreakdown {
  raw_text: string;
  mode: IntakeMode;
  mode_label: string;
  summary: string;
  anchor_ingredients: string[];
  anchor_recipe_title?: string;
  anchor_recipe_course?: CourseSlot;
  detected_url?: string;
  vibe_tags: string[];
  extracted_guests?: number;
  extracted_serve_time?: string;
  extracted_budget_max?: number;
  extracted_dietary: string[];
  extracted_exclusions: string[];
  refinement_chips: { label: string; append_text: string }[];
  needs_help_designing: boolean;
}

export interface MenuProposal {
  id: string;
  direction_badge: string;
  title: string;
  subtitle: string;
  why_it_works: string;
  make_ahead_summary: string;
  recipes: RecipeSpec[];
  keeps_anchor_recipe?: boolean;
  anchor_course?: CourseSlot;
  tablescape_options?: TablescapeOption[];
}

export interface TablescapeBlueprint {
  runner_color: string;
  linen_tone: string;
  vessel_palette: VesselPaletteKey;
  candle_style: 'taper' | 'votive' | 'lantern';
  greenery_note: string;
  accent_color: string;
}

export interface RecipeIngredient {
  qty?: number | string;
  unit?: string;
  item: string;
  note?: string;
  fixed?: boolean;
  group?: string;
  shopping_key?: string;
  aisle?: string;
  buy_timing?: BuyTiming;
  est_cost?: number;
  in_pantry_default?: boolean;
  split_share?: number | string;
  substitute?: string;
  shopping_id?: string;
  allow_day_of_fresh_split?: boolean;
}

export interface StructuredRecipeStep {
  title: string;
  bullets: string[];
}

export type RecipeStep = string | StructuredRecipeStep;

export interface RecipePlating {
  image_data?: string;
  source_url?: string;
  source_credit?: string;
  source_kind?: 'web_photo' | 'generated' | 'blueprint';
  candidacy_score?: number;
  sketch_diagram?: SketchDiagram;
  vessel?: string;
  tools?: string;
  steps?: string[];
  tip_title?: string;
  tip?: string;
  lesson_title?: string;
  lesson?: string;
  plating_level?: PlatingLevel;
}

export interface PlatingVariation {
  title: string;
  summary: string;
  archetype?: string;
  vessel: string;
  tools: string;
  garnish_Ingredients?: RecipeIngredient[];
  steps: string[];
  tip_title?: string;
  tip?: string;
  lesson_title?: string;
  lesson?: string;
  sketch_diagram: SketchDiagram;
  image_data?: string;
  source_kind?: 'web_photo' | 'generated' | 'blueprint';
  source_url?: string;
  source_credit?: string;
  candidacy_score?: number;
}

export type DishMatrix = Record<
  PlatingLevel,
  {
    time_per_plate: string;
    variations: Record<VariationKey, PlatingVariation>;
  }
>;

export interface OvenConfig {
  temp_f?: number;
  temp_c?: number;
  mode?: 'bake' | 'roast' | 'broil' | 'warm' | 'residual' | 'off';
  racks?: number;
}

export interface TaskSeed {
  id?: string;
  phase: PhaseKey | string;
  dish?: string;
  recipe_id?: string;
  station?: string;
  duration_minutes?: number;
  step_buffer_minutes?: number;
  step_buffer_note?: string;
  hands_mode?: HandsMode;
  offset?: number;
  finish_offset?: number;
  depends_on?: string[];
  before?: string[];
  critical_path?: boolean;
  is_buffer?: boolean;
  buffer_minutes?: number;
  timer_minutes?: number;
  timer_label?: string;
  context_mode?: 'tablescape' | 'recipe' | '';
  oven?: boolean | OvenConfig;
  text: string;
  substeps?: string[];
}

export interface EquipmentSeed {
  id?: string;
  item: string;
  category?: string;
  note?: string;
  specialty?: boolean;
  fallback?: string;
  for_dishes?: string[];
}

export interface RecipeSpec {
  id: string;
  course: CourseSlot | string;
  short_title?: string;
  title: string;
  subtitle?: string;
  base_guests?: number;
  prep_tags?: ('day_before' | 'day_of')[];
  make_ahead?: string;
  time_label?: string;
  plating_level?: PlatingLevel;
  source_url?: string;
  source_label?: string;
  origin_badge?: 'Curated' | 'CopyMeThat' | 'Web URL' | 'AI Original' | 'Custom';
  fixed_batch?: boolean;
  fixed_batch_label?: string;
  batch_note?: string;
  host_note?: string;
  allergens?: string[];
  specialty_gear?: EquipmentSeed[];
  ingredients: (RecipeIngredient | string)[];
  steps: RecipeStep[];
  tasks_seed?: TaskSeed[];
  plating?: RecipePlating;
  matrix?: DishMatrix;
}

export interface TablescapeOption {
  id: string;
  key: VariationKey;
  title: string;
  vibe: string;
  summary: string;
  linens_lighting: string;
  music_cue?: string;
  candle_offset: number;
  table_notes: string;
  pacing_steps: { offset: number; label: string; text: string }[];
  blueprint: TablescapeBlueprint;
  image_data?: string;
}

export interface DietarySwap {
  allergen: string;
  dishes: string;
  swap: string;
}

export interface ShoppingOverride {
  shopping_key?: string;
  match_key?: string;
  item?: string;
  qty?: number | string;
  unit?: string;
  note?: string;
  aisle?: string;
  buy_timing?: BuyTiming;
  in_pantry_default?: boolean;
  est_cost?: number;
  substitute?: string;
  fixed?: boolean;
  id?: string;
}

export interface BufferPolicy {
  enabled?: boolean;
  pre_arrival_minutes?: number;
  pre_serve_minutes?: number;
  pre_dessert_minutes?: number;
  min_total_minutes?: number;
  arrival_offset?: number;
  dessert_offset?: number;
}

export interface DinnerSpec {
  id?: string;
  title: string;
  subtitle?: string;
  date_label?: string;
  base_guests: number;
  guests: number;
  serve_time: string;
  serving_format?: string;
  make_ahead_pct?: number;
  stress_label?: string;
  target_budget?: string | { min?: number; max?: number; currency?: string; label?: string; sub?: string };
  exclusions?: string[];
  dietary_restrictions?: string[];
  dietary_swaps?: DietarySwap[];
  plating_focus?: string;
  oven_capacity?: {
    racks?: number;
    temp_tolerance_f?: number;
    min_temp_handoff_gap_minutes?: number;
  };
  buffer_policy?: BufferPolicy;
  tablescape?: Partial<TablescapeOption> & { status?: string; caption?: string };
  recipes: RecipeSpec[];
  consumables?: (RecipeIngredient | string)[];
  equipment?: EquipmentSeed[];
  missing_equipment?: (string | { item: string; fallback?: string })[];
  hosting_notes?: { title: string; text: string }[];
  tasks_seed?: TaskSeed[];
  timers?: { label: string; minutes: number }[];
  shopping_overrides?: ShoppingOverride[];
}

export interface ScheduledTask {
  id: string;
  when?: string;
  offset?: number;
  dish?: string;
  recipe_id?: string;
  station?: string;
  context_mode?: string;
  duration_minutes?: number;
  step_buffer_minutes?: number;
  step_buffer_note?: string;
  hands_mode?: HandsMode;
  is_buffer?: boolean;
  buffer_minutes?: number;
  critical_path?: boolean;
  timer_minutes?: number;
  timer_label?: string;
  text: string;
  substeps?: string[];
}

export interface TimelinePhase {
  phase_key: PhaseKey;
  title: string;
  tag: string;
  when_label?: string;
  start_offset?: number;
  end_offset?: number;
  tasks: ScheduledTask[];
}

export type SwimlaneTone = 'idle' | 'ok' | 'warn' | 'accent' | 'buffer';

export interface SwimlaneSlot {
  span: number;
  tone: SwimlaneTone;
  text: string;
  target_task_id?: string;
  task_ids?: string[];
}

export interface Swimlane {
  columns: { label: string; offset: number | null }[];
  rows: { station: string; slots: SwimlaneSlot[] }[];
}

export interface ShoppingItem {
  id: string;
  buy_timing: BuyTiming;
  in_pantry_default?: boolean;
  qty?: number;
  unit?: string;
  item: string;
  note?: string;
  substitute?: string;
  fixed?: boolean;
  est_cost: number;
}

export interface ShoppingAisle {
  aisle: string;
  items: ShoppingItem[];
}

export interface CompiledEquipment {
  id: string;
  item: string;
  category: string;
  note?: string;
  specialty?: boolean;
  missing?: boolean;
  fallback?: string;
}

export interface CompiledRecipe {
  id: string;
  course: string;
  short_title: string;
  title: string;
  prep_tags: ('day_before' | 'day_of')[];
  make_ahead: string;
  time_label: string;
  plating_level: PlatingLevel | string;
  ingredients: RecipeIngredient[];
  steps: RecipeStep[];
  plating: RecipePlating;
  fixed_batch?: boolean;
  fixed_batch_label?: string;
  batch_note?: string;
  host_note?: string;
  source_url?: string;
  source_label?: string;
  allergens: string[];
}

export interface CompiledPlan {
  id: string;
  title: string;
  subtitle: string;
  date_label: string;
  base_guests: number;
  serve_time: string;
  serving_format: string;
  make_ahead_pct: number;
  stress_label: string;
  oven_conflicts: number;
  oven_summary: string;
  solo_chef_conflicts: number;
  buffer_warnings?: string[];
  budget_target: string;
  budget_target_sub?: string;
  actual_spent: number;
  plating_focus?: string;
  shared_ingredients_summary: string;
  tablescape?: {
    title: string;
    status: string;
    summary: string;
    image_data?: string;
    caption?: string;
    candle_offset: number;
    table_notes?: string;
    pacing_steps?: { offset: number; label: string; text: string }[];
    blueprint?: TablescapeBlueprint;
  };
  dietary_swaps?: DietarySwap[];
  hosting_quick_notes?: { title: string; text: string }[];
  recipes: CompiledRecipe[];
  swimlane: Swimlane;
  timeline_phases: TimelinePhase[];
  shopping: ShoppingAisle[];
  equipment: CompiledEquipment[];
  timers: { label: string; minutes: number }[];
}

export interface ValidationIssue {
  code: string;
  severity: 'error' | 'warning';
  location: string;
  message: string;
}

export interface CompilationReport {
  schema_version: string;
  valid: boolean;
  hard_valid: boolean;
  base_guests_input: number;
  target_guests: number;
  serve_time: string;
  oven_conflicts: number;
  solo_chef_conflicts: number;
  total_buffer_minutes: number;
  phase_buffer_minutes: number;
  step_buffer_minutes: number;
  budget_audit: {
    est_to_buy: number;
    target_max: number | null;
    over_by: number;
    within_budget: boolean;
  };
  coverage: {
    total_recipe_ingredients: number;
    covered_ingredients: number;
    coverage_pct: number;
  };
  error_count: number;
  warning_count: number;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
}

export interface KitchenProfile {
  vessel_colors: VesselPaletteKey[];
  confirmed_specialty_gear: string[];
  oven_notes: string;
  recurring_guest_notes: string;
  plating_skill_bank: string[];
  hosted_dinners: {
    id: string;
    date: string;
    title: string;
    guests: number;
    courses_summary: string;
    actual_spent?: number;
  }[];
}

export interface PlatingSelection {
  level: PlatingLevel;
  variant: VariationKey;
  custom_image_data?: string;
  custom_photo_url?: string;
  decision_audit?: {
    passed: boolean;
    score: number;
    confidence: number;
    gates: Record<string, number>;
    summary: string;
  };
}

export interface ImportedLibraryRecipe {
  id: string;
  title: string;
  description: string;
  servings: string;
  source_url: string;
  source_label: string;
  tags: string[];
  rating: number;
  is_starred: boolean;
  made_this: boolean;
  ingredients: RecipeIngredient[];
  steps: RecipeStep[];
  notes: string;
}
