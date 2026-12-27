import type {
  CourseSlot,
  IntakeBreakdown,
  IntakeMode,
  RecipeSpec,
  TablescapeOption,
  VesselPaletteKey,
} from '../types/plan';
import { DEFAULT_TABLESCAPE_OPTIONS } from '../catalog/curatedMenus';
import { foldText, slugDash } from '../compiler/compileDinnerPlan';
import { parsePastedRecipeText } from '../importers/recipeImporters';

const WORD_NUMBERS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
};

const NON_EXCLUSION_PHRASES = new Set([
  'rush',
  'stress',
  'idea',
  'clue',
  'preference',
  'preferences',
  'restrictions',
  'restriction',
  'problem',
  'worries',
  'oven',
  'experience',
  'fuss',
  'fancy',
  'limits',
  'limit',
  'special',
  'equipment',
  'budget',
  'time',
  'sure',
  'doubt',
  'matter',
]);

const KNOWN_VIBE_WORDS: readonly [RegExp, string][] = [
  [/\b(cozy|comfort|warm|hearth|rainy|autumn|fall|winter|rustic)\b/i, 'Cozy & Warm'],
  [/\b(candlelit|candlelight|intimate|romantic|date night|moody)\b/i, 'Candlelit Bistro'],
  [/\b(bright|fresh|spring|summer|citrus|coastal|sunny|vibrant|crisp)\b/i, 'Bright & Seasonal'],
  [/\b(modern|minimalist|editorial|tasting|elevated|refined|elegant)\b/i, 'Modern Editorial'],
  [/\b(casual|chill|easy|relaxed|simple|lazy|low[- ]stress|low[- ]effort)\b/i, 'Chill & Low-Stress'],
  [/\b(family[- ]style|shared|platter|feast|crowd)\b/i, 'Shared Platters'],
  [/\b(japanese|tokyo|izakaya|miso|yuzu|matcha|ramen)\b/i, 'Japanese Izakaya'],
  [/\b(vietnamese|saigon|thai|asian|ginger|lemongrass|fish sauce)\b/i, 'Southeast Asian'],
  [/\b(italian|tuscan|pasta|risotto|amalfi|roma|trattoria)\b/i, 'Italian'],
  [/\b(french|bistro|paris|lyon|brasserie|provence)\b/i, 'French Bistro'],
  [/\b(mediterranean|greek|spanish|coastal|tapas|harissa|tahini|za'?atar)\b/i, 'Mediterranean'],
  [/\b(mexican|oaxacan|mole|taco|mezcal|chile|chili)\b/i, 'Oaxacan / Mexican'],
];

const KNOWN_INGREDIENT_RE =
  /\b(mushrooms?|chanterelles?|shiitake|porcini|cremini|thyme|rosemary|sage|short ribs?|ribs?|beef|steak|brisket|pork|pork belly|duck|chicken|lamb|salmon|cod|black cod|branzino|halibut|trout|tuna|scallops?|shrimp|crab|seafood|fish|tofu|eggplant|squash|butternut|pumpkin|carrots?|beets?|tomatoes?|burrata|ricotta|feta|goat cheese|parmesan|truffle|miso|tahini|harissa|yuzu|lemon|meyer lemon|blood orange|orange|lime|fennel|asparagus|artichoke|potatoes?|gnocchi|risotto|pasta|polenta|chocolate|matcha|espresso|coffee|pear|fig|apple|pistachio|walnut|almond|citrus|herbs?)\b/gi;

const INDECISIVE_RE =
  /\b(not sure|no idea|no clue|help me|surprise me|decide for me|don'?t know|dont know|anything goes|pick for me|you choose|inspire me|whatever|nothing specific)\b/i;

function inferCourseFromText(text: string): CourseSlot {
  const firstLine = (text || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find(Boolean) || text;
  const low = foldText(firstLine);
  if (/\b(spritz|cocktail|mocktail|drink|fizz|tonic|negroni|paloma|highball|aperitif|aperitivo|wine)\b/.test(low)) {
    return 'Aperitif';
  }
  if (/\b(cake|tart|pie|flan|panna cotta|mousse|tiramisu|brownie|cookie|custard|sorbet|gelato|ice cream|crumble|dessert|pudding)\b/.test(low)) {
    return 'Dessert';
  }
  if (/\b(salad|slaw|pickles?|carpaccio|tartare|greens|vinaigrette|side dish|beans|brussels)\b/.test(low)) {
    return 'Counterpoint';
  }
  if (/\b(crostini|bruschetta|dip|hummus|canape|bite|skewer|edamame|shishito|olives|appetizer|starter|snack)\b/.test(low)) {
    return 'Welcome Snack';
  }
  return 'Star Main';
}

function isLikelyPastedRecipe(rawText: string): boolean {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 4) return false;

  const hasHeader = lines.some((l) =>
    /^(?:#+\s*)?(?:ingredients?|what you(?:'ll)? need|instructions?|directions?|method|steps?)\s*:?$/i.test(
      l,
    ),
  );
  const qtyLineCount = lines.filter((l) =>
    /^(?:[-•*]\s+|\d+(?:\s+\d+\/\d+|\/\d+|\.\d+)?\s*(?:cups?|tbsp|tablespoons?|tsp|teaspoons?|lbs?|pounds?|oz|ounces?|g|kg|ml|cloves?|cans?|bunches?|sprigs?|slices?|breasts?|fillets?)\b|[¼½¾⅓⅔⅛]\s+)/i.test(
      l,
    ),
  ).length;
  const numberedSteps = lines.filter((l) => /^(?:step\s*)?\d+[.)]\s+\S{6,}/i.test(l)).length;

  return (hasHeader && (qtyLineCount >= 2 || numberedSteps >= 1)) || qtyLineCount >= 3;
}

function extractGuests(text: string): number | undefined {
  const digitMatch =
    /\b(?:for|hosting|serving|feed(?:ing)?|party of|table of)\s+(\d{1,2})\b|\b(\d{1,2})\s*(?:guests?|people|friends?|diners?|folks?|adults?|of us)\b/i.exec(
      text,
    );
  if (digitMatch) {
    const n = Number(digitMatch[1] || digitMatch[2]);
    if (Number.isFinite(n) && n >= 1 && n <= 20) return Math.round(n);
  }
  const wordRe = new RegExp(
    `\\b(?:for|hosting|serving|party of)\\s+(${Object.keys(WORD_NUMBERS).join('|')})\\b|\\b(${Object.keys(WORD_NUMBERS).join('|')})\\s*(?:guests?|people|friends?|diners?|of us)\\b`,
    'i',
  );
  const wordMatch = wordRe.exec(text);
  if (wordMatch) {
    const key = (wordMatch[1] || wordMatch[2] || '').toLowerCase();
    return WORD_NUMBERS[key];
  }
  return undefined;
}

function extractServeTime(text: string): string | undefined {
  // Match 24h explicit HH:MM
  const h24 = /\b(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)\s*(am|pm)?\b/i.exec(text);
  if (h24) {
    let hour = Number(h24[1]);
    const min = Number(h24[2]);
    const ampm = (h24[3] || '').toLowerCase();
    if (ampm === 'pm' && hour < 12) hour += 12;
    else if (ampm === 'am' && hour === 12) hour = 0;
    else if (!ampm && hour >= 1 && hour <= 10) hour += 12; // evening dinner default
    return `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  }
  // Match "7pm", "7 pm", "8PM"
  const h12 = /\b(?:at\s+)?(1[0-2]|[1-9])\s*(am|pm)\b/i.exec(text);
  if (h12) {
    let hour = Number(h12[1]);
    const ampm = h12[2].toLowerCase();
    if (ampm === 'pm' && hour < 12) hour += 12;
    if (ampm === 'am' && hour === 12) hour = 0;
    return `${String(hour).padStart(2, '0')}:00`;
  }
  return undefined;
}

function extractBudgetMax(text: string): number | undefined {
  const m =
    /\b(?:under|below|max|budget(?:\s+of|\s+is)?|around|cap(?:\s+at)?)\s*\$?\s*(\d{2,4})\b|\$(\d{2,4})\s*(?:budget|max|total|cap)\b/i.exec(
      text,
    );
  if (!m) return undefined;
  const val = Number(m[1] || m[2]);
  if (Number.isFinite(val) && val >= 15 && val <= 2000) return Math.round(val);
  return undefined;
}

function extractDietary(text: string): string[] {
  const checks: [RegExp, string][] = [
    [/\b(?:vegetarian|veggie|meatless)\b/i, 'Vegetarian'],
    [/\b(?:pescatarian|pescetarian)\b/i, 'Pescatarian'],
    [/\b(?:gluten[- ]free|celiac|\bgf\b)\b/i, 'Gluten-Free'],
    [/\b(?:dairy[- ]free|lactose[- ]free|no dairy)\b/i, 'Dairy-Free'],
    [/\b(?:nut[- ]free|no nuts|no tree nuts|no peanuts)\b/i, 'Nut-Free'],
    [/\b(?:shellfish[- ]free|no shellfish)\b/i, 'Shellfish-Free'],
    [/\b(?:pork[- ]free|no pork|halal|kosher)\b/i, 'Pork-Free'],
    [/\b(?:alcohol[- ]free|zero[- ]proof|non[- ]alcoholic|mocktail|sober|no alcohol)\b/i, 'Alcohol-Free'],
  ];
  const found: string[] = [];
  for (const [re, label] of checks) {
    if (re.test(text) && !found.includes(label)) found.push(label);
  }
  return found;
}

function extractExclusions(text: string): string[] {
  const found: string[] = [];
  const patterns = [
    /\bstrictly\s+no\s+([a-zA-ZÀ-ÿ][a-zA-ZÀ-ÿ\s-]{1,24}?)(?=[,.;!\n)]|\s+(?:and|or|but|with|under|for|at|also|please)\b|$)/gi,
    /\bno\s+([a-zA-ZÀ-ÿ][a-zA-ZÀ-ÿ\s-]{1,22}?)(?=[,.;!\n)]|\s+(?:and|or|but|with|under|for|at|also|please)\b|$)/gi,
    /\bwithout\s+([a-zA-ZÀ-ÿ][a-zA-ZÀ-ÿ\s-]{1,22}?)(?=[,.;!\n)]|\s+(?:and|or|but|with|under|for|at|also|please)\b|$)/gi,
    /\ballergic\s+to\s+([a-zA-ZÀ-ÿ][a-zA-ZÀ-ÿ\s-]{1,22}?)(?=[,.;!\n)]|\s+(?:and|or|but|with|under|for|at|also|please)\b|$)/gi,
    /\bhates?\s+([a-zA-ZÀ-ÿ][a-zA-ZÀ-ÿ\s-]{1,22}?)(?=[,.;!\n)]|\s+(?:and|or|but|with|under|for|at|also|please)\b|$)/gi,
  ];

  const seenFold = new Set<string>();
  for (const re of patterns) {
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
      const fullMatch = match[0].trim();
      const target = (match[1] || '').trim().replace(/\s+/g, ' ');
      const firstWord = foldText(target).split(/\s+/)[0] || '';
      const targetFold = foldText(target);
      if (
        !target ||
        target.length < 2 ||
        NON_EXCLUSION_PHRASES.has(firstWord) ||
        NON_EXCLUSION_PHRASES.has(targetFold) ||
        /^(sure|idea|clue|one|way|longer|more|need|issue|issues|worries|stress|rush|dairy|gluten|nuts|shellfish|pork|alcohol)$/.test(
          targetFold,
        )
      ) {
        continue;
      }
      if (seenFold.has(targetFold)) continue;
      seenFold.add(targetFold);
      const isStrict = /^strictly\b/i.test(fullMatch);
      found.push(isStrict ? `STRICTLY NO ${target.toUpperCase()}` : `no ${target}`);
    }
  }
  return found.slice(0, 6);
}

function extractAnchorIngredients(text: string): string[] {
  const seen = new Set<string>();
  const hits: string[] = [];
  let match: RegExpExecArray | null;
  const re = new RegExp(KNOWN_INGREDIENT_RE.source, 'gi');
  while ((match = re.exec(text)) !== null) {
    const clean = match[0].toLowerCase().trim();
    if (!seen.has(clean)) {
      seen.add(clean);
      hits.push(clean);
    }
  }
  return hits.slice(0, 6);
}

function buildRefinementChips(
  mode: IntakeMode,
  breakdown: {
    guests?: number;
    budgetMax?: number;
    dietary: string[];
    vibeTags: string[];
  },
): { label: string; append_text: string }[] {
  const chips: { label: string; append_text: string }[] = [];
  if (mode === 'ingredient_spark') {
    chips.push({ label: 'Make it candlelit bistro', append_text: 'candlelit cozy bistro vibe' });
    chips.push({ label: 'Keep it bright & citrusy', append_text: 'bright fresh citrus & herb vibe' });
    chips.push({ label: 'Shared family-style platters', append_text: 'family-style shared platters' });
  } else if (mode === 'anchor_recipe') {
    chips.push({ label: 'Maximize shared ingredients', append_text: 'maximize shared ingredients with my anchor dish' });
    chips.push({ label: 'All sides make-ahead D-1', append_text: 'keep all complementary courses make-ahead day before' });
    chips.push({ label: 'Zero-proof aperitif', append_text: 'alcohol-free aperitif' });
  } else if (mode === 'help_me_design') {
    chips.push({ label: 'Cozy rainy comfort', append_text: 'cozy rainy comfort braise with chocolate dessert' });
    chips.push({ label: 'Coastal Mediterranean', append_text: 'bright coastal Mediterranean citrus & roasted fish' });
    chips.push({ label: 'Modern Tokyo izakaya', append_text: 'modern Tokyo izakaya with miso & yuzu' });
  } else {
    chips.push({ label: 'Higher make-ahead calm', append_text: 'maximize make-ahead day-before prep' });
    chips.push({ label: 'Family-style relaxed', append_text: 'family-style shared platters' });
  }

  if (!breakdown.guests) {
    chips.push({ label: 'For 6 guests', append_text: 'for 6 guests' });
  }
  if (!breakdown.budgetMax) {
    chips.push({ label: 'Under $90 budget', append_text: 'under $90' });
  }
  if (!breakdown.dietary.includes('Alcohol-Free') && chips.length < 4) {
    chips.push({ label: 'Zero-proof drinks', append_text: 'alcohol-free' });
  }
  return chips.slice(0, 4);
}

/**
 * Pure, deterministic parser that breaks down ANY free-flow natural text input:
 * - Single ingredient or pantry spark ("wild mushrooms & thyme")
 * - Full dinner theme with inline logistics ("cozy French bistro for 6 at 7pm, no shellfish, under $95")
 * - Full pasted arbitrary recipe (auto-parsed into `parsedAnchorRecipe`!)
 * - Public recipe URL to extract & anchor
 * - Open-ended "help me design / not sure what to cook" prompts
 */
export function analyzeFreeTextLocally(
  rawText: string,
  attachedAnchor?: RecipeSpec | null,
): { breakdown: IntakeBreakdown; parsedAnchorRecipe?: RecipeSpec } {
  const text = (rawText || '').trim();
  const urlMatch = /(https?:\/\/[^\s<>)"']+)/i.exec(text);
  const detectedUrl = urlMatch ? urlMatch[1].replace(/[.,;]+$/, '') : undefined;

  let parsedAnchorRecipe: RecipeSpec | undefined;
  if (!attachedAnchor && isLikelyPastedRecipe(text)) {
    try {
      const course = inferCourseFromText(text);
      parsedAnchorRecipe = parsePastedRecipeText(text, course);
    } catch {
      parsedAnchorRecipe = undefined;
    }
  }

  const effectiveAnchor = attachedAnchor || parsedAnchorRecipe || null;
  // Strip recipe body when checking logistics/vibes on a pasted recipe so ingredient quantities don't confuse guest count
  const analysisText = parsedAnchorRecipe
    ? `${parsedAnchorRecipe.title}`
    : text;

  const extractedGuests = parsedAnchorRecipe
    ? undefined
    : extractGuests(analysisText);
  const extractedServeTime = parsedAnchorRecipe ? undefined : extractServeTime(analysisText);
  const extractedBudgetMax = parsedAnchorRecipe ? undefined : extractBudgetMax(analysisText);
  const extractedDietary = parsedAnchorRecipe ? [] : extractDietary(analysisText);
  const extractedExclusions = parsedAnchorRecipe ? [] : extractExclusions(analysisText);

  const vibeTags: string[] = [];
  for (const [re, label] of KNOWN_VIBE_WORDS) {
    if (re.test(analysisText) && !vibeTags.includes(label)) {
      vibeTags.push(label);
    }
  }
  const anchorIngredients = effectiveAnchor
    ? effectiveAnchor.ingredients
        .map((i) => (typeof i === 'string' ? i : i.item))
        .filter(Boolean)
        .slice(0, 5)
    : extractAnchorIngredients(analysisText);

  const meaningfulWords = foldText(analysisText)
    .replace(/https?:\/\/\S+/g, ' ')
    .split(/[^a-z0-9]+/)
    .filter(
      (w) =>
        w.length >= 3 &&
        ![
          'the',
          'and',
          'for',
          'with',
          'just',
          'want',
          'cook',
          'make',
          'dinner',
          'night',
          'menu',
          'some',
          'that',
          'this',
          'have',
          'need',
          'friends',
          'guests',
          'people',
          'not',
          'sure',
          'idea',
          'help',
          'design',
          'what',
          'under',
          'about',
          'around',
          'something',
          'keep',
          'chill',
        ].includes(w),
    );

  let mode: IntakeMode;
  let modeLabel: string;
  let summary: string;
  let needsHelpDesigning = false;

  if (effectiveAnchor || detectedUrl) {
    mode = 'anchor_recipe';
    modeLabel = 'Anchor Recipe → Full Theme';
    summary = effectiveAnchor
      ? `Keeping "${effectiveAnchor.title}" verbatim as your ${effectiveAnchor.course} anchor and building 3 complementary dinner themes around it.`
      : `Detected recipe link — will extract your anchor dish and design 3 complete dinner themes around it.`;
  } else if (
    !text ||
    (INDECISIVE_RE.test(text) && anchorIngredients.length === 0) ||
    (anchorIngredients.length === 0 && vibeTags.length === 0 && meaningfulWords.length < 3)
  ) {
    mode = 'help_me_design';
    modeLabel = 'Help Me Design';
    needsHelpDesigning = true;
    summary =
      'Open-ended brief detected — proposing 3 calm solo-chef starting directions you can pick from or steer with 1 tap.';
  } else if (anchorIngredients.length > 0 && vibeTags.length === 0) {
    mode = 'ingredient_spark';
    modeLabel = 'Ingredient Spark → 3 Themes';
    summary = `Starting from ${anchorIngredients.slice(0, 3).join(', ')} — generating 3 distinct full-dinner themes centered around it.`;
  } else {
    mode = 'full_theme';
    modeLabel = 'Full Dinner Theme Brief';
    summary = `Full theme brief understood${vibeTags.length ? ` (${vibeTags.slice(0, 2).join(' · ')})` : ''} — building 3 distinct 5-course menus & matching tablescapes.`;
  }

  const breakdown: IntakeBreakdown = {
    raw_text: text,
    mode,
    mode_label: modeLabel,
    summary,
    anchor_ingredients: anchorIngredients,
    anchor_recipe_title: effectiveAnchor?.title,
    anchor_recipe_course: (effectiveAnchor?.course as CourseSlot) || undefined,
    detected_url: detectedUrl,
    vibe_tags: vibeTags,
    extracted_guests: extractedGuests,
    extracted_serve_time: extractedServeTime,
    extracted_budget_max: extractedBudgetMax,
    extracted_dietary: extractedDietary,
    extracted_exclusions: extractedExclusions,
    refinement_chips: buildRefinementChips(mode, {
      guests: extractedGuests,
      budgetMax: extractedBudgetMax,
      dietary: extractedDietary,
      vibeTags,
    }),
    needs_help_designing: needsHelpDesigning,
  };

  return { breakdown, parsedAnchorRecipe };
}

type ThemeFamily = 'izakaya' | 'mediterranean' | 'french' | 'oaxacan' | 'garden' | 'bespoke';

function detectThemeFamily(themeTitle: string, vibeHint: string): ThemeFamily {
  const hay = foldText(`${themeTitle} ${vibeHint}`);
  if (/\b(tokyo|izakaya|japanese|miso|yuzu|matcha|shiso|dashi|soba|ramen)\b/.test(hay)) {
    return 'izakaya';
  }
  if (/\b(mediterranean|coastal|amalfi|greek|lemon|branzino|olive|harissa|tahini|sea)\b/.test(hay)) {
    return 'mediterranean';
  }
  if (/\b(french|bistro|paris|lyon|brasserie|provence|bourguignon|gratin|coq au vin)\b/.test(hay)) {
    return 'french';
  }
  if (/\b(oaxacan|mexican|mole|mezcal|taco|chile|achiote|lime|tortilla)\b/.test(hay)) {
    return 'oaxacan';
  }
  if (/\b(garden|mushroom|vegetarian|herb|harvest|autumn|squash|botanical)\b/.test(hay)) {
    return 'garden';
  }
  return 'bespoke';
}

/**
 * Generates 3 theme-matched `TablescapeOption` directions (`A`, `B`, `C`) tailored
 * to the locked dinner menu's culinary mood, merging any optional AI overrides safely.
 */
export function buildThemeTablescapes(
  themeTitle: string,
  vibeHint: string,
  defaultPalette: VesselPaletteKey,
  aiOverrides?: Partial<TablescapeOption>[],
): TablescapeOption[] {
  const family = detectThemeFamily(themeTitle, vibeHint);
  const slug = slugDash(themeTitle || 'dinner', 'dinner').slice(0, 20);

  const presets: Record<ThemeFamily, Omit<TablescapeOption, 'id' | 'key'>[]> = {
    izakaya: [
      {
        title: 'Warm Hinoki & Amber Glass',
        vibe: 'Candlelit Tokyo Izakaya',
        summary: 'Warm wood grain left bare, low amber votives, indigo cloth napkins, and small stoneware soy/citrus saucers.',
        linens_lighting: 'Keep lighting low and golden; group 4 low votives down table center below sake carafe height.',
        music_cue: 'City-pop instrumentals, Nujabes, or soft jazz trio',
        candle_offset: -35,
        table_notes: 'Stage chopsticks on ceramic rests and chilled water glasses ahead so pours stay effortless.',
        pacing_steps: DEFAULT_TABLESCAPE_OPTIONS[0].pacing_steps,
        blueprint: { runner_color: '#3D4C63', linen_tone: '#EFE6D8', vessel_palette: defaultPalette, candle_style: 'votive', greenery_note: 'Single green stem & citrus bowls', accent_color: '#A44528' },
      },
      {
        title: 'Charcoal Slate & Shiso Minimal',
        vibe: 'Modern Kyoto Counter',
        summary: 'Matte slate runner, stark ceramic harmony, crisp folded linen napkins, and single-stem greenery.',
        linens_lighting: 'Focused warm pool lighting down center with soft side lamp glow.',
        music_cue: 'Ambient piano & minimalist Tokyo lounge',
        candle_offset: -30,
        table_notes: 'Keep 40% of table bare wood for visual breathing room around plated fish and bowls.',
        pacing_steps: DEFAULT_TABLESCAPE_OPTIONS[1].pacing_steps,
        blueprint: { runner_color: '#3E3A37', linen_tone: '#F4F1EA', vessel_palette: 'charcoal_slate', candle_style: 'votive', greenery_note: 'Single ceramic bud vase', accent_color: '#4E7D52' },
      },
      {
        title: 'Shared Lantern Izakaya Spread',
        vibe: 'Convivial Small-Plates Night',
        summary: 'Warm woven placemats, paper-shaded lantern glow, shared dipping dishes, and chilled pitcher carafe.',
        linens_lighting: 'Warm dimmable lanterns safely tucked behind small-plate reach.',
        music_cue: 'Upbeat Tokyo funk & groove vinyl',
        candle_offset: -35,
        table_notes: 'Pre-set sharing tongs and small tasting plates right beside guests.',
        pacing_steps: DEFAULT_TABLESCAPE_OPTIONS[2].pacing_steps,
        blueprint: { runner_color: '#C79A6D', linen_tone: '#F6EDE1', vessel_palette: defaultPalette, candle_style: 'lantern', greenery_note: 'Citrus & pickled condiment trio', accent_color: '#8F5308' },
      },
    ],
    mediterranean: [
      {
        title: 'Sun-Bleached Linen & Citrus Bowls',
        vibe: 'Coastal Amalfi Evening',
        summary: 'Breezy oatmeal linen runner, bowls of whole lemons and olive sprigs, clear carafe, and warm brass tapers.',
        linens_lighting: 'Warm late-afternoon dim lamps transitioning into tall unscented tapers.',
        music_cue: 'Warm Mediterranean guitar & Italian acoustic classics',
        candle_offset: -40,
        table_notes: 'Keep bowls of lemons low so everyone sees across the table clearly.',
        pacing_steps: DEFAULT_TABLESCAPE_OPTIONS[0].pacing_steps,
        blueprint: { runner_color: '#EBD9AE', linen_tone: '#FBF7EF', vessel_palette: defaultPalette, candle_style: 'taper', greenery_note: 'Whole lemons & olive sprigs', accent_color: '#B87324' },
      },
      {
        title: 'Terracotta, Sea Salt & Olive Branch',
        vibe: 'Relaxed Taverna Night',
        summary: 'Warm clay accents, pinched bowls of flaky sea salt and olive oil, low glass votives, and bare timber.',
        linens_lighting: 'Soft amber votive clusters casting gentle sparkle across glassware.',
        music_cue: 'Modern Greek/Spanish acoustic chill',
        candle_offset: -35,
        table_notes: 'Stage crusty bread board and olive oil dish before doorbell rings.',
        pacing_steps: DEFAULT_TABLESCAPE_OPTIONS[1].pacing_steps,
        blueprint: { runner_color: '#DEB299', linen_tone: '#F7EFE5', vessel_palette: 'terracotta_clay', candle_style: 'votive', greenery_note: 'Rosemary & olive branches', accent_color: '#A44528' },
      },
      {
        title: 'Coastal Striped Bistro Table',
        vibe: 'Bright Harbour Terrace',
        summary: 'Crisp blue-and-cream linen accents, sparkling water carafes, shared platter trivets, and glass lanterns.',
        linens_lighting: 'Warm string/lamp bounce plus glass hurricane lanterns.',
        music_cue: 'Breezy Riviera bossa nova & jazz',
        candle_offset: -30,
        table_notes: 'Leave wide central corridor for shared roasted fish and crisp salad platters.',
        pacing_steps: DEFAULT_TABLESCAPE_OPTIONS[2].pacing_steps,
        blueprint: { runner_color: '#C7DAE6', linen_tone: '#F8F9FA', vessel_palette: defaultPalette, candle_style: 'lantern', greenery_note: 'Chilled citrus water carafes', accent_color: '#2F5E7B' },
      },
    ],
    french: [
      {
        title: 'Parisian Linen & Brass Tapers',
        vibe: 'Left-Bank Candlelit Bistro',
        summary: 'Pressed cream cloth, staggered beeswax tapers in brass holders, simple bistro tumblers, and tiny mustard/salt pots.',
        linens_lighting: 'Dim overheads below 20% and light tapers 15m before arrival for classic bistro warmth.',
        music_cue: 'Classic French jazz, Serge Gainsbourg & mellow café piano',
        candle_offset: -40,
        table_notes: 'Stage a chilled water carafe and wine bucket within arm’s reach of the host chair.',
        pacing_steps: DEFAULT_TABLESCAPE_OPTIONS[0].pacing_steps,
        blueprint: { runner_color: '#E6D6C1', linen_tone: '#FAF4EB', vessel_palette: defaultPalette, candle_style: 'taper', greenery_note: 'Tiny cornichon & sea salt dishes', accent_color: '#A44528' },
      },
      {
        title: 'Brasserie Chalkboard & Herbs',
        vibe: 'Modern Lyon Wine Bar',
        summary: 'Warm wood table, crisp cotton napkins tied with thyme twine, stemmed coupes, and low tealight clusters.',
        linens_lighting: 'Cluster low glass votives down the center seam without obstructing eyelines.',
        music_cue: 'Contemporary French indie soul & gypsy jazz',
        candle_offset: -35,
        table_notes: 'Keep bread knife & board tucked at one end for easy refills.',
        pacing_steps: DEFAULT_TABLESCAPE_OPTIONS[1].pacing_steps,
        blueprint: { runner_color: '#D5DCD6', linen_tone: '#F4F1EC', vessel_palette: defaultPalette, candle_style: 'votive', greenery_note: 'Fresh thyme sprigs at each place', accent_color: '#3D5A47' },
      },
      {
        title: 'Countryside Farmhouse Table',
        vibe: 'Sunday Hearth Dinner',
        summary: 'Textured taupe linen runner, wooden trivets ready for warm cocottes, and hurricane lanterns.',
        linens_lighting: 'Warm table lamp + soft lantern glow flanking the serving zone.',
        music_cue: 'Warm acoustic folk & cello instrumentals',
        candle_offset: -35,
        table_notes: 'Set cork trivets before arrival so braises can move straight from oven to table.',
        pacing_steps: DEFAULT_TABLESCAPE_OPTIONS[2].pacing_steps,
        blueprint: { runner_color: '#CDBEAB', linen_tone: '#F5EFE6', vessel_palette: defaultPalette, candle_style: 'lantern', greenery_note: 'Rustic trivets & linen bread towel', accent_color: '#8F5308' },
      },
    ],
    oaxacan: [
      {
        title: 'Terracotta Clay & Beeswax Glow',
        vibe: 'Warm Oaxacan Courtyard',
        summary: 'Woven terracotta runner, low unglazed clay candle cups, lime halves in wooden bowls, and amber tumblers.',
        linens_lighting: 'Low flickering candlelight reflecting off warm clay and hammered glass.',
        music_cue: 'Warm Latin guitar, Buena Vista Social Club & boleros',
        candle_offset: -40,
        table_notes: 'Keep citrus/salsa garnish bowls clustered for effortless passing.',
        pacing_steps: DEFAULT_TABLESCAPE_OPTIONS[0].pacing_steps,
        blueprint: { runner_color: '#DE9F7A', linen_tone: '#F8EFE3', vessel_palette: 'terracotta_clay', candle_style: 'votive', greenery_note: 'Lime wedges & chili-salt bowls', accent_color: '#A44528' },
      },
      {
        title: 'Modern Stoneware & Mezcal Copitas',
        vibe: 'Contemporary CDMX Tasting',
        summary: 'Bare dark wood, minimalist stoneware plates, small clay copitas for aperitifs, and clipped greenery.',
        linens_lighting: 'Moody side-lighting paired with crisp table-level votives.',
        music_cue: 'Warm downtempo groove & Khruangbin',
        candle_offset: -35,
        table_notes: 'Leave clean negative space between place settings for bright sauce plating.',
        pacing_steps: DEFAULT_TABLESCAPE_OPTIONS[1].pacing_steps,
        blueprint: { runner_color: '#46403C', linen_tone: '#EFE8DF', vessel_palette: 'charcoal_slate', candle_style: 'taper', greenery_note: 'Low marigold or herb sprig', accent_color: '#C66A2B' },
      },
      {
        title: 'Vibrant Fiesta Shared Spread',
        vibe: 'Generous Platter Night',
        summary: 'Sunlit saffron linen, wooden trivets, stacked warm plates, and glass lanterns along the edges.',
        linens_lighting: 'Bright warm lamps dimmed slightly after welcome pours.',
        music_cue: 'Lively cumbia instrumentals & acoustic trio',
        candle_offset: -30,
        table_notes: 'Set napkins and warm bowls ahead so guests dive straight into shared platters.',
        pacing_steps: DEFAULT_TABLESCAPE_OPTIONS[2].pacing_steps,
        blueprint: { runner_color: '#E6BF6E', linen_tone: '#FAF4E8', vessel_palette: defaultPalette, candle_style: 'lantern', greenery_note: 'Citrus & salsa centerpiece bowls', accent_color: '#A44528' },
      },
    ],
    garden: [
      {
        title: 'Botanical Linen & Herb Bud Vases',
        vibe: 'Candlelit Garden Table',
        summary: 'Sage-linen runner, tiny jam-jar bud vases with rosemary and thyme, beeswax tapers, and stoneware plates.',
        linens_lighting: 'Soft dappled lamp light plus unscented cream tapers.',
        music_cue: 'Warm acoustic indie folk & mellow jazz',
        candle_offset: -40,
        table_notes: 'Pick herbs for the bud vases from the same bunches you cook with — zero waste.',
        pacing_steps: DEFAULT_TABLESCAPE_OPTIONS[0].pacing_steps,
        blueprint: { runner_color: '#CBD9C4', linen_tone: '#F7F4EC', vessel_palette: 'celadon_sage', candle_style: 'taper', greenery_note: 'Edible herb cuttings in low jars', accent_color: '#2F6F4E' },
      },
      {
        title: 'Woodland Ceramic & Moss Glow',
        vibe: 'Autumn Hearth Editorial',
        summary: 'Exposed timber, warm ceramic bowls, low amber votives, and pinched bowls of flaky finishing salt.',
        linens_lighting: 'Low cozy glow emphasizing roasted textures and warm broths.',
        music_cue: 'Soft chamber jazz & ambient acoustic guitar',
        candle_offset: -35,
        table_notes: 'Keep table open down center for generous roasted vegetable platters.',
        pacing_steps: DEFAULT_TABLESCAPE_OPTIONS[1].pacing_steps,
        blueprint: { runner_color: '#C7B8A1', linen_tone: '#F3ECE1', vessel_palette: defaultPalette, candle_style: 'votive', greenery_note: 'Thyme & sage sprigs', accent_color: '#6C563E' },
      },
      {
        title: 'Harvest Shared Platters & Cider',
        vibe: 'Abundant Market Table',
        summary: 'Oatmeal cotton runner, cork trivets down center, rustic water pitcher, and glass hurricane lanterns.',
        linens_lighting: 'Warm dining pendant dimmed to 30% with glowing lanterns.',
        music_cue: 'Acoustic folk & sunlit vinyl soul',
        candle_offset: -35,
        table_notes: 'Pre-stage serving spoons beside each trivet ahead of doorbell.',
        pacing_steps: DEFAULT_TABLESCAPE_OPTIONS[2].pacing_steps,
        blueprint: { runner_color: '#DEC7A4', linen_tone: '#FAF4EA', vessel_palette: defaultPalette, candle_style: 'lantern', greenery_note: 'Seasonal fruit & trivet cluster', accent_color: '#8F5308' },
      },
    ],
    bespoke: DEFAULT_TABLESCAPE_OPTIONS.map((opt) => ({
      title: opt.title,
      vibe: vibeHint ? `${opt.vibe} · ${vibeHint.slice(0, 26)}` : opt.vibe,
      summary: opt.summary,
      linens_lighting: opt.linens_lighting,
      music_cue: opt.music_cue,
      candle_offset: opt.candle_offset,
      table_notes: opt.table_notes,
      pacing_steps: opt.pacing_steps,
      blueprint: { ...opt.blueprint, vessel_palette: defaultPalette },
    })),
  };

  const baseList = presets[family];
  const keys: ('A' | 'B' | 'C')[] = ['A', 'B', 'C'];
  const validCandle = new Set(['taper', 'votive', 'lantern']);

  return keys.map((key, idx) => {
    const base = baseList[idx];
    const ov = aiOverrides?.[idx];
    const rawCandle = ov?.blueprint?.candle_style;
    return {
      id: `ts-${slug}-${key.toLowerCase()}`,
      key,
      title: ov?.title?.trim() || base.title,
      vibe: ov?.vibe?.trim() || base.vibe,
      summary: ov?.summary?.trim() || base.summary,
      linens_lighting: ov?.linens_lighting?.trim() || base.linens_lighting,
      music_cue: ov?.music_cue?.trim() || base.music_cue,
      candle_offset:
        typeof ov?.candle_offset === 'number' ? ov.candle_offset : base.candle_offset,
      table_notes: ov?.table_notes?.trim() || base.table_notes,
      pacing_steps: base.pacing_steps,
      blueprint: {
        ...base.blueprint,
        candle_style:
          rawCandle && validCandle.has(rawCandle)
            ? rawCandle
            : base.blueprint.candle_style,
        vessel_palette: defaultPalette,
      },
    };
  });
}
