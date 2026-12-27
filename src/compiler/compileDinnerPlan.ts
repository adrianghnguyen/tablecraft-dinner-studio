import type {
  BuyTiming,
  CompilationReport,
  CompiledEquipment,
  CompiledPlan,
  CompiledRecipe,
  DietarySwap,
  DinnerSpec,
  HandsMode,
  OvenConfig,
  PhaseKey,
  RecipeIngredient,
  RecipeSpec,
  RecipeStep,
  ScheduledTask,
  ShoppingAisle,
  ShoppingItem,
  Swimlane,
  SwimlaneSlot,
  SwimlaneTone,
  TaskSeed,
  TimelinePhase,
  ValidationIssue,
} from '../types/plan';

const SCHEMA_VERSION = '2.0';

const CANONICAL_PHASES: readonly [PhaseKey, string][] = [
  ['day_before', 'Day-Before Prep'],
  ['day_of_prep', 'Day-Of Prep'],
  ['table_arrival', 'Table & Arrival'],
  ['cook_plate', 'Cook & Plate'],
  ['dessert', 'Dessert'],
];

const PHASE_ALIASES: Record<string, PhaseKey> = {
  day_before: 'day_before',
  'day-before': 'day_before',
  'd-1': 'day_before',
  d1: 'day_before',
  make_ahead: 'day_before',
  day_of_prep: 'day_of_prep',
  'day-of-prep': 'day_of_prep',
  day_of: 'day_of_prep',
  prep: 'day_of_prep',
  mise: 'day_of_prep',
  table_arrival: 'table_arrival',
  'table-arrival': 'table_arrival',
  table: 'table_arrival',
  arrival: 'table_arrival',
  welcome: 'table_arrival',
  hosting: 'table_arrival',
  cook_plate: 'cook_plate',
  'cook-plate': 'cook_plate',
  cook: 'cook_plate',
  service: 'cook_plate',
  serve: 'cook_plate',
  finish: 'cook_plate',
  mains: 'cook_plate',
  pass: 'cook_plate',
  dessert: 'dessert',
  sweets: 'dessert',
};

const BUY_TIMING_ALIASES: Record<string, BuyTiming> = {
  day_before: 'day_before',
  'day-before': 'day_before',
  'd-1': 'day_before',
  day_of_fresh: 'day_of_fresh',
  'day-of-fresh': 'day_of_fresh',
  day_of: 'day_of_fresh',
  'day-of': 'day_of_fresh',
  fresh: 'day_of_fresh',
  pantry_check: 'pantry_check',
  'pantry-check': 'pantry_check',
  pantry: 'pantry_check',
};

const VOLUME_TO_TSP: Record<string, number> = {
  tsp: 1,
  teaspoon: 1,
  teaspoons: 1,
  tbsp: 3,
  tablespoon: 3,
  tablespoons: 3,
  'fl oz': 6,
  cup: 48,
  cups: 48,
  pint: 96,
  pints: 96,
  quart: 192,
  quarts: 192,
  ml: 1 / 4.92892,
  milliliter: 1 / 4.92892,
  milliliters: 1 / 4.92892,
  l: 1000 / 4.92892,
  liter: 1000 / 4.92892,
  liters: 1000 / 4.92892,
};

const WEIGHT_TO_G: Record<string, number> = {
  g: 1,
  gram: 1,
  grams: 1,
  kg: 1000,
  kilogram: 1000,
  kilograms: 1000,
  oz: 28.3495,
  ounce: 28.3495,
  ounces: 28.3495,
  lb: 453.592,
  lbs: 453.592,
  pound: 453.592,
  pounds: 453.592,
};

const COUNT_UNIT_CANONICAL: Record<string, string> = {
  each: 'each',
  whole: 'each',
  piece: 'each',
  pieces: 'each',
  ear: 'ears',
  ears: 'ears',
  clove: 'cloves',
  cloves: 'cloves',
  stalk: 'stalks',
  stalks: 'stalks',
  bunch: 'bunch',
  bunches: 'bunch',
  leaf: 'leaves',
  leaves: 'leaves',
  sprig: 'sprigs',
  sprigs: 'sprigs',
  fillet: 'fillets',
  fillets: 'fillets',
  slice: 'slices',
  slices: 'slices',
  can: 'can',
  cans: 'can',
  bottle: 'bottle',
  bottles: 'bottle',
  jar: 'jar',
  jars: 'jar',
  pack: 'pack',
  packs: 'pack',
  bag: 'bag',
  bags: 'bag',
  roll: 'roll',
  rolls: 'roll',
  box: 'box',
  boxes: 'box',
  medium: 'medium',
  large: 'large',
  small: 'small',
  head: 'head',
  heads: 'head',
};

const DISCRETE_STORE_UNITS = new Set([
  'bottle',
  'bottles',
  'can',
  'cans',
  'bag',
  'bags',
  'pack',
  'packs',
  'jar',
  'jars',
  'roll',
  'rolls',
  'box',
  'boxes',
]);

const NON_SCALABLE_UNITS = new Set([
  'to taste',
  'pinch',
  'pinches',
  'dash',
  'dashes',
  'splash',
  'for garnish',
  'as needed',
]);

const WATER_ONLY_ITEMS = new Set([
  'water',
  'tap water',
  'warm water',
  'cold water',
  'hot water',
  'boiling water',
  'ice water',
]);

export const ALLERGEN_KEYWORDS: Record<string, readonly string[]> = {
  Shellfish: [
    'shrimp',
    'dried shrimp',
    'prawn',
    'crab',
    'lobster',
    'scallop',
    'clam',
    'mussel',
    'oyster',
    'squid',
    'calamari',
    'octopus',
    'crawfish',
    'crayfish',
    'shrimp paste',
    'langoustine',
  ],
  Fish: [
    'fish sauce',
    'salmon',
    'black cod',
    'cod',
    'tuna',
    'halibut',
    'trout',
    'anchovy',
    'anchovies',
    'bonito',
    'dashi',
    'mackerel',
    'sardine',
    'sea bass',
    'snapper',
    'branzino',
    'worcestershire',
  ],
  Peanuts: ['peanut', 'peanuts', 'peanut butter', 'peanut oil'],
  'Tree Nuts': [
    'almond',
    'almonds',
    'walnut',
    'walnuts',
    'cashew',
    'cashews',
    'pecan',
    'pecans',
    'pistachio',
    'pistachios',
    'hazelnut',
    'hazelnuts',
    'macadamia',
    'pine nut',
    'pine nuts',
    'chestnut',
  ],
  Pork: [
    'pork',
    'bacon',
    'pancetta',
    'prosciutto',
    'ham',
    'lard',
    'chorizo',
    'guanciale',
    'char siu',
  ],
  Gluten: [
    'flour',
    'all-purpose flour',
    'bread',
    'baguette',
    'bolillo',
    'brioche',
    'focaccia',
    'crostini',
    'cracker',
    'crackers',
    'pasta',
    'noodle',
    'ramen',
    'udon',
    'couscous',
    'farro',
    'spelt',
    'kamut',
    'bulgur',
    'freekeh',
    'orzo',
    'semolina',
    'seitan',
    'panko',
    'breadcrumb',
    'breadcrumbs',
    'soy sauce',
    'shoyu',
    'oyster sauce',
    'hoisin',
    'malt',
    'beer',
    'stout',
  ],
  Dairy: [
    'butter',
    'ghee',
    'milk',
    'condensed milk',
    'evaporated milk',
    'cream',
    'heavy cream',
    'creme fraiche',
    'crema',
    'sour cream',
    'buttermilk',
    'yogurt',
    'kefir',
    'cheese',
    'parmesan',
    'parmigiano',
    'pecorino',
    'romano',
    'gruyere',
    'fontina',
    'burrata',
    'mozzarella',
    'feta',
    'cotija',
    'queso',
    'oaxaca',
    'ricotta',
    'mascarpone',
    'paneer',
    'halloumi',
    'brie',
    'manchego',
    'gouda',
  ],
  Eggs: ['egg', 'eggs', 'egg yolk', 'egg yolks', 'egg white', 'mayonnaise', 'mayo', 'aioli'],
  Soy: [
    'soy sauce',
    'tamari',
    'shoyu',
    'miso',
    'tofu',
    'edamame',
    'tempeh',
    'hoisin',
    'soybean',
  ],
  Sesame: ['sesame', 'sesame oil', 'sesame seeds', 'tahini', 'gomashio'],
  Alcohol: [
    'wine',
    'prosecco',
    'champagne',
    'cava',
    'vermouth',
    'aperol',
    'campari',
    'gin',
    'vodka',
    'rum',
    'tequila',
    'mezcal',
    'whisky',
    'bourbon',
    'brandy',
    'cognac',
    'sake',
    'mirin',
    'shochu',
    'soju',
    'umeshu',
    'beer',
    'liqueur',
  ],
};

const UNICODE_FRACTIONS: Record<string, number> = {
  '¼': 0.25,
  '½': 0.5,
  '¾': 0.75,
  '⅐': 1 / 7,
  '⅑': 1 / 9,
  '⅒': 0.1,
  '⅓': 1 / 3,
  '⅔': 2 / 3,
  '⅕': 0.2,
  '⅖': 0.4,
  '⅗': 0.6,
  '⅘': 0.8,
  '⅙': 1 / 6,
  '⅚': 5 / 6,
  '⅛': 0.125,
  '⅜': 0.375,
  '⅝': 0.625,
  '⅞': 0.875,
};

const PASSIVE_STATION_KEYWORDS = ['fridge', 'refrigerator', 'freezer', 'chill', 'soak', 'marinate'];
const PASSIVE_TEXT_KEYWORDS = [
  'rest ',
  'resting',
  'chill',
  'chilling',
  'marinate',
  'soak',
  'steep',
  'braise unattended',
  'roast unattended',
  'bake unattended',
  'simmer gently unattended',
  'keep warm',
  'hold warm',
];
const ACTIVE_OVERRIDE_KEYWORDS = [
  'chop',
  'slice',
  'dice',
  'mince',
  'whisk',
  'sear',
  'plate',
  'assemble',
  'garnish',
  'pour',
  'toss',
  'flip',
  'baste',
  'broil',
  'torch',
  'unmold',
  'greet',
  'light candles',
];
const HIGH_RISK_ACTIVE_KEYWORDS = [
  'plate',
  'pass',
  'serve',
  'glaze',
  'sear',
  'fry',
  'saute',
  'caramelize',
  'unmold',
  'crisp',
  'broil',
  'torch',
];

export function foldText(text: string): string {
  return (text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function slugify(text: string, fallback = 'item'): string {
  const s = foldText(text)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return s || fallback;
}

export function slugDash(text: string, fallback = 'item'): string {
  const s = foldText(text)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return s || fallback;
}

export function parseServeTime(serveTime: string): [number, number] {
  const m = /^(\d{1,2}):(\d{2})$/.exec((serveTime || '').trim());
  if (!m) return [19, 30];
  const hh = Math.max(0, Math.min(23, Number(m[1])));
  const mm = Math.max(0, Math.min(59, Number(m[2])));
  return [hh, mm];
}

export function formatClockTime(serveTime: string, offsetMin: number | null | undefined): string {
  if (offsetMin === null || offsetMin === undefined || Number.isNaN(offsetMin)) {
    return 'Day-Before';
  }
  const [hh, mm] = parseServeTime(serveTime);
  let total = hh * 60 + mm + Math.round(offsetMin);
  while (total < 0) total += 1440;
  total = total % 1440;
  const h24 = Math.floor(total / 60);
  const mins = total % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(mins).padStart(2, '0')} ${suffix}`;
}

export function parseQuantity(raw: unknown): number | null {
  if (raw === null || raw === undefined || typeof raw === 'boolean') return null;
  if (typeof raw === 'number') return Number.isFinite(raw) && raw >= 0 ? raw : null;
  let str = String(raw).trim();
  if (!str) return null;

  for (const [glyph, val] of Object.entries(UNICODE_FRACTIONS)) {
    if (str === glyph) return val;
    if (str.includes(glyph)) {
      const prefix = str.replace(glyph, '').trim();
      const whole = prefix ? Number(prefix) : 0;
      if (Number.isFinite(whole)) return whole + val;
    }
  }

  // Range like "2-3" -> average
  const rangeMatch = /^(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)$/.exec(str);
  if (rangeMatch) {
    return (Number(rangeMatch[1]) + Number(rangeMatch[2])) / 2;
  }

  // Mixed fraction "1 1/2"
  const mixedMatch = /^(\d+)\s+(\d+)\s*\/\s*(\d+)$/.exec(str);
  if (mixedMatch && Number(mixedMatch[3]) !== 0) {
    return Number(mixedMatch[1]) + Number(mixedMatch[2]) / Number(mixedMatch[3]);
  }

  // Simple fraction "2/3"
  const fracMatch = /^(\d+)\s*\/\s*(\d+)$/.exec(str);
  if (fracMatch && Number(fracMatch[2]) !== 0) {
    return Number(fracMatch[1]) / Number(fracMatch[2]);
  }

  const num = Number(str);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

export function cleanQuantity(val: number | null | undefined): number | undefined {
  if (val === null || val === undefined || !Number.isFinite(val)) return undefined;
  if (Math.abs(val - Math.round(val)) < 0.015) return Math.round(val);
  const common = [0.125, 0.25, 1 / 3, 0.375, 0.5, 0.625, 2 / 3, 0.75, 0.875];
  const whole = Math.floor(val);
  const rem = val - whole;
  for (const c of common) {
    if (Math.abs(rem - c) < 0.02) {
      return Number((whole + c).toFixed(2));
    }
  }
  return Number(val.toFixed(2));
}

export function formatCulinaryQuantity(val: number | string | undefined): string {
  if (val === undefined || val === null || val === '') return '';
  const num = typeof val === 'number' ? val : parseQuantity(val);
  if (num === null) return String(val);
  const whole = Math.floor(num + 0.01);
  const rem = num - whole;
  if (Math.abs(rem) < 0.02) return String(whole);
  const glyphs: [number, string][] = [
    [0.125, '⅛'],
    [0.25, '¼'],
    [1 / 3, '⅓'],
    [0.375, '⅜'],
    [0.5, '½'],
    [0.625, '⅝'],
    [2 / 3, '⅔'],
    [0.75, '¾'],
    [0.875, '⅞'],
  ];
  for (const [target, glyph] of glyphs) {
    if (Math.abs(rem - target) < 0.03) {
      return whole > 0 ? `${whole} ${glyph}` : glyph;
    }
  }
  return String(Number(num.toFixed(2)));
}

export function scaleQuantity(
  qty: unknown,
  baseGuests: number,
  targetGuests: number,
  opts: { fixed?: boolean; unit?: string } = {},
): number | undefined {
  const parsed = parseQuantity(qty);
  if (parsed === null) return undefined;
  const unitLow = foldText(opts.unit || '');
  if (opts.fixed || NON_SCALABLE_UNITS.has(unitLow) || baseGuests <= 0) {
    return cleanQuantity(parsed);
  }
  const factor = targetGuests / baseGuests;
  return cleanQuantity(parsed * factor);
}

export function parseStringIngredient(raw: string): RecipeIngredient {
  const trimmed = (raw || '').trim().replace(/^[-•*]\s*/, '');
  if (!trimmed) return { item: '' };

  const match =
    /^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?(?:\s*[-–]\s*\d+(?:\.\d+)?)?|[¼½¾⅓⅔⅛⅜⅝⅞]|\d+\s*[¼½¾⅓⅔⅛⅜⅝⅞])\s+([a-zA-Z.]+\b)?\s*(.*)$/.exec(
      trimmed,
    );
  if (!match) {
    return { item: trimmed };
  }
  const qty = parseQuantity(match[1]);
  const candidateUnit = (match[2] || '').replace(/\.$/, '').toLowerCase();
  const rest = (match[3] || '').trim();

  const knownUnit =
    candidateUnit in VOLUME_TO_TSP ||
    candidateUnit in WEIGHT_TO_G ||
    candidateUnit in COUNT_UNIT_CANONICAL ||
    DISCRETE_STORE_UNITS.has(candidateUnit) ||
    ['pinch', 'dash', 'handful'].includes(candidateUnit);

  const fullRest = knownUnit ? rest : `${match[2] || ''} ${rest}`.trim();
  const [itemPart, ...noteParts] = fullRest.split(/,\s*|\s+\(([^)]+)\)/).filter(Boolean);
  return {
    qty: qty ?? undefined,
    unit: knownUnit ? candidateUnit : undefined,
    item: (itemPart || fullRest || trimmed).trim(),
    note: noteParts.length ? noteParts.join(', ').replace(/\)$/, '').trim() : undefined,
  };
}

function canonicalIngredientKey(item: string, explicitKey?: string): string {
  if (explicitKey && explicitKey.trim()) {
    return slugify(explicitKey);
  }
  let s = foldText(item)
    .replace(/\([^)]*\)/g, ' ')
    .replace(
      /\b(fresh|freshly|organic|large|medium|small|whole|finely|thinly|roughly|chopped|sliced|minced|diced|grated|peeled|crushed|toasted|unsalted|kosher|extra-virgin|extra virgin)\b/g,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim();
  if (s.length > 4 && s.endsWith('ies')) s = `${s.slice(0, -3)}y`;
  else if (s.length > 4 && s.endsWith('oes')) s = s.slice(0, -2);
  else if (s.length > 3 && s.endsWith('s') && !/(ss|us|is|grass|molasses)$/.test(s)) {
    s = s.slice(0, -1);
  }
  return slugify(s, 'ingredient');
}

function normalizePhaseKey(raw?: string): PhaseKey {
  const key = foldText(raw || '').replace(/\s+/g, '_');
  return PHASE_ALIASES[key] || 'day_of_prep';
}

function normalizeBuyTiming(raw?: string): BuyTiming | undefined {
  if (!raw) return undefined;
  const key = foldText(raw).replace(/\s+/g, '_');
  return BUY_TIMING_ALIASES[key];
}

function inferBuyTiming(item: string, aisle = ''): BuyTiming {
  const low = `${foldText(item)} ${foldText(aisle)}`;
  if (
    /\b(salt|pepper|oil|olive oil|neutral oil|sesame oil|soy sauce|fish sauce|vinegar|sugar|honey|flour|cornstarch|baking|spice|cumin|paprika|cinnamon|vanilla|foil|parchment|ice)\b/.test(
      low,
    )
  ) {
    return 'pantry_check';
  }
  if (
    /\b(baguette|crusty bread|fresh bread|fish|cod|salmon|halibut|shrimp|prawn|scallop|clam|mussel|cilantro|mint|basil|dill|parsley|chive|microgreen|berries|raspberry|strawberry|burrata|ice cream)\b/.test(
      low,
    )
  ) {
    return 'day_of_fresh';
  }
  return 'day_before';
}

function inferAisle(item: string, buyTiming: BuyTiming): string {
  if (buyTiming === 'pantry_check') return 'Pantry Staples & Consumables';
  const low = foldText(item);
  if (
    /\b(pork|beef|chicken|duck|lamb|sausage|bacon|pancetta|cod|salmon|halibut|fish|shrimp|prawn|scallop|tofu|tempeh)\b/.test(
      low,
    )
  ) {
    return 'Butcher & Seafood';
  }
  if (
    /\b(milk|cream|butter|cheese|burrata|feta|parmesan|pecorino|gruyere|yogurt|crema|egg|eggs)\b/.test(
      low,
    )
  ) {
    return 'Dairy & Eggs';
  }
  if (/\b(bread|baguette|brioche|bolillo|tortilla|cracker|pastry|tart)\b/.test(low)) {
    return 'Bakery';
  }
  if (
    /\b(wine|prosecco|vermouth|aperol|gin|mezcal|sake|yuzu|soda|tonic|sparkling|juice|espresso|coffee|tea)\b/.test(
      low,
    )
  ) {
    return 'Drinks & Bar';
  }
  if (
    /\b(miso|gochujang|tahini|nori|dashi|curry|coconut milk|broth|stock|bean|chickpea|tomato paste|capers|olives|noodle|rice|farro|pasta)\b/.test(
      low,
    )
  ) {
    return 'Specialty & Dry Goods';
  }
  return 'Produce & Fresh Herbs';
}

function defaultEstCost(item: string, buyTiming: BuyTiming, aisle: string): number {
  if (buyTiming === 'pantry_check') return 0;
  const low = `${foldText(item)} ${foldText(aisle)}`;
  if (/butcher|seafood/.test(low)) return 14.0;
  if (/drinks|bar|wine|prosecco|aperol|vermouth/.test(low)) return 12.0;
  if (/dairy|cheese|burrata/.test(low)) return 5.5;
  if (/bakery/.test(low)) return 4.5;
  if (/specialty/.test(low)) return 5.0;
  return 3.5;
}

function unitFamilyAndBase(unit: string): ['volume' | 'weight' | 'count' | 'none' | 'other', number, string] {
  const u = foldText(unit).replace(/\.$/, '');
  if (!u) return ['none', 1, ''];
  if (u in VOLUME_TO_TSP) return ['volume', VOLUME_TO_TSP[u], 'tsp'];
  if (u in WEIGHT_TO_G) return ['weight', WEIGHT_TO_G[u], 'g'];
  if (u in COUNT_UNIT_CANONICAL) return ['count', 1, COUNT_UNIT_CANONICAL[u]];
  return ['other', 1, u];
}

function formatBaseVolume(totalTsp: number, preferredUnit: string): [number, string] {
  const pref = foldText(preferredUnit);
  if (pref === 'ml' || pref === 'l' || pref === 'liter' || pref === 'liters') {
    const ml = totalTsp * 4.92892;
    if (ml >= 1000) return [cleanQuantity(ml / 1000) ?? 1, 'L'];
    return [Math.round(ml), 'ml'];
  }
  if (totalTsp >= 48) return [cleanQuantity(totalTsp / 48) ?? 1, totalTsp >= 72 ? 'cups' : 'cup'];
  if (totalTsp >= 3) return [cleanQuantity(totalTsp / 3) ?? 1, 'tbsp'];
  return [cleanQuantity(totalTsp) ?? 1, 'tsp'];
}

function formatBaseWeight(totalG: number, preferredUnit: string): [number, string] {
  const pref = foldText(preferredUnit);
  if (['lb', 'lbs', 'pound', 'pounds', 'oz', 'ounce', 'ounces'].includes(pref)) {
    const oz = totalG / 28.3495;
    if (oz >= 16) return [cleanQuantity(oz / 16) ?? 1, 'lb'];
    return [cleanQuantity(oz) ?? 1, 'oz'];
  }
  if (totalG >= 1000) return [cleanQuantity(totalG / 1000) ?? 1, 'kg'];
  return [Math.round(totalG), 'g'];
}

function approximateFractionLabel(ratio: number): string | null {
  for (let den = 2; den <= 8; den++) {
    const num = Math.round(ratio * den);
    if (num > 0 && num < den && Math.abs(num / den - ratio) <= 0.03) {
      const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
      const g = gcd(num, den);
      return `${num / g}/${den / g}`;
    }
  }
  return null;
}

export function detectAllergensInRecipe(recipe: {
  allergens?: string[];
  ingredients: (RecipeIngredient | string)[];
}): string[] {
  const found = new Set<string>(recipe.allergens || []);
  const hayParts: string[] = [];
  for (const ing of recipe.ingredients || []) {
    if (typeof ing === 'string') {
      hayParts.push(foldText(ing));
    } else if (ing && ing.item) {
      const noteLow = foldText(ing.note || '');
      if (/\b(gluten-free|dairy-free|vegan|alcohol-free|non-alcoholic|nut-free)\b/.test(noteLow)) {
        hayParts.push(foldText(ing.item));
      } else {
        hayParts.push(`${foldText(ing.item)} ${noteLow}`);
      }
    }
  }
  const haystack = ` ${hayParts.join(' | ')} `;
  for (const [allergen, keywords] of Object.entries(ALLERGEN_KEYWORDS)) {
    for (const kw of keywords) {
      const escaped = foldText(kw).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`);
      if (re.test(haystack)) {
        // Guard against "coconut milk/butter" triggering Dairy or Tree Nuts falsely when vegan
        if (allergen === 'Dairy' && (kw === 'milk' || kw === 'butter' || kw === 'cream')) {
          if (/\b(coconut milk|oat milk|almond milk|peanut butter|coconut cream)\b/.test(haystack) &&
              !new RegExp(`\\b(unsalted|salted|whole|heavy|sour|cultured)\\s+${escaped}\\b`).test(haystack)) {
            continue;
          }
        }
        found.add(allergen);
        break;
      }
    }
  }
  return Array.from(found);
}

function extractOvenSpec(task: { oven?: boolean | OvenConfig }): [boolean, number | null, string, number] {
  const ov = task.oven;
  if (!ov) return [false, null, '', 0];
  if (ov === true) return [true, 375, 'bake', 1];
  const cfg = ov as OvenConfig;
  const mode = foldText(cfg.mode || 'bake') || 'bake';
  let tempF: number | null = cfg.temp_f ?? null;
  if (tempF === null && cfg.temp_c !== undefined) {
    tempF = Math.round((cfg.temp_c * 9) / 5 + 32);
  }
  const racks = Math.max(1, Number(cfg.racks || 1));
  return [mode !== 'off', tempF, mode, racks];
}

export function inferHandsMode(task: Partial<TaskSeed>): HandsMode {
  if (task.is_buffer) return 'passive';
  if (task.hands_mode === 'active' || task.hands_mode === 'passive') return task.hands_mode;
  const [usesOven, , ovenMode] = extractOvenSpec(task);
  const stationLow = foldText(task.station || '');
  const textLow = foldText(task.text || '');
  const combined = `${stationLow} ${foldText(task.dish || '')} ${textLow}`;

  if (ovenMode === 'broil' || textLow.includes('watching')) return 'active';
  if (usesOven && ['bake', 'roast', 'warm', 'residual'].includes(ovenMode)) {
    if (!/\b(toss|build|plate|assemble|serve|slice|chop|load)\b/.test(textLow)) {
      return 'passive';
    }
  }
  const isPassive =
    PASSIVE_STATION_KEYWORDS.some((k) => stationLow.includes(k)) ||
    PASSIVE_TEXT_KEYWORDS.some((k) => combined.includes(k));
  const isActive = ACTIVE_OVERRIDE_KEYWORDS.some((k) => textLow.includes(k));
  if (isPassive && !isActive) return 'passive';
  return 'active';
}

export function defaultStepBuffer(
  task: Partial<TaskSeed>,
  targetGuests: number,
  handsMode: HandsMode,
): [number, string] {
  if (task.is_buffer || handsMode === 'passive') return [0, ''];
  const combined = `${foldText(task.station || '')} ${foldText(task.text || '')}`;
  const [usesOven, , ovenMode] = extractOvenSpec(task);
  const isHighRisk =
    Boolean(task.critical_path) ||
    usesOven ||
    HIGH_RISK_ACTIVE_KEYWORDS.some((k) => combined.includes(k));

  if (isHighRisk) {
    const mins = targetGuests >= 5 ? 5 : 4;
    let cue = 'pan recovery, heat adjustment & utensil wipe';
    if (usesOven || ovenMode === 'broil') {
      cue = 'oven handoff, carryover rest & tray reset';
    } else if (/\b(pass|plate|serve|unmold|build|assemble)\b/.test(combined)) {
      cue = 'plate rim wipe, garnish transfer & carry';
    }
    return [mins, `+${mins}m ${cue}`];
  }
  const mins = targetGuests >= 7 ? 4 : targetGuests >= 5 ? 3 : 2;
  let cue = 'board wipe, hand wash & mise clear';
  if (/\b(bar|drink|spritz|cocktail|pour|wine)\b/.test(combined)) {
    cue = 'pour reset & glassware check';
  } else if (/\b(table|candle|linen|hosting|reset)\b/.test(combined)) {
    cue = 'counter wipe & quick reset';
  }
  return [mins, `+${mins}m ${cue}`];
}

export function recommendedBufferDefaults(targetGuests: number): {
  pre_arrival_minutes: number;
  pre_serve_minutes: number;
  pre_dessert_minutes: number;
  min_total_minutes: number;
} {
  if (targetGuests >= 7) {
    return {
      pre_arrival_minutes: 12,
      pre_serve_minutes: 15,
      pre_dessert_minutes: 15,
      min_total_minutes: 30,
    };
  }
  if (targetGuests >= 5) {
    return {
      pre_arrival_minutes: 10,
      pre_serve_minutes: 12,
      pre_dessert_minutes: 12,
      min_total_minutes: 25,
    };
  }
  return {
    pre_arrival_minutes: 10,
    pre_serve_minutes: 10,
    pre_dessert_minutes: 10,
    min_total_minutes: 20,
  };
}

function normalizeRecipeSteps(rawSteps: RecipeStep[]): RecipeStep[] {
  const out: RecipeStep[] = [];
  for (const st of rawSteps || []) {
    if (typeof st === 'string') {
      const clean = st.trim();
      if (!clean) continue;
      // Split dense 3+ sentence prose walls into crisp { title, bullets[] } automatically
      const sentences = clean
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (sentences.length >= 3 && clean.length > 160) {
        out.push({
          title: sentences[0].replace(/[.!?]+$/, ''),
          bullets: sentences.slice(1),
        });
      } else {
        out.push(clean);
      }
    } else if (st && typeof st === 'object') {
      const title = String(st.title || '').trim();
      const bullets = Array.isArray(st.bullets)
        ? st.bullets.map((b) => String(b).trim()).filter(Boolean)
        : [];
      if (title || bullets.length) {
        out.push({ title: title || 'Method Step', bullets });
      }
    }
  }
  return out;
}

/**
 * Automatically synthesizes conflict-free solo-chef timeline tasks for any recipe
 * that does not already have explicit tasks in `spec.tasks_seed`.
 */
export function synthesizeTasksFromRecipes(recipes: RecipeSpec[], existingSeeds: TaskSeed[] = []): TaskSeed[] {
  const coveredRecipeIds = new Set(
    existingSeeds.map((t) => t.recipe_id).filter((id): id is string => Boolean(id)),
  );
  const generated: TaskSeed[] = [...existingSeeds];

  // Ensure a tablescape setup task exists if none is present
  const hasTableSetup = generated.some(
    (t) =>
      t.context_mode === 'tablescape' ||
      foldText(t.text).includes('candle') ||
      foldText(t.text).includes('set table'),
  );
  if (!hasTableSetup && recipes.length > 0) {
    generated.push({
      id: 't_auto_tablescape',
      phase: 'table_arrival',
      dish: 'Tablescape & Candles',
      station: 'Dining Table',
      context_mode: 'tablescape',
      duration_minutes: 8,
      hands_mode: 'active',
      text: 'Set linens, glassware & light candles',
      substeps: [
        'Stage plates by course at the pass.',
        'Fill water carafe, start playlist, and light candles.',
      ],
    });
  }

  recipes.forEach((rec, idx) => {
    const rid = rec.id || slugDash(rec.title, `dish-${idx + 1}`);
    if (rec.tasks_seed && rec.tasks_seed.length > 0 && !coveredRecipeIds.has(rid)) {
      for (const rt of rec.tasks_seed) {
        generated.push({
          ...rt,
          recipe_id: rt.recipe_id || rid,
          dish: rt.dish || rec.short_title || rec.title,
        });
      }
      coveredRecipeIds.add(rid);
      return;
    }
    if (coveredRecipeIds.has(rid)) return;

    const short = rec.short_title || rec.title;
    const courseLow = foldText(rec.course || '');
    const maLow = foldText(rec.make_ahead || '');
    const stepsText = (rec.steps || [])
      .map((s) => (typeof s === 'string' ? s : `${s.title} ${s.bullets.join(' ')}`))
      .join(' ');
    const stepsFold = foldText(stepsText);

    const isDayBefore =
      (rec.prep_tags || []).includes('day_before') ||
      /\b(day-before|d-1|overnight|chill 4|chill overnight|24 hr|day ahead)\b/.test(
        `${maLow} ${stepsFold}`,
      );

    // Detect oven temperature if recipe bakes/roasts
    const tempMatch = /(\d{3})\s*°?\s*f\b/i.exec(stepsText);
    const ovenTemp = tempMatch ? Number(tempMatch[1]) : null;

    if (courseLow.includes('dessert')) {
      generated.push({
        id: `t_auto_${slugify(rid)}_prep`,
        phase: isDayBefore ? 'day_before' : 'day_of_prep',
        recipe_id: rid,
        dish: short,
        station: ovenTemp ? 'Oven & Counter' : 'Prep Counter',
        duration_minutes: 20,
        hands_mode: 'active',
        text: isDayBefore ? `Prepare & chill ${short}` : `Prep ${short} base ahead`,
        substeps: [
          'Complete core dessert base and portion cleanly.',
          'Cover and refrigerate until dessert reset.',
        ],
      });
      generated.push({
        id: `t_auto_${slugify(rid)}_plate`,
        phase: 'dessert',
        recipe_id: rid,
        dish: short,
        station: 'Pass',
        context_mode: 'recipe',
        duration_minutes: 6,
        hands_mode: 'active',
        text: `Plate & serve ${short}`,
        substeps: [
          'Clear main plates and reset dessert spoons.',
          'Follow target blueprint pins and serve immediately.',
        ],
      });
    } else if (courseLow.includes('aperitif') || courseLow.includes('drink')) {
      generated.push({
        id: `t_auto_${slugify(rid)}_chill`,
        phase: 'day_of_prep',
        recipe_id: rid,
        dish: short,
        station: 'Fridge & Bar',
        duration_minutes: 6,
        hands_mode: 'active',
        text: `Chill glassware & stage ${short} garnishes`,
        substeps: ['Pre-slice citrus or aromatics and chill bottles.'],
      });
      generated.push({
        id: `t_auto_${slugify(rid)}_pour`,
        phase: 'table_arrival',
        recipe_id: rid,
        dish: short,
        station: 'Bar & Table',
        context_mode: 'recipe',
        duration_minutes: 5,
        hands_mode: 'active',
        text: `Pour ${short} as guests arrive`,
        substeps: ['Build over fresh ice and garnish crisp rims.'],
      });
    } else if (courseLow.includes('snack') || courseLow.includes('welcome') || courseLow.includes('starter')) {
      generated.push({
        id: `t_auto_${slugify(rid)}_prep`,
        phase: isDayBefore ? 'day_before' : 'day_of_prep',
        recipe_id: rid,
        dish: short,
        station: 'Prep Counter',
        duration_minutes: 12,
        hands_mode: 'active',
        text: `Prep ${short} components & garnish`,
        substeps: ['Portion elements so arrival assembly takes under 4 minutes.'],
      });
      generated.push({
        id: `t_auto_${slugify(rid)}_serve`,
        phase: 'table_arrival',
        recipe_id: rid,
        dish: short,
        station: 'Table & Pass',
        context_mode: 'recipe',
        duration_minutes: 4,
        hands_mode: 'active',
        text: `Plate & set out ${short}`,
        substeps: ['Finish texture/oil drizzle right as first drinks land.'],
      });
    } else {
      // Main or Counterpoint / Side
      generated.push({
        id: `t_auto_${slugify(rid)}_mise`,
        phase: isDayBefore ? 'day_before' : 'day_of_prep',
        recipe_id: rid,
        dish: short,
        station: 'Prep Counter',
        duration_minutes: 18,
        hands_mode: 'active',
        text: isDayBefore
          ? `Marinate / make-ahead prep for ${short}`
          : `Knife work, sauce & mise for ${short}`,
        substeps: [
          'Measure aromatics, sauces, and garnishes into labeled bowls.',
          'Wipe board clean before service window.',
        ],
      });

      if (ovenTemp && courseLow.includes('main')) {
        const loadId = `t_auto_${slugify(rid)}_load`;
        const roastId = `t_auto_${slugify(rid)}_roast`;
        generated.push({
          id: loadId,
          phase: 'day_of_prep',
          recipe_id: rid,
          dish: short,
          station: 'Oven',
          duration_minutes: 5,
          hands_mode: 'active',
          oven: { temp_f: ovenTemp, mode: 'roast', racks: 1 },
          text: `Preheat ${ovenTemp}°F & load ${short}`,
          substeps: ['Season evenly and slide onto center rack.'],
        });
        generated.push({
          id: roastId,
          phase: 'table_arrival',
          recipe_id: rid,
          dish: short,
          station: 'Oven',
          duration_minutes: 22,
          timer_minutes: 22,
          timer_label: `${short} roast`,
          hands_mode: 'passive',
          depends_on: [loadId],
          oven: { temp_f: ovenTemp, mode: 'roast', racks: 1 },
          text: `Roast ${short} hands-free`,
          substeps: ['Oven works unattended while you greet friends.'],
        });
        generated.push({
          id: `t_auto_${slugify(rid)}_plate`,
          phase: 'cook_plate',
          recipe_id: rid,
          dish: short,
          station: 'Pass',
          context_mode: 'recipe',
          duration_minutes: 6,
          hands_mode: 'active',
          critical_path: true,
          depends_on: [roastId],
          text: `Rest, glaze & plate ${short}`,
          substeps: [
            'Warm plates, check seasoning, and wipe rims.',
            'Follow blueprint placement pins and carry warm.',
          ],
        });
      } else {
        generated.push({
          id: `t_auto_${slugify(rid)}_finish`,
          phase: 'cook_plate',
          recipe_id: rid,
          dish: short,
          station: courseLow.includes('main') ? 'Stove & Pass' : 'Pass',
          context_mode: 'recipe',
          duration_minutes: courseLow.includes('main') ? 10 : 5,
          timer_minutes: courseLow.includes('main') ? 8 : undefined,
          timer_label: courseLow.includes('main') ? `${short} sear/finish` : undefined,
          hands_mode: 'active',
          critical_path: courseLow.includes('main'),
          text: courseLow.includes('main')
            ? `Finish heat & plate ${short}`
            : `Dress & plate ${short}`,
          substeps: [
            'Toss or sear right before service for peak texture.',
            'Arrange per blueprint pins and wipe rims clean.',
          ],
        });
      }
    }
  });

  return generated;
}

function parseBudgetSpec(
  rawBudget: DinnerSpec['target_budget'],
  targetGuests: number,
): [string, string, number | null] {
  if (!rawBudget) {
    const min = targetGuests * 18;
    const max = targetGuests * 25;
    return [`$${min}–$${max}`, `~$18–$25/guest`, max];
  }
  if (typeof rawBudget === 'string') {
    const nums = Array.from(rawBudget.matchAll(/(\d+(?:\.\d+)?)/g)).map((m) => Number(m[1]));
    const max = nums.length >= 2 ? nums[1] : nums.length === 1 ? nums[0] : null;
    const sub =
      max && targetGuests > 0 ? `~$${Math.round(max / targetGuests)}/guest ceiling` : '';
    return [rawBudget.trim(), sub, max];
  }
  const currency = rawBudget.currency || '$';
  const min = rawBudget.min ?? targetGuests * 18;
  const max = rawBudget.max ?? targetGuests * 25;
  const label = rawBudget.label || `${currency}${min}–${currency}${max}`;
  const sub =
    rawBudget.sub ||
    (targetGuests > 0
      ? `~${currency}${Math.round(min / targetGuests)}–${currency}${Math.round(max / targetGuests)}/ea`
      : '');
  return [label, sub, max];
}

function checkHardExclusions(
  plan: CompiledPlan,
  exclusions: string[],
  issues: ValidationIssue[],
): void {
  const cleanedTerms = exclusions
    .map((raw) =>
      foldText(raw)
        .replace(/^(strictly\s+no|no|without|avoid|exclude|zero)\s+/i, '')
        .trim(),
    )
    .filter((t) => t.length >= 2);

  if (!cleanedTerms.length) return;

  const isUnnegatedHit = (text: string, term: string): boolean => {
    const folded = foldText(text);
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(^|[^a-z0-9])(${escaped})([^a-z0-9]|$)`, 'g');
    let m: RegExpExecArray | null;
    while ((m = re.exec(folded)) !== null) {
      const start = m.index + m[1].length;
      const before = folded.slice(Math.max(0, start - 36), start);
      const after = folded.slice(start + m[2].length, start + m[2].length + 12);
      if (/(strictly\s+no|no|without|omit|skip|free\s+of|avoid|zero)\s+([a-z0-9-]+\s+(or|and)\s+)?$/.test(before)) {
        continue;
      }
      if (/^(-\s*free|\s+free)\b/.test(after)) {
        continue;
      }
      return true;
    }
    return false;
  };

  for (const term of cleanedTerms) {
    for (const r of plan.recipes) {
      for (const ing of r.ingredients) {
        if (isUnnegatedHit(ing.item, term)) {
          issues.push({
            code: 'hard_exclusion_violation',
            severity: 'error',
            location: `recipes(${r.id}).ingredients`,
            message: `Dish "${r.title}" contains excluded ingredient "${ing.item}" (violates hard exclusion "${term}").`,
          });
        }
      }
      for (const step of r.steps) {
        const stepStr = typeof step === 'string' ? step : `${step.title} ${step.bullets.join(' ')}`;
        if (isUnnegatedHit(stepStr, term)) {
          issues.push({
            code: 'hard_exclusion_violation',
            severity: 'error',
            location: `recipes(${r.id}).steps`,
            message: `Dish "${r.title}" method references excluded ingredient "${term}".`,
          });
        }
      }
    }
  }
}

function validateSketchDiagrams(plan: CompiledPlan, issues: ValidationIssue[]): void {
  const validVessels = new Set(['round', 'oval', 'bowl', 'platter', 'glass']);
  for (const r of plan.recipes) {
    const sd = r.plating?.sketch_diagram;
    if (!sd) continue;
    if (!validVessels.has(sd.vessel_shape)) {
      issues.push({
        code: 'invalid_sketch_diagram',
        severity: 'error',
        location: `recipes(${r.id}).plating.sketch_diagram`,
        message: `Invalid vessel_shape "${sd.vessel_shape}" on "${r.title}".`,
      });
    }
    if (!Array.isArray(sd.elements) || sd.elements.length === 0) {
      issues.push({
        code: 'invalid_sketch_diagram',
        severity: 'error',
        location: `recipes(${r.id}).plating.sketch_diagram`,
        message: `Plating blueprint on "${r.title}" must include at least 1 element.`,
      });
      continue;
    }
    const seenPins = new Set<number>();
    for (const el of sd.elements) {
      if (seenPins.has(el.pin)) {
        issues.push({
          code: 'invalid_sketch_diagram',
          severity: 'error',
          location: `recipes(${r.id}).plating.sketch_diagram`,
          message: `Duplicate blueprint pin ${el.pin} on "${r.title}".`,
        });
      }
      seenPins.add(el.pin);
      if (el.x < 0 || el.x > 320 || el.y < 0 || el.y > 220) {
        issues.push({
          code: 'invalid_sketch_diagram',
          severity: 'error',
          location: `recipes(${r.id}).plating.sketch_diagram`,
          message: `Blueprint pin ${el.pin} coordinates (${el.x}, ${el.y}) out of 320x220 canvas bounds on "${r.title}".`,
        });
      }
    }
  }
}

export function compileDinnerPlan(
  spec: DinnerSpec,
  opts: { autoBuffers?: boolean } = {},
): { plan: CompiledPlan; report: CompilationReport } {
  const autoBuffers = opts.autoBuffers !== false;
  const issues: ValidationIssue[] = [];

  const serveTime = (spec.serve_time || '19:30').trim();
  const specBaseGuests = Math.max(1, Math.round(Number(spec.base_guests || spec.guests || 4)));
  const targetGuests = Math.max(1, Math.round(Number(spec.guests || specBaseGuests || 4)));
  const title = (spec.title || 'Candlelit Dinner Night').trim();
  const planId = (spec.id || slugDash(title, 'dinner-plan')).trim();
  const exclusions = (spec.exclusions || []).filter((e) => e && e.trim());

  // 1. Compile scaled recipes + ingredient ledger
  interface LedgerEntry {
    recipe_id: string;
    recipe_short: string;
    canonical_key: string;
    item: string;
    qty?: number;
    unit: string;
    note: string;
    fixed: boolean;
    aisle: string;
    buy_timing?: BuyTiming;
    est_cost?: number;
    in_pantry_default?: boolean;
    split_share?: number | string;
    shopping_id: string;
    substitute: string;
    is_consumable?: boolean;
  }

  const compiledRecipes: CompiledRecipe[] = [];
  const ledger: LedgerEntry[] = [];
  const seenRecipeIds = new Set<string>();

  (spec.recipes || []).forEach((raw, idx) => {
    const recTitle = (raw.title || '').trim();
    if (!recTitle) {
      issues.push({
        code: 'missing_recipe_title',
        severity: 'error',
        location: `recipes[${idx}]`,
        message: 'Recipe is missing a title.',
      });
      return;
    }
    let rid = (raw.id || slugDash(recTitle, `dish-${idx + 1}`)).trim();
    if (seenRecipeIds.has(rid)) {
      rid = `${rid}-${idx + 1}`;
    }
    seenRecipeIds.add(rid);

    const recBase = Math.max(1, Math.round(Number(raw.base_guests || specBaseGuests)));
    const fixedBatch = Boolean(raw.fixed_batch);
    const shortTitle = (raw.short_title || recTitle).trim();
    const course = (raw.course || `Course ${idx + 1}`).trim();

    const compiledIngs: RecipeIngredient[] = [];
    for (const rawIng of raw.ingredients || []) {
      const ingObj = typeof rawIng === 'string' ? parseStringIngredient(rawIng) : { ...rawIng };
      const itemName = (ingObj.item || '').trim();
      if (!itemName) continue;

      const ingFixed = fixedBatch || Boolean(ingObj.fixed);
      const unit = (ingObj.unit || '').trim();
      const scaledQty = scaleQuantity(ingObj.qty, recBase, targetGuests, {
        fixed: ingFixed,
        unit,
      });

      const outIng: RecipeIngredient = { item: itemName };
      if (ingObj.group) outIng.group = ingObj.group.trim();
      if (scaledQty !== undefined) outIng.qty = scaledQty;
      if (unit) outIng.unit = unit;
      if (ingObj.note) outIng.note = ingObj.note.trim();
      if (ingObj.substitute) outIng.substitute = ingObj.substitute.trim();
      if (ingFixed) outIng.fixed = true;
      compiledIngs.push(outIng);

      if (!WATER_ONLY_ITEMS.has(foldText(itemName))) {
        const canonKey = canonicalIngredientKey(itemName, ingObj.shopping_key);
        let scaledCost: number | undefined;
        if (ingObj.est_cost !== undefined) {
          scaledCost = ingFixed
            ? Number(ingObj.est_cost.toFixed(2))
            : Number((ingObj.est_cost * (targetGuests / recBase)).toFixed(2));
        }
        ledger.push({
          recipe_id: rid,
          recipe_short: shortTitle,
          canonical_key: canonKey,
          item: itemName,
          qty: scaledQty,
          unit,
          note: (ingObj.note || '').trim(),
          fixed: ingFixed,
          aisle: (ingObj.aisle || '').trim(),
          buy_timing: normalizeBuyTiming(ingObj.buy_timing),
          est_cost: scaledCost,
          in_pantry_default: ingObj.in_pantry_default,
          split_share: ingObj.split_share,
          shopping_id: (ingObj.shopping_id || '').trim(),
          substitute: (ingObj.substitute || '').trim(),
        });
      }
    }

    const maLow = foldText(raw.make_ahead || '');
    const prepTags: ('day_before' | 'day_of')[] =
      raw.prep_tags && raw.prep_tags.length
        ? Array.from(new Set(raw.prep_tags))
        : /\b(day-before|d-1|overnight|day ahead)\b/.test(maLow)
          ? /\b(finish|day-of|serve|sear|broil)\b/.test(maLow)
            ? ['day_before', 'day_of']
            : ['day_before']
          : ['day_of'];

    const platingOut = raw.plating ? { ...raw.plating } : {};
    const platingLevel = platingOut.plating_level || raw.plating_level || 'Elevated';

    const sourceUrl = (raw.source_url || '').trim();
    if (sourceUrl && (!/^https?:\/\//i.test(sourceUrl) || sourceUrl.includes('grounding-api-redirect'))) {
      issues.push({
        code: 'invalid_source_url',
        severity: 'error',
        location: `recipes(${rid}).source_url`,
        message: `Invalid or redirect source_url on "${recTitle}".`,
      });
    }

    const compiledRec: CompiledRecipe = {
      id: rid,
      course,
      short_title: shortTitle,
      title: recTitle,
      prep_tags: prepTags,
      make_ahead: (raw.make_ahead || 'Day-Of prep').trim(),
      time_label: (raw.time_label || '25m').trim(),
      plating_level: platingLevel,
      ingredients: compiledIngs,
      steps: normalizeRecipeSteps(raw.steps || []),
      plating: platingOut,
      allergens: detectAllergensInRecipe({
        allergens: raw.allergens,
        ingredients: compiledIngs,
      }),
    };
    if (fixedBatch) {
      compiledRec.fixed_batch = true;
      compiledRec.fixed_batch_label =
        raw.fixed_batch_label || `Makes ${recBase}–${recBase + 2} (fixed batch)`;
    }
    if (raw.batch_note) compiledRec.batch_note = raw.batch_note.trim();
    if (raw.host_note) compiledRec.host_note = raw.host_note.trim();
    if (sourceUrl && /^https?:\/\//i.test(sourceUrl) && !sourceUrl.includes('grounding-api-redirect')) {
      compiledRec.source_url = sourceUrl;
    }
    if (raw.source_label) {
      compiledRec.source_label = raw.source_label.trim();
    } else {
      compiledRec.source_label = raw.origin_badge === 'CopyMeThat' ? 'CopyMeThat Library' : 'House Original';
    }

    compiledRecipes.push(compiledRec);
  });

  // 2. Consolidate atomic shopping list + 100% coverage assertion
  const totalRecipeIngredients = ledger.length;
  const groupsOrder: string[] = [];
  const grouped = new Map<string, LedgerEntry[]>();
  for (const entry of ledger) {
    if (!grouped.has(entry.canonical_key)) {
      groupsOrder.push(entry.canonical_key);
      grouped.set(entry.canonical_key, []);
    }
    grouped.get(entry.canonical_key)!.push(entry);
  }

  for (const rawC of spec.consumables || []) {
    const cObj = typeof rawC === 'string' ? { item: rawC } : rawC;
    const itemName = (cObj.item || '').trim();
    if (!itemName) continue;
    const cFixed = cObj.fixed !== false;
    const unit = (cObj.unit || '').trim();
    const scaledQty = scaleQuantity(cObj.qty, specBaseGuests, targetGuests, {
      fixed: cFixed,
      unit,
    });
    const key = canonicalIngredientKey(itemName, cObj.shopping_key);
    const entry: LedgerEntry = {
      recipe_id: '__consumable__',
      recipe_short: 'Hosting Consumable',
      canonical_key: key,
      item: itemName,
      qty: scaledQty,
      unit,
      note: (cObj.note || '').trim(),
      fixed: cFixed,
      aisle: (cObj.aisle || 'Pantry Staples & Consumables').trim(),
      buy_timing: normalizeBuyTiming(cObj.buy_timing) || 'pantry_check',
      est_cost: cObj.est_cost,
      in_pantry_default: cObj.in_pantry_default,
      shopping_id: (cObj.shopping_id || '').trim(),
      substitute: (cObj.substitute || '').trim(),
      is_consumable: true,
    };
    if (!grouped.has(key)) {
      groupsOrder.push(key);
      grouped.set(key, []);
    }
    grouped.get(key)!.push(entry);
  }

  const overridesByKey = new Map<string, NonNullable<DinnerSpec['shopping_overrides']>[number]>();
  for (const ov of spec.shopping_overrides || []) {
    const k = canonicalIngredientKey(ov.item || '', ov.shopping_key || ov.match_key);
    overridesByKey.set(k, ov);
  }

  const aisleBuckets = new Map<string, ShoppingItem[]>();
  const aisleOrder: string[] = [];
  const sharedNotes: string[] = [];
  const usedShopIds = new Set<string>();
  let coveredRecipeIngredients = 0;

  for (const key of groupsOrder) {
    const entries = grouped.get(key)!;
    const ov = overridesByKey.get(key);
    const displayItem = (ov?.item || entries[0].item).trim();

    if (/\s\+\s/.test(displayItem)) {
      issues.push({
        code: 'bundled_shopping_line',
        severity: 'error',
        location: `shopping(${key})`,
        message: `Bundled mega-line "${displayItem}" detected; keep shopping items atomic.`,
      });
    }

    const recipeEntries = entries.filter((e) => !e.is_consumable);
    coveredRecipeIngredients += recipeEntries.length;
    const distinctRecipes = Array.from(new Set(recipeEntries.map((e) => e.recipe_id)));
    const isShared = distinctRecipes.length >= 2;

    const explicitTimings = entries.map((e) => e.buy_timing).filter((t): t is BuyTiming => Boolean(t));
    const buyTiming: BuyTiming =
      normalizeBuyTiming(ov?.buy_timing) ||
      (explicitTimings.includes('day_of_fresh')
        ? 'day_of_fresh'
        : explicitTimings.includes('day_before')
          ? 'day_before'
          : explicitTimings.includes('pantry_check')
            ? 'pantry_check'
            : inferBuyTiming(displayItem, entries.find((e) => e.aisle)?.aisle || ''));

    const aisle =
      ov?.aisle?.trim() ||
      entries.find((e) => e.aisle)?.aisle ||
      inferAisle(displayItem, buyTiming);

    const numericEntries = entries.filter((e) => e.qty !== undefined);
    const families = new Set(numericEntries.map((e) => unitFamilyAndBase(e.unit)[0]));
    const canonUnits = new Set(numericEntries.map((e) => unitFamilyAndBase(e.unit)[2]));

    let totalQty: number | undefined;
    let totalUnit = '';
    let splitNote = '';

    if (
      numericEntries.length > 0 &&
      families.size === 1 &&
      (families.has('volume') ||
        families.has('weight') ||
        families.has('none') ||
        canonUnits.size === 1)
    ) {
      const fam = Array.from(families)[0];
      let totalBase = 0;
      const perRecipeBase = new Map<string, { short: string; val: number }>();
      const prefUnit = numericEntries[0].unit;

      for (const e of numericEntries) {
        const [, factor] = unitFamilyAndBase(e.unit);
        const baseVal = (e.qty || 0) * factor;
        totalBase += baseVal;
        if (!e.is_consumable) {
          const prev = perRecipeBase.get(e.recipe_id) || { short: e.recipe_short, val: 0 };
          perRecipeBase.set(e.recipe_id, { short: prev.short, val: prev.val + baseVal });
        }
      }

      if (fam === 'volume') {
        [totalQty, totalUnit] = formatBaseVolume(totalBase, prefUnit);
      } else if (fam === 'weight') {
        [totalQty, totalUnit] = formatBaseWeight(totalBase, prefUnit);
      } else {
        totalQty = cleanQuantity(totalBase);
        totalUnit = prefUnit;
      }

      if (isShared && totalBase > 0) {
        const fracParts: string[] = [];
        let allClean = true;
        for (const { short, val } of perRecipeBase.values()) {
          const lbl = approximateFractionLabel(val / totalBase);
          if (!lbl) {
            allClean = false;
            break;
          }
          fracParts.push(`${lbl} ${short}`);
        }
        if (allClean && fracParts.length) {
          splitNote = fracParts.join(', ');
        } else {
          splitNote = recipeEntries
            .map((e) =>
              e.qty !== undefined
                ? `${formatCulinaryQuantity(e.qty)}${e.unit ? ` ${e.unit}` : ''} ${e.recipe_short}`
                : e.recipe_short,
            )
            .join(', ');
        }
      }
    } else if (numericEntries.length > 0) {
      totalQty = numericEntries[0].qty;
      totalUnit = numericEntries[0].unit;
      if (isShared) {
        splitNote = recipeEntries
          .map((e) =>
            e.qty !== undefined
              ? `${formatCulinaryQuantity(e.qty)}${e.unit ? ` ${e.unit}` : ''} ${e.recipe_short}`
              : e.recipe_short,
          )
          .join(', ');
      }
    } else if (isShared) {
      splitNote = Array.from(new Set(recipeEntries.map((e) => e.recipe_short))).join(' + ');
    }

    if (ov?.qty !== undefined) {
      const ovQ = parseQuantity(ov.qty);
      if (ovQ !== null) totalQty = cleanQuantity(ovQ);
    }
    if (ov?.unit) totalUnit = ov.unit.trim();

    let note = (ov?.note || '').trim();
    if (!note) {
      if (splitNote) {
        note = splitNote;
        sharedNotes.push(`${displayItem} (${splitNote})`);
      } else {
        const singleNote = entries.find((e) => e.note)?.note || '';
        const dishTag = recipeEntries[0]?.recipe_short || '';
        note = singleNote || (dishTag && buyTiming === 'pantry_check' ? dishTag : '');
      }
    } else if (isShared) {
      sharedNotes.push(`${displayItem} (${note})`);
    }

    // Round up discrete store-package units
    if (
      totalQty !== undefined &&
      totalQty > 0 &&
      DISCRETE_STORE_UNITS.has(foldText(totalUnit)) &&
      Math.abs(totalQty - Math.round(totalQty)) >= 0.01
    ) {
      const exact = totalQty;
      totalQty = Math.ceil(totalQty);
      const cue = `recipe uses ${exact}`;
      if (!note.toLowerCase().includes(cue)) {
        note = note ? `${note} · ${cue}` : cue;
      }
    }

    let shopId = ov?.id || entries.find((e) => e.shopping_id)?.shopping_id || `sh_${key}`;
    let suffix = 2;
    while (usedShopIds.has(shopId)) {
      shopId = `sh_${key}_${suffix++}`;
    }
    usedShopIds.add(shopId);

    const explicitCosts = entries
      .map((e) => e.est_cost)
      .filter((c): c is number => c !== undefined);
    const estCost =
      ov?.est_cost !== undefined
        ? ov.est_cost
        : explicitCosts.length > 0
          ? Number(explicitCosts.reduce((a, b) => a + b, 0).toFixed(2))
          : defaultEstCost(displayItem, buyTiming, aisle);

    const explicitPantry = entries
      .map((e) => e.in_pantry_default)
      .filter((p): p is boolean => p !== undefined);
    const inPantry =
      ov?.in_pantry_default !== undefined
        ? ov.in_pantry_default
        : explicitPantry.length > 0
          ? explicitPantry.every(Boolean)
          : buyTiming === 'pantry_check';

    const substitute =
      ov?.substitute?.trim() || entries.find((e) => e.substitute)?.substitute || '';

    const shopItem: ShoppingItem = {
      id: shopId,
      buy_timing: buyTiming,
      item: displayItem,
      est_cost: Number(Math.max(0, estCost).toFixed(2)),
    };
    if (inPantry) shopItem.in_pantry_default = true;
    if (totalQty !== undefined) shopItem.qty = totalQty;
    if (totalUnit) shopItem.unit = totalUnit;
    if (note) shopItem.note = note;
    if (substitute) shopItem.substitute = substitute;
    if (buyTiming === 'pantry_check' || entries.every((e) => e.fixed)) {
      shopItem.fixed = true;
    }

    if (!aisleBuckets.has(aisle)) {
      aisleOrder.push(aisle);
      aisleBuckets.set(aisle, []);
    }
    aisleBuckets.get(aisle)!.push(shopItem);
  }

  const shopping: ShoppingAisle[] = aisleOrder.map((aisle) => ({
    aisle,
    items: aisleBuckets.get(aisle)!,
  }));

  // 3. Compile equipment + missing specialty gear fallbacks + Stage 2 plating tools
  const missingMap = new Map<string, string>();
  for (const m of spec.missing_equipment || []) {
    if (typeof m === 'string') {
      missingMap.set(foldText(m), 'Use standard skillet, pot, or spoon fallback.');
    } else if (m && m.item) {
      missingMap.set(
        foldText(m.item),
        m.fallback || 'Use standard kitchen gear fallback.',
      );
    }
  }

  const rawEquip = [...(spec.equipment || [])];
  for (const rec of spec.recipes || []) {
    for (const sg of rec.specialty_gear || []) {
      if (!rawEquip.some((e) => foldText(e.item) === foldText(sg.item))) {
        rawEquip.push({
          ...sg,
          specialty: sg.specialty !== false,
          note: sg.note || `For ${rec.short_title || rec.title}`,
        });
      }
    }
    if (rec.plating?.vessel && !rawEquip.some((e) => foldText(e.item) === foldText(rec.plating!.vessel!))) {
      rawEquip.push({
        item: rec.plating.vessel,
        category: 'Serving Ware & Vessels',
        note: `For ${rec.short_title || rec.title}`,
      });
    }
  }

  const usedEqIds = new Set<string>();
  const equipment: CompiledEquipment[] = rawEquip.map((eq, idx) => {
    let eid = eq.id || `eq_${slugify(eq.item, `gear_${idx + 1}`)}`;
    let n = 2;
    while (usedEqIds.has(eid)) eid = `${eid}_${n++}`;
    usedEqIds.add(eid);

    const itemFold = foldText(eq.item);
    const isMissing = missingMap.has(itemFold);
    const fallback =
      (isMissing ? missingMap.get(itemFold) : undefined) || eq.fallback || undefined;
    return {
      id: eid,
      item: eq.item.trim(),
      category: (eq.category || (eq.specialty ? 'Specialty Equipment' : 'Kitchen & Pass Gear')).trim(),
      note: eq.note?.trim(),
      specialty: Boolean(eq.specialty || isMissing),
      missing: isMissing || undefined,
      fallback,
    };
  });

  // 4. Synthesize + schedule tasks backward from serve_time, serialize active hands, inject Buffer Lines
  const allSeeds = synthesizeTasksFromRecipes(spec.recipes || [], spec.tasks_seed || []);

  interface InternalTask {
    id: string;
    _phase_key: PhaseKey;
    _order_idx: number;
    _duration_minutes: number;
    _step_buffer_minutes: number;
    _effective_slot_minutes: number;
    _deps: string[];
    _before: string[];
    _pinned: boolean;
    _explicit_offset: number | null;
    _explicit_finish: number | null;
    offset: number | null;
    when: string;
    dish: string;
    recipe_id: string;
    station: string;
    context_mode: string;
    hands_mode: HandsMode;
    step_buffer_note: string;
    critical_path: boolean;
    is_buffer: boolean;
    buffer_minutes: number | null;
    timer_minutes: number | null;
    timer_label: string;
    oven?: boolean | OvenConfig;
    text: string;
    substeps: string[];
  }

  const tasksById = new Map<string, InternalTask>();
  const orderedIds: string[] = [];
  const phaseCounters: Record<string, number> = {};

  allSeeds.forEach((raw, idx) => {
    const text = (raw.text || '').trim();
    if (!text) return;
    const phaseKey = normalizePhaseKey(raw.phase);
    phaseCounters[phaseKey] = (phaseCounters[phaseKey] || 0) + 1;
    let tid = (raw.id || `t_${phaseKey}_${phaseCounters[phaseKey]}`).trim();
    let sfx = 2;
    while (tasksById.has(tid)) tid = `${tid}_${sfx++}`;

    const dur = Math.max(
      0,
      Math.round(
        Number(
          raw.duration_minutes ??
            (raw.is_buffer ? raw.buffer_minutes : raw.timer_minutes) ??
            5,
        ),
      ),
    );
    const handsMode = inferHandsMode(raw);
    const [defBuf, defNote] = defaultStepBuffer(raw, targetGuests, handsMode);
    const stepBuf =
      raw.step_buffer_minutes !== undefined
        ? Math.max(0, Math.round(raw.step_buffer_minutes))
        : defBuf;
    const stepNote =
      raw.step_buffer_note?.trim() || (stepBuf > 0 ? defNote || `+${stepBuf}m step cushion` : '');
    const isBuffer = Boolean(raw.is_buffer);
    const bufMins = isBuffer ? Math.max(1, Math.round(Number(raw.buffer_minutes ?? dur ?? 10))) : null;

    const explicitOffset = raw.offset !== undefined ? Math.round(raw.offset) : null;
    const explicitFinish = raw.finish_offset !== undefined ? Math.round(raw.finish_offset) : null;

    const rec: InternalTask = {
      id: tid,
      _phase_key: phaseKey,
      _order_idx: idx,
      _duration_minutes: dur,
      _step_buffer_minutes: stepBuf,
      _effective_slot_minutes: isBuffer ? (bufMins ?? 10) : dur + stepBuf,
      _deps: [...(raw.depends_on || [])],
      _before: [...(raw.before || [])],
      _pinned: explicitOffset !== null || explicitFinish !== null,
      _explicit_offset: explicitOffset,
      _explicit_finish: explicitFinish,
      offset: explicitOffset,
      when: phaseKey === 'day_before' ? 'Day-Before' : '',
      dish: (raw.dish || '').trim(),
      recipe_id: (raw.recipe_id || '').trim(),
      station: (raw.station || '').trim(),
      context_mode: (raw.context_mode || '').trim(),
      hands_mode: handsMode,
      step_buffer_note: stepNote,
      critical_path: Boolean(raw.critical_path),
      is_buffer: isBuffer,
      buffer_minutes: bufMins,
      timer_minutes: raw.timer_minutes ? Math.round(raw.timer_minutes) : null,
      timer_label: (raw.timer_label || '').trim(),
      oven: raw.oven,
      text,
      substeps: (raw.substeps || []).map((s) => s.trim()).filter(Boolean),
    };
    tasksById.set(tid, rec);
    orderedIds.push(tid);
  });

  // Build DAG
  const adj = new Map<string, string[]>();
  const predecessors = new Map<string, string[]>();
  const indeg = new Map<string, number>();
  for (const tid of orderedIds) {
    adj.set(tid, []);
    predecessors.set(tid, []);
    indeg.set(tid, 0);
  }
  for (const tid of orderedIds) {
    const t = tasksById.get(tid)!;
    for (const b of t._before) {
      if (tasksById.has(b) && !tasksById.get(b)!._deps.includes(tid)) {
        tasksById.get(b)!._deps.push(tid);
      }
    }
  }
  for (const tid of orderedIds) {
    const t = tasksById.get(tid)!;
    for (const dep of t._deps) {
      if (!tasksById.has(dep) || dep === tid) continue;
      adj.get(dep)!.push(tid);
      predecessors.get(tid)!.push(dep);
      indeg.set(tid, (indeg.get(tid) || 0) + 1);
    }
  }

  const queue = orderedIds.filter((tid) => (indeg.get(tid) || 0) === 0);
  const topo: string[] = [];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    topo.push(curr);
    for (const nxt of adj.get(curr)!) {
      indeg.set(nxt, indeg.get(nxt)! - 1);
      if (indeg.get(nxt) === 0) queue.push(nxt);
    }
  }
  if (topo.length !== orderedIds.length) {
    issues.push({
      code: 'dependency_cycle',
      severity: 'error',
      location: 'tasks_seed',
      message: 'Circular task dependency detected in timeline tasks.',
    });
    topo.splice(0, topo.length, ...orderedIds);
  }

  const bp = spec.buffer_policy || {};
  const bpDefaults = recommendedBufferDefaults(targetGuests);
  const bpEnabled = autoBuffers && bp.enabled !== false;
  const preArrivalBuf = bpEnabled ? Math.max(0, bp.pre_arrival_minutes ?? bpDefaults.pre_arrival_minutes) : 0;
  const preServeBuf = bpEnabled ? Math.max(0, bp.pre_serve_minutes ?? bpDefaults.pre_serve_minutes) : 0;
  const preDessertBuf = bpEnabled ? Math.max(0, bp.pre_dessert_minutes ?? bpDefaults.pre_dessert_minutes) : 0;
  const arrivalAnchor = bp.arrival_offset ?? -30;
  const dessertAnchor = bp.dessert_offset ?? 45;

  for (const tid of topo) {
    const t = tasksById.get(tid)!;
    if (t._explicit_offset !== null) t.offset = t._explicit_offset;
    else if (t._explicit_finish !== null) t.offset = t._explicit_finish - t._effective_slot_minutes;
  }

  const phaseBuckets: Record<PhaseKey, string[]> = {
    day_before: [],
    day_of_prep: [],
    table_arrival: [],
    cook_plate: [],
    dessert: [],
  };
  for (const tid of orderedIds) {
    phaseBuckets[tasksById.get(tid)!._phase_key].push(tid);
  }

  // Backward schedule cook_plate from serve_time (0)
  let cursorCook = 0;
  for (const tid of [...phaseBuckets.cook_plate].reverse()) {
    const t = tasksById.get(tid)!;
    if (t.offset !== null) {
      if (t.hands_mode === 'active') cursorCook = Math.min(cursorCook, t.offset);
      continue;
    }
    const nightSuccs = adj
      .get(tid)!
      .map((s) => tasksById.get(s)!)
      .filter((s) => s._phase_key !== 'day_before' && s.offset !== null);
    let targetEnd = nightSuccs.length
      ? Math.min(...nightSuccs.map((s) => s.offset!))
      : cursorCook;
    if (t.hands_mode === 'active') {
      targetEnd = Math.min(targetEnd, cursorCook);
      t.offset = targetEnd - Math.max(4, t._effective_slot_minutes);
      cursorCook = t.offset;
    } else {
      t.offset = targetEnd - Math.max(4, t._effective_slot_minutes);
    }
  }

  // Propagate backward to predecessors
  for (const tid of [...topo].reverse()) {
    const t = tasksById.get(tid)!;
    if (t._phase_key === 'day_before' || t.offset !== null) continue;
    const nightSuccs = adj
      .get(tid)!
      .map((s) => tasksById.get(s)!)
      .filter((s) => s._phase_key !== 'day_before' && s.offset !== null);
    if (nightSuccs.length) {
      t.offset = Math.min(...nightSuccs.map((s) => s.offset!)) - t._effective_slot_minutes;
    }
  }

  const cookOffsets = phaseBuckets.cook_plate
    .map((id) => tasksById.get(id)!.offset)
    .filter((o): o is number => o !== null);
  const cookStart = cookOffsets.length ? Math.min(...cookOffsets) : -18;

  // Schedule table_arrival before cookStart - preServeBuf
  let cursorArr = Math.min(cookStart - preServeBuf, arrivalAnchor + 10);
  for (const tid of [...phaseBuckets.table_arrival].reverse()) {
    const t = tasksById.get(tid)!;
    if (t.offset !== null) {
      if (t.hands_mode === 'active') cursorArr = Math.min(cursorArr, t.offset);
      continue;
    }
    const slotLen = Math.max(5, t._effective_slot_minutes);
    t.offset = cursorArr - slotLen;
    if (t.hands_mode === 'active') cursorArr = t.offset;
  }

  // Schedule day_of_prep before earliest table_arrival - preArrivalBuf
  const arrOffsets = phaseBuckets.table_arrival
    .map((id) => tasksById.get(id)!.offset)
    .filter((o): o is number => o !== null);
  const earliestArr = arrOffsets.length ? Math.min(...arrOffsets) : arrivalAnchor;
  let cursorPrep = Math.min(earliestArr - preArrivalBuf, cookStart - preServeBuf - preArrivalBuf, -45);
  for (const tid of [...phaseBuckets.day_of_prep].reverse()) {
    const t = tasksById.get(tid)!;
    if (t.offset !== null) {
      if (t.hands_mode === 'active') cursorPrep = Math.min(cursorPrep, t.offset);
      continue;
    }
    const slotLen = Math.max(5, t._effective_slot_minutes);
    t.offset = cursorPrep - slotLen;
    if (t.hands_mode === 'active') cursorPrep = t.offset;
  }

  // Schedule dessert forward from dessertAnchor + preDessertBuf
  let cursorDes = dessertAnchor + (bpEnabled ? 0 : 0);
  for (const tid of phaseBuckets.dessert) {
    const t = tasksById.get(tid)!;
    if (t.offset !== null) {
      if (t.hands_mode === 'active') {
        cursorDes = Math.max(cursorDes, t.offset + Math.max(5, t._effective_slot_minutes));
      }
      continue;
    }
    t.offset = cursorDes;
    if (t.hands_mode === 'active') {
      cursorDes = t.offset + Math.max(5, t._effective_slot_minutes);
    }
  }

  // Enforce DAG dependency ordering & active-hands serialization across all dinner-night tasks
  for (const tid of [...topo].reverse()) {
    const t = tasksById.get(tid)!;
    if (t._phase_key === 'day_before' || t.offset === null) continue;
    for (const depId of predecessors.get(tid)!) {
      const dep = tasksById.get(depId)!;
      if (dep._phase_key === 'day_before' || dep.offset === null) continue;
      const depEnd = dep.offset + dep._effective_slot_minutes;
      if (depEnd > t.offset && !dep._pinned) {
        dep.offset = t.offset - dep._effective_slot_minutes;
      }
    }
  }

  const nightActive = orderedIds
    .map((id) => tasksById.get(id)!)
    .filter((t) => t._phase_key !== 'day_before' && !t.is_buffer && t.hands_mode === 'active' && t.offset !== null)
    .sort((a, b) => a.offset! - b.offset! || a._order_idx - b._order_idx);

  for (let i = nightActive.length - 2; i >= 0; i--) {
    const curr = nightActive[i];
    const next = nightActive[i + 1];
    if (curr._pinned) continue;
    const currEnd = curr.offset! + curr._effective_slot_minutes;
    if (currEnd > next.offset!) {
      curr.offset = next.offset! - curr._effective_slot_minutes;
    }
  }

  // Auto-tag critical path on cook_plate tasks reaching serve_time or oven tasks
  for (const tid of orderedIds) {
    const t = tasksById.get(tid)!;
    if (t.is_buffer || t._phase_key !== 'cook_plate' || t.critical_path) continue;
    const [usesOven] = extractOvenSpec(t);
    const endOff = t.offset !== null ? t.offset + t._effective_slot_minutes : null;
    if (usesOven || t.offset === 0 || (endOff !== null && endOff >= 0)) {
      t.critical_path = true;
    }
  }

  // Inject Phase Buffer Lines into open windows
  const allTasksList: InternalTask[] = orderedIds.map((id) => tasksById.get(id)!);
  if (bpEnabled) {
    const hasArrivalBuf = allTasksList.some((t) => t.is_buffer && t._phase_key === 'day_of_prep');
    const hasServeBuf = allTasksList.some(
      (t) => t.is_buffer && (t._phase_key === 'table_arrival' || t._phase_key === 'cook_plate'),
    );
    const hasDessertBuf = allTasksList.some((t) => t.is_buffer && t._phase_key === 'dessert');

    if (preArrivalBuf > 0 && !hasArrivalBuf && (phaseBuckets.day_of_prep.length || phaseBuckets.table_arrival.length)) {
      const prepEnds = allTasksList
        .filter((t) => t._phase_key === 'day_of_prep' && t.offset !== null)
        .map((t) => t.offset! + t._effective_slot_minutes);
      const bufOff = prepEnds.length ? Math.max(...prepEnds) : earliestArr - preArrivalBuf;
      allTasksList.push({
        id: 'buf_pre_arrival',
        _phase_key: 'table_arrival',
        _order_idx: 900,
        _duration_minutes: preArrivalBuf,
        _step_buffer_minutes: 0,
        _effective_slot_minutes: preArrivalBuf,
        _deps: [],
        _before: [],
        _pinned: false,
        _explicit_offset: null,
        _explicit_finish: null,
        offset: Math.min(bufOff, earliestArr - 1),
        when: '',
        dish: 'Pre-Arrival Cushion',
        recipe_id: '',
        station: 'Kitchen Reset',
        context_mode: 'tablescape',
        hands_mode: 'passive',
        step_buffer_note: '',
        critical_path: false,
        is_buffer: true,
        buffer_minutes: preArrivalBuf,
        timer_minutes: null,
        timer_label: '',
        text: 'Kitchen reset, wash hands & breathe before doorbell',
        substeps: ['Absorbs late prep without rushing guest greeting.'],
      });
    }

    if (preServeBuf > 0 && !hasServeBuf && phaseBuckets.cook_plate.length) {
      allTasksList.push({
        id: 'buf_pre_serve',
        _phase_key: 'table_arrival',
        _order_idx: 901,
        _duration_minutes: preServeBuf,
        _step_buffer_minutes: 0,
        _effective_slot_minutes: preServeBuf,
        _deps: [],
        _before: [],
        _pinned: false,
        _explicit_offset: null,
        _explicit_finish: null,
        offset: cookStart - preServeBuf,
        when: '',
        dish: 'Social & Pre-Fire Cushion',
        recipe_id: '',
        station: 'Living Room / Pass',
        context_mode: 'tablescape',
        hands_mode: 'passive',
        step_buffer_note: '',
        critical_path: false,
        is_buffer: true,
        buffer_minutes: preServeBuf,
        timer_minutes: null,
        timer_label: '',
        text: 'Sit with guests & enjoy first sips before firing mains',
        substeps: ['Built-in social cushion before moving to the stove.'],
      });
    }

    if (preDessertBuf > 0 && !hasDessertBuf && phaseBuckets.dessert.length) {
      const desStarts = allTasksList
        .filter((t) => t._phase_key === 'dessert' && t.offset !== null)
        .map((t) => t.offset!);
      const earliestDes = desStarts.length ? Math.min(...desStarts) : dessertAnchor;
      allTasksList.push({
        id: 'buf_pre_dessert',
        _phase_key: 'dessert',
        _order_idx: 902,
        _duration_minutes: preDessertBuf,
        _step_buffer_minutes: 0,
        _effective_slot_minutes: preDessertBuf,
        _deps: [],
        _before: [],
        _pinned: false,
        _explicit_offset: null,
        _explicit_finish: null,
        offset: Math.max(15, earliestDes - preDessertBuf),
        when: '',
        dish: 'Table Clear & Tea Cushion',
        recipe_id: '',
        station: 'Dining Table',
        context_mode: 'tablescape',
        hands_mode: 'passive',
        step_buffer_note: '',
        critical_path: false,
        is_buffer: true,
        buffer_minutes: preDessertBuf,
        timer_minutes: null,
        timer_label: '',
        text: 'Linger at the table & clear main plates unhurriedly',
        substeps: ['No-rush transition into dessert service.'],
      });
    }
  }

  // Detect any remaining pinned active-hands collisions & oven conflicts
  const finalActive = allTasksList
    .filter((t) => t._phase_key !== 'day_before' && !t.is_buffer && t.hands_mode === 'active' && t.offset !== null)
    .sort((a, b) => a.offset! - b.offset! || a._order_idx - b._order_idx);

  let soloChefConflicts = 0;
  for (let i = 0; i < finalActive.length; i++) {
    const a = finalActive[i];
    const aEnd = a.offset! + Math.max(1, a._duration_minutes);
    for (let j = i + 1; j < finalActive.length; j++) {
      const b = finalActive[j];
      if (b.offset! < aEnd) {
        soloChefConflicts++;
        issues.push({
          code: 'solo_chef_active_overlap',
          severity: 'error',
          location: `timeline(${a.id},${b.id})`,
          message: `Solo-chef active hands collision between "${a.dish || a.text}" and "${b.dish || b.text}" at ${formatClockTime(serveTime, b.offset)}.`,
        });
      }
    }
  }

  const maxRacks = spec.oven_capacity?.racks ?? 2;
  const tempTol = spec.oven_capacity?.temp_tolerance_f ?? 25;
  const ovenTasks = allTasksList.filter((t) => {
    if (t._phase_key === 'day_before' || t.is_buffer || t.offset === null) return false;
    return extractOvenSpec(t)[0];
  });

  let ovenConflicts = 0;
  for (let i = 0; i < ovenTasks.length; i++) {
    const a = ovenTasks[i];
    const [, aTemp, aMode, aRacks] = extractOvenSpec(a);
    const aStart = a.offset!;
    const aEnd = aStart + Math.max(1, a._duration_minutes);
    for (let j = i + 1; j < ovenTasks.length; j++) {
      const b = ovenTasks[j];
      if (a.recipe_id && a.recipe_id === b.recipe_id) continue;
      const [, bTemp, bMode, bRacks] = extractOvenSpec(b);
      const bStart = b.offset!;
      const bEnd = bStart + Math.max(1, b._duration_minutes);
      if (Math.max(aStart, bStart) < Math.min(aEnd, bEnd)) {
        const modeClash = (aMode === 'broil' || bMode === 'broil') && aMode !== bMode;
        const tempClash = aTemp !== null && bTemp !== null && Math.abs(aTemp - bTemp) > tempTol;
        const rackClash = aRacks + bRacks > maxRacks;
        if (modeClash || tempClash || rackClash) {
          ovenConflicts++;
          issues.push({
            code: 'oven_conflict',
            severity: 'warning',
            location: `oven(${a.id},${b.id})`,
            message: `Oven collision between "${a.dish}" (${aTemp ?? ''}°F ${aMode}) and "${b.dish}" (${bTemp ?? ''}°F ${bMode}).`,
          });
        }
      }
    }
  }
  const ovenSummary =
    ovenConflicts === 0
      ? ovenTasks.length > 0
        ? '0 oven conflicts · Single-oven schedule verified'
        : '100% stovetop & no-bake · Oven completely free'
      : `${ovenConflicts} oven temperature/rack overlap(s) flagged`;

  // Assemble timeline_phases
  const phaseTags: Record<PhaseKey, string> = {
    day_before: 'Make-ahead foundation',
    day_of_prep: 'Calm station setup',
    table_arrival: 'Relaxed greeting',
    cook_plate: 'Focused finish',
    dessert: 'Relaxed finale',
  };

  const timelinePhases: TimelinePhase[] = [];
  const flatSorted: InternalTask[] = [];
  let phaseBufferMinutes = 0;

  for (const [pk, pTitle] of CANONICAL_PHASES) {
    const pTasks = allTasksList.filter((t) => t._phase_key === pk);
    if (!pTasks.length) continue;
    if (pk === 'day_before') {
      pTasks.sort((a, b) => a._order_idx - b._order_idx);
    } else {
      pTasks.sort(
        (a, b) =>
          (a.offset ?? 9999) - (b.offset ?? 9999) ||
          (a.is_buffer ? 0 : 1) - (b.is_buffer ? 0 : 1) ||
          a._order_idx - b._order_idx,
      );
    }

    const cleanTasks: ScheduledTask[] = pTasks.map((t) => {
      flatSorted.push(t);
      if (t.is_buffer && t.buffer_minutes) phaseBufferMinutes += t.buffer_minutes;
      const out: ScheduledTask = {
        id: t.id,
        text: t.text,
      };
      if (pk === 'day_before' && t.offset === null) out.when = t.when || 'Day-Before';
      else if (t.offset !== null) out.offset = t.offset;
      if (t.dish) out.dish = t.dish;
      if (t.recipe_id) out.recipe_id = t.recipe_id;
      if (t.station) out.station = t.station;
      if (t.context_mode) out.context_mode = t.context_mode;
      if (t.is_buffer) {
        out.is_buffer = true;
        out.buffer_minutes = t.buffer_minutes || 10;
        out.hands_mode = 'passive';
      } else {
        if (t._duration_minutes > 0) out.duration_minutes = t._duration_minutes;
        out.hands_mode = t.hands_mode;
        if (t._step_buffer_minutes > 0) {
          out.step_buffer_minutes = t._step_buffer_minutes;
          if (t.step_buffer_note) out.step_buffer_note = t.step_buffer_note;
        }
      }
      if (t.critical_path) out.critical_path = true;
      if (t.timer_minutes) {
        out.timer_minutes = t.timer_minutes;
        if (t.timer_label) out.timer_label = t.timer_label;
      }
      if (t.substeps.length) out.substeps = [...t.substeps];
      return out;
    });

    const phaseObj: TimelinePhase = {
      phase_key: pk,
      title: pTitle,
      tag: phaseTags[pk],
      tasks: cleanTasks,
    };
    if (pk === 'day_before') {
      phaseObj.when_label = 'Day-Before';
    } else {
      const offs = pTasks.map((t) => t.offset).filter((o): o is number => o !== null);
      if (offs.length) {
        phaseObj.start_offset = Math.min(...offs);
        phaseObj.end_offset = Math.max(...offs);
        if (pk === 'cook_plate') {
          phaseObj.tag = `Focused ${Math.max(5, Math.abs(Math.min(...offs)))}-min finish`;
        }
      }
    }
    timelinePhases.push(phaseObj);
  }

  const stepBufferMinutes = flatSorted
    .filter((t) => !t.is_buffer && t._phase_key !== 'day_before')
    .reduce((acc, t) => acc + t._step_buffer_minutes, 0);
  const totalBufferMinutes = phaseBufferMinutes + stepBufferMinutes;

  // 5. Build clickable 6-column swimlane
  const hasD1 = flatSorted.some((t) => t._phase_key === 'day_before');
  const prepOffs = flatSorted
    .filter((t) => t._phase_key === 'day_of_prep' && t.offset !== null)
    .map((t) => t.offset!);
  const arrOffs = flatSorted
    .filter((t) => t._phase_key === 'table_arrival' && t.offset !== null)
    .map((t) => t.offset!);
  const cookOffs = flatSorted
    .filter((t) => t._phase_key === 'cook_plate' && t.offset !== null)
    .map((t) => t.offset!);
  const desOffs = flatSorted
    .filter((t) => t._phase_key === 'dessert' && t.offset !== null)
    .map((t) => t.offset!);

  let cFinish = cookOffs.length ? Math.min(...cookOffs) : -15;
  let cServe = cFinish >= 0 ? (desOffs.find((o) => o > cFinish) ?? cFinish + 30) : 0;
  let cArrival = arrOffs.length ? Math.max(-35, Math.min(...arrOffs) + 5) : -30;
  let cTable = arrOffs.length ? Math.min(...arrOffs) : -45;
  let cPrep = prepOffs.length ? Math.min(...prepOffs) : -90;
  if (cArrival >= cFinish) cArrival = cFinish - 10;
  if (cTable >= cArrival) cTable = cArrival - 10;
  if (cPrep >= cTable) cPrep = cTable - 20;

  const columns: Swimlane['columns'] = [
    { label: hasD1 ? 'Day-Before' : 'Early Prep', offset: hasD1 ? null : cPrep - 30 },
    { label: 'Prep', offset: cPrep },
    { label: 'Table', offset: cTable },
    { label: 'Arrival', offset: cArrival },
    { label: 'Finish', offset: cFinish },
    { label: cServe > 0 ? 'Dessert' : 'Serve', offset: cServe },
  ];

  const bucketForTask = (t: InternalTask): number => {
    if (t._phase_key === 'day_before') return 0;
    const off = t.offset;
    if (off === null) return 1;
    if (t._phase_key === 'dessert' || off >= (cServe > 0 ? cServe : -3)) return 5;
    if (t._phase_key === 'cook_plate' || off >= cFinish) return 4;
    if (off >= cArrival) return 3;
    if (off >= cTable) return 2;
    return 1;
  };

  const stationForTask = (t: InternalTask): 'Oven' | 'Stove & Buffers' | 'Table & Pass' => {
    if (extractOvenSpec(t)[0]) return 'Oven';
    if (t.is_buffer) return 'Stove & Buffers';
    const st = foldText(t.station);
    if (/\b(stove|burner|skillet|pot|grill|steamer|fryer|simmer)\b/.test(st)) {
      return 'Stove & Buffers';
    }
    return 'Table & Pass';
  };

  const stations = ['Oven', 'Stove & Buffers', 'Table & Pass'] as const;
  const grid: Record<(typeof stations)[number], InternalTask[][]> = {
    Oven: [[], [], [], [], [], []],
    'Stove & Buffers': [[], [], [], [], [], []],
    'Table & Pass': [[], [], [], [], [], []],
  };
  for (const t of flatSorted) {
    grid[stationForTask(t)][bucketForTask(t)].push(t);
  }

  const swimlaneRows: Swimlane['rows'] = stations.map((stName) => {
    const rawSlots: SwimlaneSlot[] = [];
    for (let c = 0; c < 6; c++) {
      const bucket = grid[stName][c];
      if (!bucket.length) {
        rawSlots.push({ span: 1, tone: 'idle', text: '' });
        continue;
      }
      const buffers = bucket.filter((t) => t.is_buffer);
      const nonBuffers = bucket.filter((t) => !t.is_buffer);
      if (buffers.length && !nonBuffers.length) {
        const primary = buffers[0];
        rawSlots.push({
          span: 1,
          tone: 'buffer',
          text: `+${primary.buffer_minutes || 10}m ${primary.dish || 'Buffer'}`,
          target_task_id: primary.id,
          task_ids: bucket.map((t) => t.id),
        });
      } else {
        const primary = nonBuffers.find((t) => t.critical_path) || nonBuffers[0];
        const dishes = Array.from(new Set(nonBuffers.map((t) => t.dish || t.id)));
        const maxDur = Math.max(...nonBuffers.map((t) => t._duration_minutes), 0);
        let txt = dishes.slice(0, 2).join(' & ');
        if (maxDur > 0) txt += ` (${maxDur}m)`;
        if (buffers.length) {
          const bm = buffers.reduce((s, b) => s + (b.buffer_minutes || 10), 0);
          txt += ` + ${bm}m slack`;
        }
        let tone: SwimlaneTone = 'ok';
        const [, , ovMode] = extractOvenSpec(primary);
        if (primary.critical_path || primary._phase_key === 'cook_plate' || ovMode === 'broil') {
          tone = 'accent';
        } else if (primary.hands_mode === 'active' && stName !== 'Table & Pass') {
          tone = 'warn';
        }
        rawSlots.push({
          span: 1,
          tone,
          text: txt,
          target_task_id: primary.id,
          task_ids: bucket.map((t) => t.id),
        });
      }
    }
    const merged: SwimlaneSlot[] = [];
    for (const sl of rawSlots) {
      if (sl.tone === 'idle' && merged.length && merged[merged.length - 1].tone === 'idle') {
        merged[merged.length - 1].span += sl.span;
      } else {
        merged.push(sl);
      }
    }
    for (const sl of merged) {
      if (sl.tone === 'idle') {
        sl.text = stName === 'Oven' ? 'Oven Free' : 'Station Open';
      }
    }
    return { station: stName, slots: merged };
  });

  // 6. Extract timers
  const timers: { label: string; minutes: number }[] = [];
  const seenTimers = new Set<string>();
  for (const t of flatSorted) {
    if (t.timer_minutes) {
      const lbl = t.timer_label || `${t.dish || t.text} (${t.timer_minutes}m)`;
      if (!seenTimers.has(lbl.toLowerCase())) {
        seenTimers.add(lbl.toLowerCase());
        timers.push({ label: lbl, minutes: t.timer_minutes });
      }
    }
  }
  for (const tm of spec.timers || []) {
    if (tm.minutes && !seenTimers.has(tm.label.toLowerCase())) {
      seenTimers.add(tm.label.toLowerCase());
      timers.push({ label: tm.label, minutes: tm.minutes });
    }
  }

  // 7. Make-ahead % & stress label
  const activeNonBuf = flatSorted.filter((t) => !t.is_buffer && t.hands_mode === 'active');
  const totalActiveDur = activeNonBuf.reduce((s, t) => s + t._duration_minutes, 0);
  const earlyActiveDur = activeNonBuf
    .filter((t) => t._phase_key === 'day_before' || t._phase_key === 'day_of_prep')
    .reduce((s, t) => s + t._duration_minutes, 0);
  const makeAheadPct =
    spec.make_ahead_pct !== undefined
      ? spec.make_ahead_pct
      : totalActiveDur > 0
        ? Math.round((100 * earlyActiveDur) / totalActiveDur)
        : 55;
  const stressLabel =
    spec.stress_label ||
    (makeAheadPct >= 60
      ? 'Calm Day-Before Prep'
      : makeAheadPct >= 35
        ? 'Balanced Prep Rhythm'
        : 'Focused Day-Of Cook');

  // 8. Budget audit
  const [budgetTarget, budgetTargetSub, budgetTargetMax] = parseBudgetSpec(
    spec.target_budget,
    targetGuests,
  );
  const estToBuy = Number(
    shopping
      .flatMap((sec) => sec.items)
      .filter((it) => !it.in_pantry_default && it.buy_timing !== 'pantry_check')
      .reduce((s, it) => s + it.est_cost, 0)
      .toFixed(2),
  );
  const overBy =
    budgetTargetMax !== null ? Number(Math.max(0, estToBuy - budgetTargetMax).toFixed(2)) : 0;
  if (overBy > 0.01 && budgetTargetMax !== null) {
    issues.push({
      code: 'budget_over_target',
      severity: 'warning',
      location: 'shopping',
      message: `Estimated grocery spend ($${estToBuy.toFixed(2)}) exceeds target ceiling ($${budgetTargetMax.toFixed(2)}) by $${overBy.toFixed(2)}.`,
    });
  }

  // 9. Dietary swaps summary
  const autoSwapsMap = new Map<string, Set<string>>();
  for (const r of compiledRecipes) {
    for (const al of r.allergens) {
      if (!autoSwapsMap.has(al)) autoSwapsMap.set(al, new Set());
      autoSwapsMap.get(al)!.add(r.short_title);
    }
  }
  const defaultSwapAdvice: Record<string, string> = {
    Gluten: 'Serve with gluten-free tamari or warm rice/corn tortillas on the side.',
    Dairy: 'Plate dairy garnishes on the side or finish with extra-virgin olive oil.',
    Shellfish: 'Omit shellfish garnish on allergic guest plate and season with sea salt & citrus.',
    Fish: 'Swap fish sauce for tamari + squeeze of lime on vegan/fish-free portions.',
    'Tree Nuts': 'Hold nut garnish at the pass; toast pumpkin or sesame seeds instead.',
    Peanuts: 'Omit crushed peanuts and finish with crispy shallots or toasted sesame.',
    Alcohol: 'Pour sparkling yuzu, tonic, or botanical soda for alcohol-free guests.',
    Pork: 'Swap pork garnish or sear marinated king oyster mushrooms in a separate pan.',
    Eggs: 'Hold mayo/egg garnish on affected plate; use citrus-herb oil drizzle.',
    Soy: 'Use coconut aminos or flaky sea salt + citrus in place of soy.',
    Sesame: 'Finish with olive oil and fresh herbs instead of sesame oil/seeds.',
  };
  const dietarySwaps: DietarySwap[] =
    spec.dietary_swaps && spec.dietary_swaps.length
      ? [...spec.dietary_swaps]
      : Array.from(autoSwapsMap.entries()).map(([allergen, dishes]) => ({
          allergen,
          dishes: Array.from(dishes).join(', '),
          swap: defaultSwapAdvice[allergen] || 'Keep garnish modular on the side if needed.',
        }));

  const rawTs = spec.tablescape;
  const tablescape: CompiledPlan['tablescape'] = rawTs
    ? {
        title: rawTs.title || 'Warm Bistro Candlelight',
        status: rawTs.status || 'Locked',
        summary:
          rawTs.summary ||
          'Relaxed linen table with warm low candlelight, water carafe, and pre-staged serving trivets.',
        image_data: rawTs.image_data,
        caption: rawTs.caption || rawTs.linens_lighting,
        candle_offset: rawTs.candle_offset ?? arrivalAnchor - 10,
        table_notes: rawTs.table_notes || rawTs.linens_lighting,
        pacing_steps: rawTs.pacing_steps || [
          { offset: arrivalAnchor, label: 'Arrival', text: 'Welcome drinks & opening bites' },
          { offset: 0, label: 'Mains', text: 'Star main & bright counterpoint served' },
          { offset: dessertAnchor, label: 'Dessert', text: 'Table reset & calm dessert finale' },
        ],
        blueprint: rawTs.blueprint,
      }
    : undefined;

  const plan: CompiledPlan = {
    id: planId,
    title,
    subtitle:
      (spec.subtitle || '').trim() || compiledRecipes.map((r) => r.short_title).join(' · '),
    date_label: (spec.date_label || 'Saturday Evening').trim(),
    base_guests: targetGuests,
    serve_time: serveTime,
    serving_format: (spec.serving_format || 'Hybrid Bistro').trim(),
    make_ahead_pct: makeAheadPct,
    stress_label: stressLabel,
    oven_conflicts: ovenConflicts,
    oven_summary: ovenSummary,
    solo_chef_conflicts: soloChefConflicts,
    budget_target: budgetTarget,
    budget_target_sub: budgetTargetSub || undefined,
    actual_spent: 0,
    plating_focus: spec.plating_focus?.trim() || undefined,
    shared_ingredients_summary: sharedNotes.length
      ? sharedNotes.join(' · ')
      : 'All recipe ingredients consolidated with 100% atomic shopping coverage.',
    tablescape,
    dietary_swaps: dietarySwaps.length ? dietarySwaps : undefined,
    hosting_quick_notes: spec.hosting_notes,
    recipes: compiledRecipes,
    swimlane: { columns, rows: swimlaneRows },
    timeline_phases: timelinePhases,
    shopping,
    equipment,
    timers,
  };

  checkHardExclusions(plan, exclusions, issues);
  validateSketchDiagrams(plan, issues);

  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');
  const coveragePct =
    totalRecipeIngredients === 0
      ? 100
      : Math.round((100 * coveredRecipeIngredients) / totalRecipeIngredients);

  const report: CompilationReport = {
    schema_version: SCHEMA_VERSION,
    valid: errors.length === 0 && warnings.length === 0,
    hard_valid: errors.length === 0,
    base_guests_input: specBaseGuests,
    target_guests: targetGuests,
    serve_time: serveTime,
    oven_conflicts: ovenConflicts,
    solo_chef_conflicts: soloChefConflicts,
    total_buffer_minutes: totalBufferMinutes,
    phase_buffer_minutes: phaseBufferMinutes,
    step_buffer_minutes: stepBufferMinutes,
    budget_audit: {
      est_to_buy: estToBuy,
      target_max: budgetTargetMax,
      over_by: overBy,
      within_budget: overBy <= 0.01,
    },
    coverage: {
      total_recipe_ingredients: totalRecipeIngredients,
      covered_ingredients: coveredRecipeIngredients,
      coverage_pct: coveragePct,
    },
    error_count: errors.length,
    warning_count: warnings.length,
    errors,
    warnings,
  };

  return { plan, report };
}
