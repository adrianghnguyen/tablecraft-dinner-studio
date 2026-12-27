import { GoogleGenAI } from '@google/genai';
import type {
  CourseSlot,
  DinnerSpec,
  DishMatrix,
  IntakeBreakdown,
  MenuProposal,
  PlatingLevel,
  RecipeSpec,
  SketchDiagram,
  SketchElement,
  SketchElementKind,
  TablescapeOption,
  VariationKey,
  VesselPaletteKey,
  VesselShape,
} from '../types/plan';
import { CURATED_DISH_CATALOG, CURATED_MENU_PRESETS } from '../catalog/curatedMenus';
import { VESSEL_THEMES, buildDefaultDishMatrix } from '../blueprints/svgRenderer';
import { foldText, slugDash } from '../compiler/compileDinnerPlan';
import { buildThemeTablescapes } from '../intake/analyzeFreeText';

export type FreeTierTextModel =
  | 'gemini-4-hydrogen'
  | 'gemini-3.5-flash-lite'
  | 'gemini-3.8-flash';

export const FREE_TIER_MODELS: {
  id: FreeTierTextModel;
  label: string;
  badge: string;
  description: string;
}[] = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    badge: 'Free Tier · Best Quality',
    description: '1M context reasoning & multimodal cookbook/plating vision — $0 on AI Studio Free Tier.',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite',
    badge: 'Free Tier · Fastest + Free Search',
    description: 'Sub-second structured JSON + 500 RPD free Google Search grounding.',
  },
  {
    id: 'gemini-3.8-flash',
    label: 'Gemini 3.8 Flash',
    badge: 'Free Tier · Backup',
    description: 'High-intelligence Flash fallback on the Google AI Studio Free Tier.',
  },
];

const KEY_STORAGE_LOCAL = 'tablecraft_ai_studio_key_v1';
const KEY_STORAGE_SESSION = 'tablecraft_ai_studio_session_key_v1';
const KEY_SCOPE_STORAGE = 'tablecraft_ai_key_scope_v1';
const MODEL_PREF_STORAGE = 'tablecraft_ai_preferred_model_v1';
const USAGE_STATS_STORAGE = 'tablecraft_ai_free_usage_v1';
const RESPONSE_CACHE_STORAGE = 'tablecraft_ai_response_cache_v1';

export type KeyPersistenceScope = 'device' | 'session';

export interface FreeUsageStats {
  day: string;
  requestsToday: number;
  cachedHitsToday: number;
  lastModelUsed?: string;
}

export interface MenuDecisionAuditResult {
  model: string;
  passed: boolean;
  calmnessScore: number;
  confidence: number;
  gates: {
    respects_exclusions_and_derivatives: number;
    solo_chef_single_hands_calm: number;
    single_oven_compatible: number;
  };
  summary: string;
}

export interface PhotoDecisionScoreResult {
  model: string;
  passed: boolean;
  candidacyScore: number;
  confidence: number;
  gates: {
    matches_dish_and_exclusions: number;
    matches_plating_level: number;
    clean_no_watermark: number;
    matches_vessel_and_mood: number;
  };
  summary: string;
}

export interface PostDinnerCoachingResult {
  headline: string;
  wins: string[];
  microTweaks: string[];
  suggestedNextSkill: string;
  encouragement: string;
}

export function getKeyScope(): KeyPersistenceScope {
  try {
    const raw = localStorage.getItem(KEY_SCOPE_STORAGE);
    return raw === 'session' ? 'session' : 'device';
  } catch {
    return 'device';
  }
}

export function getStoredAiStudioKey(): string {
  try {
    const sessionVal = sessionStorage.getItem(KEY_STORAGE_SESSION);
    if (sessionVal && sessionVal.trim()) return sessionVal.trim();
    const localVal = localStorage.getItem(KEY_STORAGE_LOCAL);
    return (localVal || '').trim();
  } catch {
    return '';
  }
}

export function hasAiStudioKey(): boolean {
  return getStoredAiStudioKey().length > 10;
}

export function saveAiStudioKey(key: string, scope: KeyPersistenceScope = 'device'): void {
  const trimmed = (key || '').trim();
  try {
    localStorage.setItem(KEY_SCOPE_STORAGE, scope);
    if (!trimmed) {
      forgetAiStudioKey();
      return;
    }
    if (scope === 'session') {
      sessionStorage.setItem(KEY_STORAGE_SESSION, trimmed);
      localStorage.removeItem(KEY_STORAGE_LOCAL);
    } else {
      localStorage.setItem(KEY_STORAGE_LOCAL, trimmed);
      sessionStorage.removeItem(KEY_STORAGE_SESSION);
    }
  } catch {
    // Ignore storage quota errors in private browsing
  }
}

export function forgetAiStudioKey(): void {
  try {
    localStorage.removeItem(KEY_STORAGE_LOCAL);
    sessionStorage.removeItem(KEY_STORAGE_SESSION);
  } catch {
    // Ignore
  }
}

export function getPreferredFreeModel(): FreeTierTextModel {
  try {
    const stored = localStorage.getItem(MODEL_PREF_STORAGE) as FreeTierTextModel | null;
    if (stored && FREE_TIER_MODELS.some((m) => m.id === stored)) return stored;
  } catch {
    // Ignore
  }
  return 'gemini-4-hydrogen';
}

export function setPreferredFreeModel(model: FreeTierTextModel): void {
  try {
    localStorage.setItem(MODEL_PREF_STORAGE, model);
  } catch {
    // Ignore
  }
}

function todayStamp(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getFreeUsageStats(): FreeUsageStats {
  const today = todayStamp();
  try {
    const raw = localStorage.getItem(USAGE_STATS_STORAGE);
    if (raw) {
      const parsed = JSON.parse(raw) as FreeUsageStats;
      if (parsed.day === today) return parsed;
    }
  } catch {
    // Ignore
  }
  return { day: today, requestsToday: 0, cachedHitsToday: 0 };
}

function bumpUsageStats(opts: { cached?: boolean; model?: string }): void {
  const cur = getFreeUsageStats();
  if (opts.cached) cur.cachedHitsToday += 1;
  else cur.requestsToday += 1;
  if (opts.model) cur.lastModelUsed = opts.model;
  try {
    localStorage.setItem(USAGE_STATS_STORAGE, JSON.stringify(cur));
  } catch {
    // Ignore
  }
}

function hashCacheKey(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `c_${(h >>> 0).toString(36)}`;
}

function readCachedResponse<T>(cacheKey: string): T | null {
  try {
    const raw = localStorage.getItem(RESPONSE_CACHE_STORAGE);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, { ts: number; data: T }>;
    const hit = map[cacheKey];
    if (!hit) return null;
    // Expire after 24 hours
    if (Date.now() - hit.ts > 24 * 60 * 60 * 1000) return null;
    return hit.data;
  } catch {
    return null;
  }
}

function writeCachedResponse<T>(cacheKey: string, data: T): void {
  try {
    const raw = localStorage.getItem(RESPONSE_CACHE_STORAGE);
    const map: Record<string, { ts: number; data: unknown }> = raw ? JSON.parse(raw) : {};
    map[cacheKey] = { ts: Date.now(), data };
    const entries = Object.entries(map).sort((a, b) => b[1].ts - a[1].ts).slice(0, 24);
    localStorage.setItem(RESPONSE_CACHE_STORAGE, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Ignore quota limits
  }
}

export function formatFriendlyGeminiError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err || 'Unknown error');
  if (/API_KEY_INVALID|invalid api key|401|403/i.test(msg)) {
    return 'Google AI Studio rejected the API key. Double-check that you pasted the full free key from aistudio.google.com/apikey.';
  }
  if (/429|RESOURCE_EXHAUSTED|quota|rate limit/i.test(msg)) {
    return 'Free-tier per-minute limit reached briefly. Wait ~20 seconds and try again — your plan progress is safely saved!';
  }
  if (/Failed to fetch|NetworkError|network/i.test(msg)) {
    return 'Could not reach Google AI Studio. Check your internet connection — offline planning still works 100%!';
  }
  return `Gemini request could not complete: ${msg.slice(0, 180)}`;
}

function createClient(apiKeyOverride?: string, apiVersion: 'v1' | 'v1beta' = 'v1beta'): GoogleGenAI {
  const key = (apiKeyOverride || getStoredAiStudioKey()).trim();
  if (!key) {
    throw new Error('Connect a free Google AI Studio API key first (or continue in zero-key Studio Mode).');
  }
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: { apiVersion },
  });
}

function buildModelChain(preferred?: FreeTierTextModel): FreeTierTextModel[] {
  const start = preferred || getPreferredFreeModel();
  const chain: FreeTierTextModel[] = [start];
  for (const m of ['gemini-4-hydrogen', 'gemini-3.5-flash-lite', 'gemini-3.8-flash'] as const) {
    if (!chain.includes(m)) chain.push(m);
  }
  return chain;
}

function extractJsonText(rawText: string): string {
  const trimmed = (rawText || '').trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  if (fenced) return fenced[1].trim();
  const firstBrace = trimmed.indexOf('{');
  const firstBracket = trimmed.indexOf('[');
  if (firstBrace >= 0 && (firstBracket < 0 || firstBrace < firstBracket)) {
    const lastBrace = trimmed.lastIndexOf('}');
    if (lastBrace > firstBrace) return trimmed.slice(firstBrace, lastBrace + 1);
  }
  if (firstBracket >= 0) {
    const lastBracket = trimmed.lastIndexOf(']');
    if (lastBracket > firstBracket) return trimmed.slice(firstBracket, lastBracket + 1);
  }
  return trimmed;
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Resilient Free-Tier `interactions.create` runner with automatic model fallback,
 * rate-limit retry backoff, and optional local response caching.
 */
async function runFreeTierInteraction(opts: {
  apiKey?: string;
  preferredModel?: FreeTierTextModel;
  systemInstruction: string;
  input: unknown;
  jsonSchema?: Record<string, unknown>;
  tools?: Record<string, unknown>[];
  cacheKey?: string;
}): Promise<{ text: string; modelUsed: string }> {
  if (opts.cacheKey) {
    const cached = readCachedResponse<{ text: string; modelUsed: string }>(opts.cacheKey);
    if (cached) {
      bumpUsageStats({ cached: true, model: cached.modelUsed });
      return cached;
    }
  }

  const ai = createClient(opts.apiKey, 'v1beta');
  const chain = buildModelChain(opts.preferredModel);
  let lastError: unknown = null;

  for (const model of chain) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const thinkingLevel = model === 'gemini-3.5-flash-lite' ? 'low' : 'low';
        const req: Record<string, unknown> = {
          model,
          system_instruction: opts.systemInstruction,
          input: opts.input,
          store: false,
          generation_config: {
            thinking_level: thinkingLevel,
          },
        };
        if (opts.jsonSchema && (!opts.tools || opts.tools.length === 0)) {
          req.response_format = {
            type: 'text',
            mime_type: 'application/json',
            schema: opts.jsonSchema,
          };
        }
        if (opts.tools && opts.tools.length > 0) {
          req.tools = opts.tools;
        }

        const interaction = await (ai.interactions.create as (p: unknown) => Promise<{ output_text?: string | null }>)(req);
        const text = String(interaction.output_text || '').trim();
        if (!text) {
          throw new Error(`Empty response from ${model}`);
        }
        bumpUsageStats({ model });
        const out = { text, modelUsed: model };
        if (opts.cacheKey) writeCachedResponse(opts.cacheKey, out);
        return out;
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        if (/API_KEY_INVALID|401/i.test(msg)) {
          throw err;
        }
        if (/429|RESOURCE_EXHAUSTED|503|UNAVAILABLE/i.test(msg) && attempt === 0) {
          await sleep(1400);
          continue;
        }
        // Try next free-tier model in chain
        break;
      }
    }
  }

  throw lastError || new Error('All free-tier Gemini models were temporarily unavailable.');
}

export async function verifyFreeTierConnection(
  candidateKey?: string,
): Promise<{ ok: boolean; modelUsed: string; message: string }> {
  const ai = createClient(candidateKey, 'v1beta');
  const chain = buildModelChain('gemini-3.5-flash-lite');
  let lastErr: unknown = null;
  for (const model of chain) {
    try {
      const resp = await (ai.interactions.create as (p: unknown) => Promise<{ output_text?: string | null }>)({
        model,
        input: 'Reply with exact word: READY',
        store: false,
        generation_config: { thinking_level: model === 'gemini-3.5-flash-lite' ? 'minimal' : 'low' },
      });
      if (resp && resp.output_text) {
        bumpUsageStats({ model });
        return {
          ok: true,
          modelUsed: model,
          message: `Connected to Google AI Studio Free Tier (${model}).`,
        };
      }
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (/API_KEY_INVALID|401/i.test(msg)) break;
    }
  }
  throw new Error(formatFriendlyGeminiError(lastErr));
}

const RECIPE_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    short_title: { type: 'string' },
    course: { type: 'string' },
    make_ahead: { type: 'string' },
    time_label: { type: 'string' },
    fixed_batch: { type: 'boolean' },
    host_note: { type: 'string' },
    source_url: { type: 'string' },
    source_label: { type: 'string' },
    ingredients: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          qty: { type: 'number' },
          unit: { type: 'string' },
          item: { type: 'string' },
          note: { type: 'string' },
          group: { type: 'string' },
          buy_timing: { type: 'string', enum: ['day_before', 'day_of_fresh', 'pantry_check'] },
          est_cost: { type: 'number' },
          substitute: { type: 'string' },
        },
        required: ['item'],
      },
    },
    steps: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          bullets: { type: 'array', items: { type: 'string' } },
        },
        required: ['title', 'bullets'],
      },
    },
  },
  required: ['title', 'ingredients', 'steps'],
};

function sanitizeGeneratedRecipe(
  raw: Record<string, unknown>,
  fallbackCourse: CourseSlot | string,
  idx = 0,
): RecipeSpec {
  const title = String(raw.title || `Chef's ${fallbackCourse}`).trim();
  const shortTitle = String(raw.short_title || title).trim().slice(0, 34);
  const rawUrl = String(raw.source_url || '').trim();
  const safeUrl =
    /^https?:\/\//i.test(rawUrl) && !rawUrl.includes('grounding-api-redirect')
      ? rawUrl
      : undefined;

  const ings = Array.isArray(raw.ingredients)
    ? raw.ingredients
        .filter((i): i is Record<string, unknown> => Boolean(i && typeof i === 'object'))
        .map((i) => ({
          qty: typeof i.qty === 'number' && Number.isFinite(i.qty) ? i.qty : undefined,
          unit: i.unit ? String(i.unit).trim() : undefined,
          item: String(i.item || '').trim(),
          note: i.note ? String(i.note).trim() : undefined,
          group: i.group ? String(i.group).trim() : undefined,
          buy_timing: (['day_before', 'day_of_fresh', 'pantry_check'].includes(String(i.buy_timing))
            ? String(i.buy_timing)
            : undefined) as 'day_before' | 'day_of_fresh' | 'pantry_check' | undefined,
          est_cost:
            typeof i.est_cost === 'number' && Number.isFinite(i.est_cost) ? i.est_cost : undefined,
          substitute: i.substitute ? String(i.substitute).trim() : undefined,
        }))
        .filter((i) => i.item.length > 0)
    : [];

  const steps = Array.isArray(raw.steps)
    ? raw.steps
        .map((st) => {
          if (typeof st === 'string') return st.trim();
          if (st && typeof st === 'object') {
            const obj = st as Record<string, unknown>;
            const stTitle = String(obj.title || 'Step').trim();
            const bullets = Array.isArray(obj.bullets)
              ? obj.bullets.map((b) => String(b).trim()).filter(Boolean)
              : [];
            return { title: stTitle, bullets: bullets.length ? bullets : [stTitle] };
          }
          return '';
        })
        .filter((s) => (typeof s === 'string' ? s.length > 0 : s.bullets.length > 0))
    : ['Prepare and season carefully before plating.'];

  return {
    id: `${slugDash(title, `ai-dish-${idx + 1}`)}-${Date.now().toString(36).slice(-3)}`,
    course: String(raw.course || fallbackCourse).trim(),
    short_title: shortTitle,
    title,
    base_guests: 4,
    make_ahead: String(raw.make_ahead || 'Prep components ahead; quick finish').trim(),
    time_label: String(raw.time_label || '25m').trim(),
    plating_level: 'Elevated',
    fixed_batch: Boolean(raw.fixed_batch),
    host_note: raw.host_note ? String(raw.host_note).trim() : undefined,
    source_url: safeUrl,
    source_label: String(
      raw.source_label || (safeUrl ? new URL(safeUrl).hostname.replace(/^www\./, '') : 'House Original'),
    ).trim(),
    origin_badge: safeUrl ? 'Web URL' : 'AI Original',
    ingredients: ings.length ? ings : [{ item: title, buy_timing: 'day_before', est_cost: 8 }],
    steps,
  };
}

export async function generateMenuWithGemini(params: {
  prompt: string;
  guests: number;
  dietaryRestrictions: string[];
  exclusions: string[];
  useWebSearch?: boolean;
}): Promise<{ title: string; subtitle: string; recipes: RecipeSpec[]; modelUsed: string }> {
  const exclusionsNote = params.exclusions.length
    ? `CRITICAL HARD EXCLUSIONS (NEVER INCLUDE EVEN AS DERIVATIVES): ${params.exclusions.join('; ')}`
    : 'No explicit ingredient exclusions.';
  const dietNote = params.dietaryRestrictions.length
    ? `Dietary requirements: ${params.dietaryRestrictions.join(', ')}.`
    : 'Open omnivore menu.';

  const systemInstruction = [
    'You are an experienced solo-chef dinner party sommelier designing calm, high-make-ahead menus for 1 pair of hands and 1 home oven.',
    'Design a cohesive 5-course dinner menu across exact courses: "Aperitif", "Welcome Snack", "Star Main", "Counterpoint", "Dessert".',
    'Prioritize >=60% make-ahead prep (braises, marinades, chilled desserts, pre-batched syrups) and zero simultaneous oven temperature clashes.',
    'Use crisp bullet-first steps ({ title, bullets[] }) with each bullet <= 14 words. Include store substitutes on specialty items.',
    exclusionsNote,
    dietNote,
  ].join('\n');

  const userPrompt = [
    `Host request: "${params.prompt}" for ${params.guests} guests (base recipe quantities scaled for 4 guests).`,
    'Return ONLY valid JSON matching: { "title": string, "subtitle": string, "recipes": [5 recipe objects for Aperitif, Welcome Snack, Star Main, Counterpoint, Dessert] }.',
  ].join('\n');

  const schema = {
    type: 'object',
    properties: {
      title: { type: 'string' },
      subtitle: { type: 'string' },
      recipes: {
        type: 'array',
        items: RECIPE_JSON_SCHEMA,
      },
    },
    required: ['title', 'recipes'],
  };

  const cacheKey = hashCacheKey(
    `menu|${params.prompt}|${params.guests}|${params.dietaryRestrictions.join(',')}|${params.exclusions.join(',')}|${Boolean(params.useWebSearch)}`,
  );

  const { text, modelUsed } = await runFreeTierInteraction({
    preferredModel: params.useWebSearch ? 'gemini-3.5-flash-lite' : undefined,
    systemInstruction,
    input: userPrompt,
    jsonSchema: params.useWebSearch ? undefined : schema,
    tools: params.useWebSearch ? [{ type: 'google_search' }] : undefined,
    cacheKey,
  });

  const parsed = JSON.parse(extractJsonText(text)) as {
    title?: string;
    subtitle?: string;
    recipes?: Record<string, unknown>[];
  };
  const slots: CourseSlot[] = ['Aperitif', 'Welcome Snack', 'Star Main', 'Counterpoint', 'Dessert'];
  const recipes = (parsed.recipes || []).slice(0, 5).map((r, i) =>
    sanitizeGeneratedRecipe(r, slots[i] || 'Star Main', i),
  );
  if (!recipes.length) {
    throw new Error('Gemini did not return valid courses; try a slightly more specific craving.');
  }
  return {
    title: String(parsed.title || 'Custom Candlelit Menu').trim(),
    subtitle: String(parsed.subtitle || recipes.map((r) => r.short_title).join(' · ')).trim(),
    recipes,
    modelUsed,
  };
}

/**
 * Generates 3 distinct, selectable 5-course menu proposals around ANY free-flow intake:
 * - Single ingredient spark ("wild mushrooms & thyme")
 * - Full theme brief with inline logistics
 * - Pinned arbitrary anchor recipe (preserved verbatim in its course slot while generating the other 4!)
 * - Open-ended "help me design" prompt
 * - Follow-up refinement feedback steering
 */
export async function proposeMenusWithGemini(params: {
  prompt: string;
  guests: number;
  dietaryRestrictions: string[];
  exclusions: string[];
  useWebSearch?: boolean;
  apiKey?: string;
  breakdown?: IntakeBreakdown;
  anchorRecipe?: RecipeSpec | null;
  feedbackNote?: string;
  vesselPalette?: VesselPaletteKey;
}): Promise<{ proposals: MenuProposal[]; modelUsed: string }> {
  const slots: CourseSlot[] = ['Aperitif', 'Welcome Snack', 'Star Main', 'Counterpoint', 'Dessert'];
  const anchor = params.anchorRecipe || null;
  const anchorCourse: CourseSlot | undefined = anchor
    ? (slots.find((s) => s.toLowerCase() === String(anchor.course).toLowerCase()) || 'Star Main')
    : undefined;
  const missingCourses: CourseSlot[] = anchorCourse
    ? slots.filter((s) => s !== anchorCourse)
    : slots;
  const palette: VesselPaletteKey = params.vesselPalette || 'warm_cream';

  const exclusionsNote = params.exclusions.length
    ? `CRITICAL HARD EXCLUSIONS (NEVER INCLUDE EVEN AS DERIVATIVES): ${params.exclusions.join('; ')}`
    : 'No explicit ingredient exclusions.';
  const dietNote = params.dietaryRestrictions.length
    ? `Dietary requirements: ${params.dietaryRestrictions.join(', ')}.`
    : 'Open omnivore menu.';
  const breakdownHint = params.breakdown
    ? [
        `Intake mode: ${params.breakdown.mode_label}.`,
        params.breakdown.anchor_ingredients.length
          ? `Key anchor ingredients: ${params.breakdown.anchor_ingredients.join(', ')}.`
          : '',
        params.breakdown.vibe_tags.length
          ? `Desired vibes: ${params.breakdown.vibe_tags.join(', ')}.`
          : '',
      ]
        .filter(Boolean)
        .join(' ')
    : '';
  const feedbackHint = params.feedbackNote?.trim()
    ? `HOST FOLLOW-UP REFINEMENT REQUEST: "${params.feedbackNote.trim()}"`
    : '';

  const anchorIngSummary = anchor
    ? anchor.ingredients
        .map((i) => (typeof i === 'string' ? i : i.item))
        .filter(Boolean)
        .slice(0, 12)
        .join(', ')
    : '';

  const systemInstruction = [
    'You are an experienced solo-chef dinner party sommelier designing calm, high-make-ahead menus for 1 pair of hands and 1 home oven.',
    anchor
      ? [
          `The host has LOCKED an exact anchor recipe in "${anchorCourse}": "${anchor.title}" (key ingredients: ${anchorIngSummary}).`,
          `Do NOT rewrite or replace the anchor dish. Propose EXACTLY 3 distinct complementary dinner theme directions around it, each providing ONLY the 4 missing courses (${missingCourses.join(', ')}):`,
          '  1. "Calm Make-Ahead Pairing" (>=70% day-before prep so the anchor dish is your sole dinner-night focus)',
          '  2. "Bright Citrus & Herb Counterpoint" (vibrant acid/herb contrasts & crisp textures that lift the anchor dish)',
          '  3. "Cozy Elevated Bistro" (warm comforting accompaniments & restaurant polish around the anchor dish)',
          'Prioritize shared herbs/aromatics/citrus with the anchor dish and avoid oven temperature clashes.',
        ].join('\n')
      : [
          'Propose EXACTLY 3 distinct 5-course dinner menu directions tailored to the host brief:',
          '  1. "Calm Make-Ahead Bistro" (>=70% day-before prep, ultra-low dinner-night hands)',
          '  2. "Bright Modern Seasonal" (vibrant acid/herb contrast & crisp textures)',
          '  3. "Cozy Crowd-Pleaser Elevated" (warm comforting centerpiece with restaurant polish)',
          'Every proposal MUST include 5 courses in exact order: "Aperitif", "Welcome Snack", "Star Main", "Counterpoint", "Dessert".',
        ].join('\n'),
    'Keep each recipe concise and practical: 4-6 atomic ingredients with realistic USD est_cost & buy_timing, and 2-3 crisp bullet-first method steps ({ title, bullets[] }).',
    'Include EXACTLY 3 compact theme-matched "tablescape_options" objects (A, B, C) per proposal: { title, vibe, summary, linens_lighting, music_cue, candle_style ("taper"|"votive"|"lantern") }.',
    exclusionsNote,
    dietNote,
    breakdownHint,
    feedbackHint,
  ]
    .filter(Boolean)
    .join('\n');

  const conciseBrief =
    anchor && params.prompt.includes('\n')
      ? `Design 3 distinct dinner themes around "${anchor.title}"`
      : `Host free-flow brief: "${params.prompt}"`;

  const userPrompt = [
    `${conciseBrief} for ${params.guests} guests (write base ingredient quantities for 4 guests).`,
    anchor
      ? `Generate EXACTLY 3 complementary themes (4 missing courses each: ${missingCourses.join(', ')}) tailored around "${anchor.title}".`
      : 'Generate EXACTLY 3 complete 5-course proposals.',
    'Return ONLY valid JSON: { "proposals": [ { "direction_badge", "title", "subtitle", "why_it_works", "make_ahead_summary", "recipes": [...], "tablescape_options": [3 compact objects] } ] }.',
  ].join('\n');

  const tablescapeMiniSchema = {
    type: 'object',
    properties: {
      title: { type: 'string' },
      vibe: { type: 'string' },
      summary: { type: 'string' },
      linens_lighting: { type: 'string' },
      music_cue: { type: 'string' },
      candle_style: { type: 'string', enum: ['taper', 'votive', 'lantern'] },
    },
    required: ['title', 'summary'],
  };

  const proposalSchema = {
    type: 'object',
    properties: {
      proposals: {
        type: 'array',
        minItems: 3,
        maxItems: 3,
        items: {
          type: 'object',
          properties: {
            direction_badge: { type: 'string' },
            title: { type: 'string' },
            subtitle: { type: 'string' },
            why_it_works: { type: 'string' },
            make_ahead_summary: { type: 'string' },
            recipes: { type: 'array', items: RECIPE_JSON_SCHEMA },
            tablescape_options: {
              type: 'array',
              minItems: 3,
              maxItems: 3,
              items: tablescapeMiniSchema,
            },
          },
          required: ['title', 'recipes'],
        },
      },
    },
    required: ['proposals'],
  };

  const cacheKey = hashCacheKey(
    `proposals5|${params.prompt}|${params.guests}|${params.dietaryRestrictions.join(',')}|${params.exclusions.join(',')}|${anchor?.id || ''}|${params.feedbackNote || ''}|${Boolean(params.useWebSearch)}`,
  );

  const { text, modelUsed } = await runFreeTierInteraction({
    apiKey: params.apiKey,
    preferredModel: 'gemini-3.5-flash-lite',
    systemInstruction,
    input: userPrompt,
    jsonSchema: params.useWebSearch ? undefined : proposalSchema,
    tools: params.useWebSearch ? [{ type: 'google_search' }] : undefined,
    cacheKey,
  });

  const parsed = JSON.parse(extractJsonText(text)) as {
    proposals?: Record<string, unknown>[];
  };
  const rawList = Array.isArray(parsed.proposals) ? parsed.proposals : [];

  const proposals: MenuProposal[] = rawList
    .slice(0, 3)
    .map((p, pIdx) => {
      const rawRecipes = Array.isArray(p.recipes)
        ? (p.recipes as Record<string, unknown>[])
        : [];
      const recipes: RecipeSpec[] = [];

      if (anchor && anchorCourse) {
        const sanitizedPool = rawRecipes.map((r, rIdx) => {
          const requestedCourse = String(r.course || '');
          const matchedSlot =
            missingCourses.find(
              (ms) => ms.toLowerCase() === requestedCourse.toLowerCase(),
            ) || missingCourses[rIdx % missingCourses.length];
          const spec = sanitizeGeneratedRecipe(r, matchedSlot, pIdx * 10 + rIdx);
          spec.id = `${spec.id}-p${pIdx + 1}`;
          return spec;
        });

        for (const slot of slots) {
          if (slot === anchorCourse) {
            const exactAnchor = structuredClone(anchor);
            exactAnchor.course = anchorCourse;
            recipes.push(exactAnchor);
          } else {
            const match =
              sanitizedPool.find(
                (r) =>
                  r.course.toLowerCase() === slot.toLowerCase() &&
                  !recipes.some((existing) => existing.id === r.id),
              ) ||
              sanitizedPool.find(
                (r) => !recipes.some((existing) => existing.id === r.id),
              );
            if (match) {
              match.course = slot;
              recipes.push(match);
            }
          }
        }
      } else {
        rawRecipes.slice(0, 5).forEach((r, rIdx) => {
          const spec = sanitizeGeneratedRecipe(r, slots[rIdx] || 'Star Main', pIdx * 10 + rIdx);
          spec.id = `${spec.id}-p${pIdx + 1}`;
          recipes.push(spec);
        });
      }

      const propTitle = String(p.title || `Proposed Menu ${pIdx + 1}`).trim();
      const propSubtitle = String(
        p.subtitle || recipes.map((r) => r.short_title || r.title).slice(1, 4).join(' · '),
      ).trim();

      const rawTables = Array.isArray(p.tablescape_options)
        ? (p.tablescape_options as Record<string, unknown>[]).map((tb) => ({
            title: tb.title ? String(tb.title) : undefined,
            vibe: tb.vibe ? String(tb.vibe) : undefined,
            summary: tb.summary ? String(tb.summary) : undefined,
            linens_lighting: tb.linens_lighting ? String(tb.linens_lighting) : undefined,
            music_cue: tb.music_cue ? String(tb.music_cue) : undefined,
            blueprint: tb.candle_style
              ? {
                  runner_color: '#E6D7C3',
                  linen_tone: '#FAF4EA',
                  vessel_palette: palette,
                  candle_style: String(tb.candle_style) as 'taper' | 'votive' | 'lantern',
                  greenery_note: '',
                  accent_color: '#A44528',
                }
              : undefined,
          }))
        : undefined;

      const themeTablescapes: TablescapeOption[] = buildThemeTablescapes(
        propTitle,
        `${propSubtitle} ${params.breakdown?.vibe_tags.join(' ') || ''}`,
        palette,
        rawTables,
      );

      return {
        id: `prop-${pIdx + 1}-${Date.now().toString(36).slice(-4)}`,
        direction_badge: String(
          p.direction_badge ||
            ['Option A · Make-Ahead Calm', 'Option B · Bright Seasonal', 'Option C · Cozy Elevated'][pIdx] ||
            'Proposed Direction',
        ).trim(),
        title: propTitle,
        subtitle: propSubtitle,
        why_it_works: String(
          p.why_it_works || 'Balanced for one pair of hands and zero oven temperature clashes.',
        ).trim(),
        make_ahead_summary: String(
          p.make_ahead_summary || '70% day-before prep · relaxed dinner-night finish',
        ).trim(),
        recipes,
        keeps_anchor_recipe: Boolean(anchor && anchorCourse),
        anchor_course: anchorCourse,
        tablescape_options: themeTablescapes,
      };
    })
    .filter((p) => p.recipes.length >= 3);

  if (!proposals.length) {
    throw new Error('Could not parse menu proposals — try phrasing your idea with a main ingredient or cuisine.');
  }

  if (proposals.length < 3) {
    const seenTitles = new Set(proposals.map((p) => p.title.toLowerCase().trim()));
    const fallbackPool = proposeMenusOffline({
      prompt: params.prompt,
      dietaryRestrictions: params.dietaryRestrictions,
      exclusions: params.exclusions,
      breakdown: params.breakdown,
      anchorRecipe: params.anchorRecipe,
      vesselPalette: palette,
    });
    for (const fb of fallbackPool) {
      if (proposals.length >= 3) break;
      const key = fb.title.toLowerCase().trim();
      if (!seenTitles.has(key)) {
        seenTitles.add(key);
        proposals.push(fb);
      }
    }
  }

  return { proposals, modelUsed };
}

/**
 * Instant zero-key proposal matcher so users without an API key can also type
 * ANY free-flow text (ingredient spark, theme, pasted anchor recipe, or "help me design")
 * and get 3 curated solo-chef menu suggestions with theme-matched tablescapes.
 */
export function proposeMenusOffline(params: {
  prompt: string;
  dietaryRestrictions: string[];
  exclusions: string[];
  breakdown?: IntakeBreakdown;
  anchorRecipe?: RecipeSpec | null;
  vesselPalette?: VesselPaletteKey;
}): MenuProposal[] {
  const anchor = params.anchorRecipe || null;
  const slots: CourseSlot[] = ['Aperitif', 'Welcome Snack', 'Star Main', 'Counterpoint', 'Dessert'];
  const anchorCourse: CourseSlot | undefined = anchor
    ? (slots.find((s) => s.toLowerCase() === String(anchor.course).toLowerCase()) || 'Star Main')
    : undefined;
  const palette: VesselPaletteKey = params.vesselPalette || 'warm_cream';

  const anchorIngText = anchor
    ? anchor.ingredients.map((i) => (typeof i === 'string' ? i : i.item)).join(' ')
    : '';
  const searchSource = `${params.prompt} ${params.breakdown?.anchor_ingredients.join(' ') || ''} ${params.breakdown?.vibe_tags.join(' ') || ''} ${anchor?.title || ''} ${anchorIngText}`;
  const tokens = foldText(searchSource)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3);
  const exclFold = params.exclusions
    .map((e) => foldText(e).replace(/^strictly\s+no\s+|^no\s+/, '').trim())
    .filter(Boolean);

  const scoredPresets = CURATED_MENU_PRESETS.map((preset) => {
    const presetRecipes = preset.recipe_ids
      .map((id) => CURATED_DISH_CATALOG.find((d) => d.id === id))
      .filter((r): r is RecipeSpec => Boolean(r))
      .map((r) => structuredClone(r));

    const hay = foldText(
      `${preset.title} ${preset.tagline} ${preset.cuisine_badge} ${preset.dietary_badges.join(' ')} ${presetRecipes.map((r) => r.title).join(' ')}`,
    );
    let score = 0;
    for (const tk of tokens) {
      if (hay.includes(tk)) score += 3;
    }
    for (const d of params.dietaryRestrictions) {
      if (hay.includes(foldText(d))) score += 4;
    }
    for (const ex of exclFold) {
      if (ex && hay.includes(ex)) score -= 20;
    }
    return { preset, presetRecipes, score };
  }).sort((a, b) => b.score - a.score);

  return scoredPresets.slice(0, 3).map(({ preset, presetRecipes }, idx) => {
    const recipes: RecipeSpec[] = anchor && anchorCourse
      ? slots.map((slot) => {
          if (slot === anchorCourse) {
            const exactAnchor = structuredClone(anchor);
            exactAnchor.course = anchorCourse;
            return exactAnchor;
          }
          const matched = presetRecipes.find(
            (r) => r.course.toLowerCase() === slot.toLowerCase(),
          );
          return matched ? { ...matched, course: slot } : presetRecipes[0];
        })
      : presetRecipes;

    const title = anchor
      ? `${preset.cuisine_badge} Theme for ${anchor.short_title || anchor.title}`
      : preset.title;
    const subtitle = anchor
      ? recipes
          .filter((r) => ['Star Main', 'Counterpoint', 'Dessert'].includes(String(r.course)))
          .map((r) => r.short_title || r.title)
          .join(' · ')
      : preset.tagline;

    return {
      id: `offline-prop-${preset.id}${anchor ? '-anchor' : ''}`,
      direction_badge: `${['Proposal A', 'Proposal B', 'Proposal C'][idx]} · ${preset.cuisine_badge}`,
      title,
      subtitle,
      why_it_works: anchor
        ? `Keeps "${anchor.title}" verbatim and pairs 4 complementary solo-chef courses.`
        : `Chef-tested solo-chef workflow (${preset.default_serving_format}).`,
      make_ahead_summary: preset.make_ahead_highlight,
      recipes,
      keeps_anchor_recipe: Boolean(anchor && anchorCourse),
      anchor_course: anchorCourse,
      tablescape_options: buildThemeTablescapes(
        title,
        `${preset.vibe} ${preset.cuisine_badge} ${params.breakdown?.vibe_tags.join(' ') || ''}`,
        palette,
      ),
    };
  });
}

export async function extractRecipeWithGemini(params: {
  course: CourseSlot;
  url?: string;
  imageBase64?: string;
  imageMimeType?: string;
  notes?: string;
  exclusions: string[];
}): Promise<{ recipe: RecipeSpec; modelUsed: string }> {
  const systemInstruction = [
    'Extract and structure the recipe for a solo-chef dinner host (base_guests = 4 unless stated).',
    'Include sub-recipe ingredient groups (brines, sauces, garnishes), atomic items (never "oil + salt" on one line), realistic grocery est_cost in USD, buy_timing ("day_before" | "day_of_fresh" | "pantry_check"), and bullet-first method steps ({ title, bullets[] }).',
    params.exclusions.length
      ? `Adapt safely if needed to honor hard exclusions: ${params.exclusions.join('; ')}`
      : '',
    'Return ONLY valid JSON matching the recipe object schema.',
  ]
    .filter(Boolean)
    .join('\n');

  if (params.url && /^https?:\/\//i.test(params.url.trim())) {
    const cleanUrl = params.url.trim();
    const { text, modelUsed } = await runFreeTierInteraction({
      systemInstruction,
      input: `Extract the full recipe from this URL for the "${params.course}" course: ${cleanUrl}\n${params.notes || ''}\nReturn ONLY JSON with title, short_title, make_ahead, time_label, host_note, ingredients[], and steps[].`,
      tools: [{ type: 'url_context' }],
      cacheKey: hashCacheKey(`url|${cleanUrl}|${params.course}`),
    });
    const raw = JSON.parse(extractJsonText(text)) as Record<string, unknown>;
    raw.source_url = cleanUrl;
    return {
      recipe: sanitizeGeneratedRecipe(raw, params.course),
      modelUsed,
    };
  }

  if (params.imageBase64 && params.imageMimeType) {
    const { text, modelUsed } = await runFreeTierInteraction({
      preferredModel: 'gemini-4-hydrogen',
      systemInstruction,
      input: [
        {
          type: 'image',
          mime_type: params.imageMimeType,
          data: params.imageBase64,
        },
        {
          type: 'text',
          text: `Extract the complete recipe from this cookbook/card photo for the "${params.course}" course. ${params.notes || ''}`,
        },
      ],
      jsonSchema: RECIPE_JSON_SCHEMA,
    });
    const raw = JSON.parse(extractJsonText(text)) as Record<string, unknown>;
    raw.source_label = raw.source_label || 'Scanned Recipe Card';
    return {
      recipe: sanitizeGeneratedRecipe(raw, params.course),
      modelUsed,
    };
  }

  throw new Error('Provide either a recipe URL or a cookbook/screenshot image.');
}

export async function adaptDishWithGemini(params: {
  recipe: RecipeSpec;
  instruction: string;
  exclusions: string[];
}): Promise<{ recipe: RecipeSpec; modelUsed: string }> {
  const systemInstruction = [
    'You are a solo-chef culinary co-pilot modifying one course of a dinner party menu.',
    'Preserve bullet-first steps ({ title, bullets[] }), atomic shopping ingredients, and make-ahead calmness.',
    params.exclusions.length ? `Strictly enforce exclusions: ${params.exclusions.join('; ')}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const { text, modelUsed } = await runFreeTierInteraction({
    systemInstruction,
    input: `Current dish JSON:\n${JSON.stringify({
      title: params.recipe.title,
      course: params.recipe.course,
      make_ahead: params.recipe.make_ahead,
      ingredients: params.recipe.ingredients,
      steps: params.recipe.steps,
    })}\n\nRequested modification: "${params.instruction}"`,
    jsonSchema: RECIPE_JSON_SCHEMA,
  });

  const raw = JSON.parse(extractJsonText(text)) as Record<string, unknown>;
  const updated = sanitizeGeneratedRecipe(raw, params.recipe.course);
  updated.id = params.recipe.id;
  return { recipe: updated, modelUsed };
}

function clampCoord(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

export async function generateCustomPlatingMatrixWithGemini(params: {
  recipe: RecipeSpec;
  vesselPalette: VesselPaletteKey;
  exclusions: string[];
  styleHint?: string;
}): Promise<{ matrix: DishMatrix; modelUsed: string }> {
  const fallbackMatrix = buildDefaultDishMatrix(params.recipe, params.vesselPalette);
  const vesselName = VESSEL_THEMES[params.vesselPalette]?.label || 'Warm Matte Cream Stoneware';

  const systemInstruction = [
    'You are an editorial plating director creating a 3x3 home-replicable plating matrix (Effortless, Elevated, Stretch x A, B, C) with parametric 320x220 SVG blueprint coordinates.',
    `Home vessel palette: ${vesselName}.`,
    params.exclusions.length ? `Hard exclusions: ${params.exclusions.join('; ')}` : '',
    params.styleHint?.trim() ? `Host plating style preference: "${params.styleHint.trim()}".` : '',
    'Valid vessel_shape: "round" | "oval" | "bowl" | "platter" | "glass". Valid view: "overhead" | "side" (use "side" + "glass" for drinks).',
    'Valid element kind: "hero" | "lean" | "crescent" | "mound" | "sauce" | "dots" | "arc" | "garnish" | "scatter" | "side" | "glass_fill".',
    'Keep element x in 75..245, y in 55..165, rx in 14..70, ry in 8..48, and 3 distinct pins (1..3) per variation with warm realistic hex colors.',
    'Keep steps concise (2-3 bullets, <= 14 words each) and include everyday spoon/bowl tool fallbacks.',
  ]
    .filter(Boolean)
    .join('\n');

  const ingSummary = params.recipe.ingredients
    .map((i) => (typeof i === 'string' ? i : i.item))
    .slice(0, 8)
    .join(', ');

  const cacheKey = hashCacheKey(
    `matrix|${params.recipe.title}|${ingSummary}|${params.vesselPalette}|${params.styleHint || ''}`,
  );

  const { text, modelUsed } = await runFreeTierInteraction({
    systemInstruction,
    input: `Generate a 3x3 plating matrix JSON for "${params.recipe.title}" (Course: ${params.recipe.course}; Key components: ${ingSummary}).
Return JSON shape:
{
  "Effortless": { "time_per_plate": "~40s / plate", "variations": { "A": VarObj, "B": VarObj, "C": VarObj } },
  "Elevated": { "time_per_plate": "~75s / plate", "variations": { "A": VarObj, "B": VarObj, "C": VarObj } },
  "Stretch": { "time_per_plate": "~2.5m / plate", "variations": { "A": VarObj, "B": VarObj, "C": VarObj } }
}
where each VarObj has: { "title", "summary", "vessel", "tools", "steps": [string], "tip"?: string, "sketch_diagram": { "vessel_shape", "view", "rim_note", "elements": [{ "pin": 1, "label", "clock", "kind", "x", "y", "rx", "ry", "color", "note" }] } }`,
    cacheKey,
  });

  const raw = JSON.parse(extractJsonText(text)) as Record<string, unknown>;
  const validVessels = new Set(['round', 'oval', 'bowl', 'platter', 'glass']);
  const validKinds = new Set([
    'hero',
    'lean',
    'crescent',
    'mound',
    'sauce',
    'dots',
    'arc',
    'garnish',
    'scatter',
    'side',
    'glass_fill',
  ]);

  const out: DishMatrix = structuredClone(fallbackMatrix);
  for (const level of ['Effortless', 'Elevated', 'Stretch'] as PlatingLevel[]) {
    const rawLvl = raw[level] as Record<string, unknown> | undefined;
    if (!rawLvl || typeof rawLvl !== 'object') continue;
    if (rawLvl.time_per_plate) out[level].time_per_plate = String(rawLvl.time_per_plate);
    const rawVars = rawLvl.variations as Record<string, unknown> | undefined;
    if (!rawVars || typeof rawVars !== 'object') continue;

    for (const vKey of ['A', 'B', 'C'] as VariationKey[]) {
      const rv = rawVars[vKey] as Record<string, unknown> | undefined;
      if (!rv || typeof rv !== 'object') continue;
      const baseCell = fallbackMatrix[level].variations[vKey];
      const rsd = (rv.sketch_diagram || {}) as Record<string, unknown>;
      const rawEls = Array.isArray(rsd.elements) ? rsd.elements : [];

      const elements: SketchElement[] = rawEls
        .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
        .slice(0, 4)
        .map((e, idx) => ({
          pin: idx + 1,
          label: String(e.label || `Element ${idx + 1}`).slice(0, 28),
          clock: e.clock ? String(e.clock).slice(0, 18) : undefined,
          kind: (validKinds.has(String(e.kind))
            ? String(e.kind)
            : 'hero') as SketchElementKind,
          x: clampCoord(e.x, 68, 252, 140 + idx * 20),
          y: clampCoord(e.y, 44, 172, 96 + idx * 14),
          rx: clampCoord(e.rx, 12, 74, 28),
          ry: clampCoord(e.ry, 8, 50, 18),
          color: /^#[0-9a-f]{6}$/i.test(String(e.color || ''))
            ? String(e.color)
            : ['#C46A42', '#D9A76A', '#4E7D52', '#8E5438'][idx % 4],
          note: String(e.note || 'Place cleanly with tidy margin.').slice(0, 90),
        }));

      const vShape = validVessels.has(String(rsd.vessel_shape))
        ? (String(rsd.vessel_shape) as VesselShape)
        : baseCell.sketch_diagram.vessel_shape;

      const sd: SketchDiagram = {
        vessel_shape: vShape,
        view: rsd.view === 'side' || vShape === 'glass' ? 'side' : 'overhead',
        vessel_color: vShape === 'glass' ? 'clear_glass' : params.vesselPalette,
        rim_note: String(rsd.rim_note || baseCell.sketch_diagram.rim_note || 'Overhead chef blueprint'),
        elements: elements.length ? elements : baseCell.sketch_diagram.elements,
      };

      out[level].variations[vKey] = {
        title: String(rv.title || baseCell.title).trim(),
        summary: String(rv.summary || baseCell.summary).trim(),
        vessel: String(rv.vessel || baseCell.vessel).trim(),
        tools: String(rv.tools || baseCell.tools).trim(),
        steps: Array.isArray(rv.steps) && rv.steps.length
          ? rv.steps.map((s) => String(s).trim()).filter(Boolean)
          : baseCell.steps,
        tip_title: rv.tip ? "Chef's Pass Tip" : baseCell.tip_title,
        tip: rv.tip ? String(rv.tip).trim() : baseCell.tip,
        source_kind: 'blueprint',
        sketch_diagram: sd,
      };
    }
  }

  return { matrix: out, modelUsed };
}

/**
 * Calls the Free-Tier Gemini Decisions API (`POST /v1beta/decisions`, 0 output tokens!)
 * on `gemini-decision-2` with automatic fallback to `gemini-decision-1`.
 */
async function callFreeDecisionsApi(
  input: unknown,
  questions: Record<string, unknown>,
): Promise<{ answers: Record<string, Record<string, unknown>>; model: string }> {
  const ai = createClient(undefined, 'v1beta');
  for (const model of ['gemini-decision-2', 'gemini-decision-1']) {
    try {
      const res = await (
        ai.decisions.create as (p: unknown) => Promise<{
          answers?: Record<string, Record<string, unknown>>;
        }>
      )({
        model,
        input,
        questions,
      });
      if (res && res.answers) {
        bumpUsageStats({ model });
        return { answers: res.answers, model };
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/API_KEY_INVALID|401/i.test(msg)) throw err;
    }
  }
  throw new Error('Decisions API was unavailable for this key or region.');
}

export async function auditMenuWithDecisionsApi(
  spec: Pick<DinnerSpec, 'title' | 'guests' | 'exclusions' | 'dietary_restrictions' | 'recipes'>,
): Promise<MenuDecisionAuditResult> {
  const menuSummary = spec.recipes
    .map((r) => {
      const ings = r.ingredients
        .map((i) => (typeof i === 'string' ? i : `${i.item}${i.note ? ` (${i.note})` : ''}`))
        .join(', ');
      return `- [${r.course}] ${r.title} (${r.make_ahead || 'Day-Of'}): ${ings}`;
    })
    .join('\n');

  const inputText = [
    `Dinner Menu: ${spec.title} for ${spec.guests} guests (1 solo home chef, 1 standard oven).`,
    `Dietary restrictions: ${(spec.dietary_restrictions || []).join(', ') || 'None'}.`,
    `Hard exclusions: ${(spec.exclusions || []).join('; ') || 'None'}.`,
    'Courses & Ingredients:',
    menuSummary,
  ].join('\n');

  const cacheKey = hashCacheKey(`dec_menu|${inputText}`);
  const cached = readCachedResponse<MenuDecisionAuditResult>(cacheKey);
  if (cached) {
    bumpUsageStats({ cached: true, model: cached.model });
    return cached;
  }

  const { answers, model } = await callFreeDecisionsApi(inputText, {
    respects_exclusions: {
      type: 'noul',
      instructions:
        'Does every dish strictly respect all listed dietary restrictions and hard exclusions, including hidden culinary derivatives (e.g., worcestershire/dashi for fish, farro/spelt/soy sauce for gluten, ghee/pecorino for dairy)? Answer yes if no restrictions/exclusions are violated.',
    },
    solo_chef_calm: {
      type: 'noul',
      instructions:
        'Can a single solo home cook realistically execute final dinner-night service for these courses without having to actively cook 3+ high-touch a-la-minute dishes simultaneously?',
    },
    oven_compatible: {
      type: 'noul',
      instructions:
        'Can this menu be cooked with a single home oven without incompatible oven temperatures required at the exact same service moment?',
    },
    make_ahead_calmness: {
      type: 'score',
      instructions:
        'Rate overall solo-chef calmness, make-ahead balance, and flavor contrast across the courses.',
      criteria: [
        '1/5 — Chaotic: multiple last-minute frying/searing bottlenecks or hard dietary violation.',
        '2/5 — Heavy last-minute load: low make-ahead cushion for one pair of hands.',
        '3/5 — Manageable: workable for an attentive cook, moderate day-of prep.',
        '4/5 — Calm & well-paced: strong make-ahead foundation and balanced textures/acid.',
        '5/5 — Effortless bistro flow: high make-ahead ratio, zero bottlenecks, cohesive contrast.',
      ],
    },
  });

  const gExcl = Number(answers.respects_exclusions?.noul ?? 0.9);
  const gCalm = Number(answers.solo_chef_calm?.noul ?? 0.85);
  const gOven = Number(answers.oven_compatible?.noul ?? 0.9);
  const rawScore = Number(answers.make_ahead_calmness?.score ?? 3);
  const calmnessScore = Number((rawScore + 1).toFixed(2));
  const confidence = Number(answers.make_ahead_calmness?.confidence ?? 0.8);
  const passed = gExcl >= 0.72 && gCalm >= 0.65 && gOven >= 0.65 && calmnessScore >= 3.4;

  const result: MenuDecisionAuditResult = {
    model,
    passed,
    calmnessScore,
    confidence,
    gates: {
      respects_exclusions_and_derivatives: Number(gExcl.toFixed(2)),
      solo_chef_single_hands_calm: Number(gCalm.toFixed(2)),
      single_oven_compatible: Number(gOven.toFixed(2)),
    },
    summary: passed
      ? `Passed calibrated ${model} check (${calmnessScore}/5 calmness · 0 output tokens).`
      : `Flagged attention areas (${calmnessScore}/5): check exclusion derivatives or last-minute stove load.`,
  };
  writeCachedResponse(cacheKey, result);
  return result;
}

export async function scorePlatingPhotoWithDecisions(params: {
  imageBase64: string;
  mimeType: string;
  dishTitle: string;
  level: PlatingLevel;
  vesselLabel: string;
  exclusions: string[];
}): Promise<PhotoDecisionScoreResult> {
  const { answers, model } = await callFreeDecisionsApi(
    [
      {
        type: 'text',
        text: `Dish: ${params.dishTitle}\nTarget Effort Tier: ${params.level}\nHome Vessel Palette: ${params.vesselLabel}\nHard Exclusions: ${params.exclusions.join('; ') || 'None'}`,
      },
      {
        type: 'image',
        mime_type: params.mimeType,
        data: params.imageBase64,
      },
    ],
    {
      matches_dish_and_exclusions: {
        type: 'noul',
        instructions: `Does this photo depict "${params.dishTitle}" (or a closely matching culinary inspiration) without any excluded ingredients?`,
      },
      matches_plating_level: {
        type: 'noul',
        instructions: `Is the plating complexity plausible for "${params.level}" home execution with real gravity and non-hallucinated utensils?`,
      },
      clean_no_watermark: {
        type: 'noul',
        instructions: 'Is the image clean and free of stock-agency watermarks, text banners, or collage borders?',
      },
      matches_vessel_and_mood: {
        type: 'noul',
        instructions: `Is the vessel shape and presentation cohesive for a warm dinner table using ${params.vesselLabel}?`,
      },
      plating_candidacy: {
        type: 'score',
        instructions: `Rate overall candidacy as a plating target look for "${params.dishTitle}".`,
        criteria: [
          '1/5 — Unusable: wrong dish, exclusion violation, or watermarked.',
          '2/5 — Weak: messy rim, harsh clutter, or unclear layout.',
          '3/5 — Usable baseline: clean realistic home plating.',
          '4/5 — Strong inspiration: cohesive vessel, clear technique, appetizing contrast.',
          '5/5 — Editorial target look: crisp negative space, authentic chef geometry, home-replicable.',
        ],
      },
    },
  );

  const g1 = Number(answers.matches_dish_and_exclusions?.noul ?? 0);
  const g2 = Number(answers.matches_plating_level?.noul ?? 0);
  const g3 = Number(answers.clean_no_watermark?.noul ?? 0);
  const g4 = Number(answers.matches_vessel_and_mood?.noul ?? 0);
  const candidacyScore = Number((Number(answers.plating_candidacy?.score ?? 2.5) + 1).toFixed(2));
  const confidence = Number(answers.plating_candidacy?.confidence ?? 0.7);
  const passed = g1 >= 0.72 && g2 >= 0.65 && g3 >= 0.75 && g4 >= 0.65 && candidacyScore >= 3.6;

  return {
    model,
    passed,
    candidacyScore,
    confidence,
    gates: {
      matches_dish_and_exclusions: Number(g1.toFixed(2)),
      matches_plating_level: Number(g2.toFixed(2)),
      clean_no_watermark: Number(g3.toFixed(2)),
      matches_vessel_and_mood: Number(g4.toFixed(2)),
    },
    summary: passed
      ? `Qualified inspiration (${candidacyScore}/5 on ${model})`
      : `Below target rubric (${candidacyScore}/5) — review gates below`,
  };
}

export async function coachPostDinnerDebriefWithGemini(params: {
  dinnerTitle: string;
  dishesSummary: string;
  scratchpadNotes: string;
  photos: { mimeType: string; base64: string; label: string }[];
}): Promise<{ coaching: PostDinnerCoachingResult; modelUsed: string }> {
  const systemInstruction = [
    'You are a warm, encouraging culinary & plating coach reviewing a solo host’s dinner night.',
    'Celebrate what went right first (2 specific Wins), offer 1-2 concrete low-stress Micro-Tweaks for next time, and suggest 1 single Plating Skill to add to their Skill Bank.',
  ].join('\n');

  const contentBlocks: Record<string, unknown>[] = [];
  for (const ph of params.photos.slice(0, 3)) {
    contentBlocks.push({
      type: 'image',
      mime_type: ph.mimeType,
      data: ph.base64,
    });
  }
  contentBlocks.push({
    type: 'text',
    text: [
      `Dinner: ${params.dinnerTitle}`,
      `Menu & Target Looks: ${params.dishesSummary}`,
      `Host Debrief Notes: ${params.scratchpadNotes || '(No text notes entered — coach from plated photos & menu)'}`,
      `Attached plated photos: ${params.photos.map((p) => p.label).join(', ') || 'None'}`,
    ].join('\n'),
  });

  const schema = {
    type: 'object',
    properties: {
      headline: { type: 'string' },
      wins: { type: 'array', items: { type: 'string' } },
      microTweaks: { type: 'array', items: { type: 'string' } },
      suggestedNextSkill: { type: 'string' },
      encouragement: { type: 'string' },
    },
    required: ['headline', 'wins', 'microTweaks', 'suggestedNextSkill', 'encouragement'],
  };

  const { text, modelUsed } = await runFreeTierInteraction({
    preferredModel: 'gemini-4-hydrogen',
    systemInstruction,
    input: contentBlocks,
    jsonSchema: schema,
  });

  const parsed = JSON.parse(extractJsonText(text)) as PostDinnerCoachingResult;
  return {
    coaching: {
      headline: parsed.headline || 'Calm Hosting & Thoughtful Plates',
      wins: (parsed.wins || []).slice(0, 3),
      microTweaks: (parsed.microTweaks || []).slice(0, 2),
      suggestedNextSkill: parsed.suggestedNextSkill || '40% Calm Negative Space',
      encouragement:
        parsed.encouragement || 'Your guests felt cared for — every dinner builds effortless muscle memory.',
    },
    modelUsed,
  };
}
