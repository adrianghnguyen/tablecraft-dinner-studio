import { GoogleGenAI } from '@google/genai';
import type {
  PlatingLevel,
  RecipeSpec,
  TablescapeOption,
  VariationKey,
  VesselPaletteKey,
} from '../types/plan';
import { VESSEL_THEMES, buildDefaultDishMatrix } from '../blueprints/svgRenderer';
import { getStoredAiStudioKey, hasAiStudioKey } from './geminiFreeTier';
import {
  type VisualAsset,
  dishVisualKey,
  getVisualAsset,
  setVisualAsset,
  tablescapeVisualKey,
} from '../state/visualStore';

const IMAGE_MODELS = [
  'gemini-3.1-flash-lite-image',
  'gemini-nano-banana-2.1',
  'gemini-2.5-flash-image',
] as const;

function createImageClient(apiKeyOverride?: string): GoogleGenAI {
  const key = (apiKeyOverride || getStoredAiStudioKey()).trim();
  if (!key) {
    throw new Error('No Google AI Studio API key configured.');
  }
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: { apiVersion: 'v1beta' },
  });
}

/**
 * Slices a wide 3-panel horizontal `A | B | C` triptych image into 3 standalone
 * crisp `4:3` JPEG panels (`A`, `B`, `C`), trimming interior divider bars cleanly.
 * Falls back gracefully to the full data URI in headless jsdom/Node test runners.
 */
export async function sliceTriptychToPanels(
  base64Data: string,
  mimeType = 'image/jpeg',
): Promise<Record<VariationKey, string>> {
  const fullUri = `data:${mimeType};base64,${base64Data}`;

  if (
    typeof document === 'undefined' ||
    typeof Image === 'undefined' ||
    (typeof navigator !== 'undefined' && navigator.userAgent.includes('jsdom'))
  ) {
    return { A: fullUri, B: fullUri, C: fullUri };
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (w < 90 || h < 60) {
          resolve({ A: fullUri, B: fullUri, C: fullUri });
          return;
        }

        const third = w / 3;
        // Trim 2.2% off outer and interior panel edges so divider lines never bleed into cards
        const trimX = Math.round(third * 0.03);
        const trimY = Math.round(h * 0.025);
        const srcW = Math.max(40, Math.round(third - trimX * 2));
        const srcH = Math.max(40, Math.round(h - trimY * 2));

        const targetW = 540;
        const targetH = 380;

        const sliceOne = (panelIdx: number): string => {
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) return fullUri;

          const sx = Math.round(panelIdx * third + trimX);
          const sy = trimY;

          // Center-crop source rect into targetW x targetH aspect ratio so food never stretches
          const targetAspect = targetW / targetH;
          const srcAspect = srcW / srcH;
          let cropX = sx;
          let cropY = sy;
          let cropW = srcW;
          let cropH = srcH;
          if (srcAspect > targetAspect) {
            cropW = Math.round(srcH * targetAspect);
            cropX = sx + Math.round((srcW - cropW) / 2);
          } else {
            cropH = Math.round(srcW / targetAspect);
            // Plates sit slightly below vertical center in 45-degree dining shots (0.58 bias keeps full bottom rim)
            cropY = sy + Math.round((srcH - cropH) * 0.58);
          }

          ctx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, targetW, targetH);
          return canvas.toDataURL('image/jpeg', 0.82);
        };

        resolve({
          A: sliceOne(0),
          B: sliceOne(1),
          C: sliceOne(2),
        });
      } catch {
        resolve({ A: fullUri, B: fullUri, C: fullUri });
      }
    };
    img.onerror = () => resolve({ A: fullUri, B: fullUri, C: fullUri });
    img.src = fullUri;
  });
}

export function buildDishTriptychPrompt(
  recipe: RecipeSpec,
  level: PlatingLevel,
  vesselPalette: VesselPaletteKey,
  exclusions: string[],
  styleHint?: string,
): string {
  const matrix = recipe.matrix || buildDefaultDishMatrix(recipe, vesselPalette);
  const vars = matrix[level]?.variations || matrix.Elevated.variations;
  const vesselLabel = VESSEL_THEMES[vesselPalette]?.label || 'Warm Matte Cream Stoneware';
  const ingList = (recipe.ingredients || [])
    .map((i) => (typeof i === 'string' ? i : i.item))
    .filter(Boolean)
    .slice(0, 7)
    .join(', ');
  const isDrink =
    String(recipe.course).toLowerCase().includes('aperitif') ||
    /\b(spritz|cocktail|mocktail|fizz|tonic|paloma|wine|highball)\b/i.test(recipe.title);

  const exclGuard = exclusions.length
    ? `CRITICAL HARD EXCLUSIONS (NEVER SHOW ANY OF THESE): ${exclusions.join('; ')}.`
    : '';
  const hostSteer = styleHint?.trim()
    ? `Host presentation direction: ${styleHint.trim()}.`
    : '';

  const tierCharacter =
    level === 'Effortless'
      ? 'Effortless relaxed home-bistro plating (~30 seconds per plate): approachable, generous, natural textures, zero tweezers.'
      : level === 'Elevated'
        ? 'Elevated modern neighborhood-bistro plating (~75 seconds per plate): intentional off-center negative space, spoon-back sauce swoosh or glossy pool, crisp garnish contrast.'
        : 'Stretch chef-tasting fine-dining plating (~2.5 minutes per plate): architectural precision, ring-molded height or shingled geometry, graduated sauce droplets or tableside pour pitcher, abundant negative space.';

  return [
    `Wide 16:9 horizontal 3-panel culinary photography triptych separated into 3 equal vertical panels by thin crisp white divider lines (left panel, middle panel, right panel — NO overlaid text, NO letters, NO watermarks).`,
    `Dish: "${recipe.title}" (${recipe.course}). Key real ingredients: ${ingList}.`,
    tierCharacter,
    hostSteer,
    isDrink
      ? `Show 3 visually distinct glassware presentations on a warm candlelit bistro wood bar:`
      : `All 3 panels plated on ${vesselLabel} tableware under warm evening bistro candlelight (45-degree editorial food photography, full plate visible inside each panel):`,
    `- Left Panel (Variation A — ${vars.A.title}): ${vars.A.summary} Vessel: ${vars.A.vessel}.`,
    `- Center Panel (Variation B — ${vars.B.title}): ${vars.B.summary} Vessel: ${vars.B.vessel}. Must look unmistakably different in geometry and vessel shape from Left and Right panels.`,
    `- Right Panel (Variation C — ${vars.C.title}): ${vars.C.summary} Vessel: ${vars.C.vessel}. Must look unmistakably different in layout and garnish architecture from Left and Center panels.`,
    `Strict realism guardrails: flat gravity-grounded food resting naturally on plate/glass bottoms, upright glassware with level liquid meniscus, no crossed or floating cutlery, realistic home-cooked food textures.`,
    exclGuard,
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildTablescapeTriptychPrompt(
  options: TablescapeOption[],
  guests: number,
  vesselPalette: VesselPaletteKey,
  themeContext?: string,
): string {
  const vesselLabel = VESSEL_THEMES[vesselPalette]?.label || 'Warm Matte Cream Stoneware';
  const [optA, optB, optC] = options;
  return [
    `Wide 16:9 horizontal 3-panel interior & dining tablescape photography triptych separated into 3 equal side-by-side vertical panels by thin crisp white divider lines (NO text, NO letters, NO watermarks, NO people).`,
    themeContext?.trim() ? `Dinner theme & mood: ${themeContext.trim()}.` : '',
    `Intimate home dinner party table set for ${guests} guests featuring ${vesselLabel} plates and clear glassware:`,
    `- Left Panel (${optA?.title || 'Warm Linen & Taper Candles'}): ${optA?.summary || 'Oatmeal linen runner, brass taper candles, warm amber glow.'}`,
    `- Center Panel (${optB?.title || 'Minimalist Slate & Clipped Herbs'}): ${optB?.summary || 'Exposed wood table, dark stoneware contrast, low glass votives, clipped rosemary/olive sprigs.'}`,
    `- Right Panel (${optC?.title || 'Vibrant Bistro Citrus & Carafes'}): ${optC?.summary || 'Crisp striped bistro napkins, bowls of whole citrus, sparkling water carafes, warm bistro string/candle light.'}`,
    `Each panel must have a clearly distinct color mood, centerpiece height, and lighting character while feeling cozy and achievable in a real apartment or home dining room.`,
  ]
    .filter(Boolean)
    .join('\n');
}

async function runNanoBananaTriptych(
  prompt: string,
  apiKeyOverride?: string,
): Promise<{ panels: Record<VariationKey, string>; modelUsed: string }> {
  const ai = createImageClient(apiKeyOverride);
  let lastErr: unknown = null;

  for (const model of IMAGE_MODELS) {
    try {
      const resp = await (
        ai.interactions.create as (p: unknown) => Promise<{
          output_image?: { data?: string; mime_type?: string };
        }>
      )({
        model,
        input: prompt,
        store: false,
      });
      const b64 = resp?.output_image?.data;
      const mime = resp?.output_image?.mime_type || 'image/jpeg';
      if (b64 && b64.length > 200) {
        const panels = await sliceTriptychToPanels(b64, mime);
        return { panels, modelUsed: model };
      }
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (/API_KEY_INVALID|401/i.test(msg)) throw err;
    }
  }

  throw lastErr || new Error('Image generation models were unavailable on this key.');
}

interface CommonsImageHit {
  thumbUrl: string;
  credit: string;
  pageUrl: string;
}

type CommonsPageRecord = {
  title?: string;
  imageinfo?: {
    thumburl?: string;
    url?: string;
    width?: number;
    height?: number;
    mime?: string;
    descriptionurl?: string;
    extmetadata?: {
      Artist?: { value?: string };
      LicenseShortName?: { value?: string };
    };
  }[];
};

function canonicalImageToken(url: string, title = ''): string {
  const cleanTitle = title.replace(/^File:/i, '').trim().toLowerCase();
  if (cleanTitle) return cleanTitle;
  const tail = url.split('/').pop() || url;
  return tail.replace(/^\d+px-/, '').split('?')[0].toLowerCase();
}

function filterCommonsPages(
  pages: CommonsPageRecord[],
  usedUrls: Set<string>,
  limit: number,
): CommonsImageHit[] {
  const hits: CommonsImageHit[] = [];
  const badTitleRe =
    /\b(map|flag|logo|icon|diagram|chart|graph|menu|sign|storefront|supermarket|airline|tray|cafeteria|building|exterior|house|facade|museum|castle|palace|church|street|portrait|person|people|hand|hands|stamp|drawing|sketch|cutlery|knife|fork|spoon|18\d\d|19[0-7]\d)\b/i;

  for (const p of pages) {
    const title = p.title || '';
    if (badTitleRe.test(title)) continue;
    const info = p.imageinfo?.[0];
    if (!info) continue;
    const mime = (info.mime || '').toLowerCase();
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime)) continue;
    if ((info.width || 0) < 380 || (info.height || 0) < 260) continue;

    const imgUrl = info.thumburl || info.url || '';
    const canon = canonicalImageToken(imgUrl, title);
    if (
      !imgUrl.startsWith('https://') ||
      imgUrl.includes('fileicon-') ||
      usedUrls.has(imgUrl) ||
      usedUrls.has(canon)
    ) {
      continue;
    }

    const rawArtist = (info.extmetadata?.Artist?.value || '')
      .replace(/<[^>]+>/g, '')
      .trim()
      .slice(0, 42);
    const license = (info.extmetadata?.LicenseShortName?.value || 'CC').trim();
    usedUrls.add(imgUrl);
    usedUrls.add(canon);
    hits.push({
      thumbUrl: imgUrl,
      credit: rawArtist ? `${rawArtist} (${license} · Wikimedia)` : `Wikimedia Commons (${license})`,
      pageUrl: info.descriptionurl || 'https://commons.wikimedia.org',
    });
    if (hits.length >= limit) break;
  }
  return hits;
}

/**
 * Curated culinary dish & cocktail photography lookup via TheMealDB / TheCocktailDB
 * (100% genuine studio-lit food & drink photographs, CORS-open, zero API key required).
 */
async function fetchCuratedFoodDbPhotos(
  recipe: RecipeSpec,
  level: PlatingLevel,
  usedUrls: Set<string>,
  limit = 3,
): Promise<CommonsImageHit[]> {
  const hits: CommonsImageHit[] = [];
  const text = `${recipe.course} ${recipe.title} ${recipe.ingredients
    .map((i) => (typeof i === 'string' ? i : i.item))
    .join(' ')}`.toLowerCase();
  const isDrink =
    String(recipe.course).toLowerCase().includes('aperitif') ||
    /\b(spritz|cocktail|mocktail|fizz|tonic|highball|paloma|wine|negroni|martini)\b/.test(text);

  const levelOffset = level === 'Effortless' ? 0 : level === 'Elevated' ? 4 : 8;
  const seedHash = Array.from(recipe.id).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);

  const pushCandidate = (thumbUrl: string, label: string, site: string): void => {
    const canon = canonicalImageToken(thumbUrl);
    if (!thumbUrl.startsWith('https://') || usedUrls.has(thumbUrl) || usedUrls.has(canon)) return;
    usedUrls.add(thumbUrl);
    usedUrls.add(canon);
    hits.push({
      thumbUrl,
      credit: `${label} (${site})`,
      pageUrl: site === 'TheCocktailDB' ? 'https://www.thecocktaildb.com' : 'https://www.themealdb.com',
    });
  };

  try {
    if (isDrink) {
      const drinkKeywords = ['gin', 'lemon', 'orange', 'fizz', 'tonic'].filter((k) =>
        text.includes(k),
      );
      for (const kw of [...drinkKeywords.slice(0, 2), 'spritz']) {
        if (hits.length >= limit) break;
        const r = await fetch(
          `https://www.thecocktaildb.com/api/json/v1/1/search.php?s=${encodeURIComponent(kw)}`,
        );
        if (r.ok) {
          const j = (await r.json()) as {
            drinks?: { strDrink?: string; strDrinkThumb?: string }[] | null;
          };
          for (const d of j.drinks || []) {
            if (hits.length >= limit) break;
            if (d.strDrinkThumb) pushCandidate(d.strDrinkThumb, d.strDrink || 'Cocktail', 'TheCocktailDB');
          }
        }
      }
      if (hits.length < limit) {
        const r = await fetch(
          'https://www.thecocktaildb.com/api/json/v1/1/filter.php?c=Cocktail',
        );
        if (r.ok) {
          const j = (await r.json()) as {
            drinks?: { strDrink?: string; strDrinkThumb?: string }[] | null;
          };
          const list = j.drinks || [];
          for (let i = 0; i < list.length && hits.length < limit; i++) {
            const d = list[(seedHash + levelOffset + i * 7) % list.length];
            if (d?.strDrinkThumb) pushCandidate(d.strDrinkThumb, d.strDrink || 'Cocktail', 'TheCocktailDB');
          }
        }
      }
      return hits;
    }

    // Extract dish search terms for TheMealDB (keep dessert keywords strictly on Dessert course)
    const isDessertCourse = String(recipe.course).toLowerCase().includes('dessert');
    const candidateTerms = isDessertCourse
      ? ['cake', 'tart', 'chocolate', 'caramel', 'custard', 'mousse', 'lemon', 'apple']
      : [
          'pork',
          'salmon',
          'cod',
          'fish',
          'beef',
          'chicken',
          'duck',
          'lamb',
          'mushroom',
          'carrot',
          'salad',
          'pasta',
          'risotto',
        ];
    const keywords = candidateTerms.filter((term) =>
      new RegExp(`\\b${term}s?\\b`, 'i').test(text),
    );

    for (const kw of keywords.slice(0, 2)) {
      if (hits.length >= limit) break;
      const r = await fetch(
        `https://www.themealdb.com/api/json/v1/1/search.php?s=${encodeURIComponent(kw)}`,
      );
      if (r.ok) {
        const j = (await r.json()) as {
          meals?: { strMeal?: string; strMealThumb?: string }[] | null;
        };
        const list = j.meals || [];
        for (let i = 0; i < list.length && hits.length < limit; i++) {
          const m = list[(levelOffset + i) % list.length];
          if (m?.strMealThumb) pushCandidate(m.strMealThumb, m.strMeal || 'Plated Dish', 'TheMealDB');
        }
      }
    }

    if (hits.length < limit) {
      const mealCat = /\b(dessert|flan|panna cotta|tart|cake|mousse|chocolate|custard)\b/.test(text)
        ? 'Dessert'
        : /\b(cod|fish|salmon|halibut|branzino|trout|tuna|seafood|scallop|shrimp)\b/.test(text)
          ? 'Seafood'
          : /\b(pork|belly|ribs)\b/.test(text)
            ? 'Pork'
            : /\b(beef|steak|short rib|brisket)\b/.test(text)
              ? 'Beef'
              : /\b(chicken|duck|poultry)\b/.test(text)
                ? 'Chicken'
                : /\b(pasta|gnocchi|noodle)\b/.test(text)
                  ? 'Pasta'
                  : String(recipe.course).toLowerCase().includes('snack')
                    ? 'Starter'
                    : String(recipe.course).toLowerCase().includes('counterpoint')
                      ? 'Side'
                      : 'Vegetarian';

      const r = await fetch(
        `https://www.themealdb.com/api/json/v1/1/filter.php?c=${encodeURIComponent(mealCat)}`,
      );
      if (r.ok) {
        const j = (await r.json()) as {
          meals?: { strMeal?: string; strMealThumb?: string }[] | null;
        };
        const list = j.meals || [];
        for (let i = 0; i < list.length && hits.length < limit; i++) {
          const m = list[(seedHash + levelOffset + i * 5) % list.length];
          if (m?.strMealThumb) pushCandidate(m.strMealThumb, m.strMeal || mealCat, 'TheMealDB');
        }
      }
    }
  } catch {
    // Ignore network errors and allow Wikimedia fallback
  }

  return hits;
}

async function searchWikimediaCommonsPhotos(
  query: string,
  usedUrls: Set<string>,
  limit = 3,
): Promise<CommonsImageHit[]> {
  try {
    const endpoint = new URL('https://commons.wikimedia.org/w/api.php');
    endpoint.searchParams.set('origin', '*');
    endpoint.searchParams.set('action', 'query');
    endpoint.searchParams.set('generator', 'search');
    endpoint.searchParams.set('gsrnamespace', '6');
    endpoint.searchParams.set('gsrsearch', query);
    endpoint.searchParams.set('gsrlimit', '18');
    endpoint.searchParams.set('prop', 'imageinfo');
    endpoint.searchParams.set('iiprop', 'url|dimensions|mime|extmetadata');
    endpoint.searchParams.set('iiurlwidth', '640');
    endpoint.searchParams.set('format', 'json');

    const res = await fetch(endpoint.toString());
    if (!res.ok) return [];
    const data = (await res.json()) as {
      query?: { pages?: Record<string, CommonsPageRecord> };
    };
    return filterCommonsPages(Object.values(data.query?.pages || {}), usedUrls, limit);
  } catch {
    return [];
  }
}

async function fetchWikimediaCategoryPhotos(
  category: string,
  usedUrls: Set<string>,
  limit = 3,
): Promise<CommonsImageHit[]> {
  try {
    const endpoint = new URL('https://commons.wikimedia.org/w/api.php');
    endpoint.searchParams.set('origin', '*');
    endpoint.searchParams.set('action', 'query');
    endpoint.searchParams.set('generator', 'categorymembers');
    endpoint.searchParams.set('gcmtitle', category);
    endpoint.searchParams.set('gcmtype', 'file');
    endpoint.searchParams.set('gcmlimit', '40');
    endpoint.searchParams.set('prop', 'imageinfo');
    endpoint.searchParams.set('iiprop', 'url|dimensions|mime|extmetadata');
    endpoint.searchParams.set('iiurlwidth', '640');
    endpoint.searchParams.set('format', 'json');

    const res = await fetch(endpoint.toString());
    if (!res.ok) return [];
    const data = (await res.json()) as {
      query?: { pages?: Record<string, CommonsPageRecord> };
    };
    return filterCommonsPages(Object.values(data.query?.pages || {}), usedUrls, limit);
  } catch {
    return [];
  }
}

function inferCulinaryCategories(recipe: RecipeSpec): string[] {
  const text = `${recipe.course} ${recipe.title} ${recipe.ingredients
    .map((i) => (typeof i === 'string' ? i : i.item))
    .join(' ')}`.toLowerCase();

  if (/\b(aperitif|spritz|cocktail|mocktail|fizz|tonic|highball|paloma|wine)\b/.test(text)) {
    return ['Category:Cocktails', 'Category:Mixed_drinks'];
  }
  if (/\b(dessert|flan|panna cotta|tart|cake|mousse|chocolate|custard|ice cream)\b/.test(text)) {
    return ['Category:Desserts', 'Category:Pastries'];
  }
  if (/\b(cod|fish|salmon|halibut|trout|tuna|seafood|scallop)\b/.test(text)) {
    return ['Category:Fish_dishes', 'Category:Seafood_dishes'];
  }
  if (/\b(pork|belly|bacon|ham|ribs)\b/.test(text)) {
    return ['Category:Pork_dishes', 'Category:Food_presentation'];
  }
  if (/\b(salad|slaw|cucumber|greens|carrot|shishito|edamame|counterpoint|vegetable)\b/.test(text)) {
    return ['Category:Salads', 'Category:Vegetable_dishes'];
  }
  return ['Category:Food_presentation', 'Category:Main_courses'];
}

export async function populateDishTierVisuals(params: {
  projectId: string;
  recipe: RecipeSpec;
  level: PlatingLevel;
  vesselPalette: VesselPaletteKey;
  exclusions: string[];
  styleHint?: string;
  usedUrls?: Set<string>;
  preferWebPhotosOnly?: boolean;
  apiKeyOverride?: string;
}): Promise<{ sourceKind: 'generated' | 'web_photo'; modelUsed?: string; count: number }> {
  const used = params.usedUrls || new Set<string>();
  const canTryAi = !params.preferWebPhotosOnly && (Boolean(params.apiKeyOverride) || hasAiStudioKey());

  // 1. Try Nano Banana 16:9 3-panel triptych generation + client-side panel auto-slicing first!
  if (canTryAi) {
    try {
      const prompt = buildDishTriptychPrompt(
        params.recipe,
        params.level,
        params.vesselPalette,
        params.exclusions,
        params.styleHint,
      );
      const { panels, modelUsed } = await runNanoBananaTriptych(prompt, params.apiKeyOverride);
      for (const vKey of ['A', 'B', 'C'] as const) {
        const key = dishVisualKey(params.projectId, params.recipe.id, params.level, vKey);
        setVisualAsset(key, {
          imageUrl: panels[vKey],
          sourceKind: 'generated',
          credit: `AI Studio (${modelUsed})`,
          modelUsed,
          updatedAt: Date.now(),
        });
      }
      return { sourceKind: 'generated', modelUsed, count: 3 };
    } catch {
      // Automatically degrade to $0 curated culinary photography if image quota is unavailable!
    }
  }

  // 2. Zero-cost curated culinary photography (TheMealDB / TheCocktailDB -> Wikimedia Commons)
  const collected: CommonsImageHit[] = await fetchCuratedFoodDbPhotos(
    params.recipe,
    params.level,
    used,
    3,
  );
  if (collected.length < 3) {
    for (const cat of inferCulinaryCategories(params.recipe)) {
      if (collected.length >= 3) break;
      const catHits = await fetchWikimediaCategoryPhotos(cat, used, 3 - collected.length);
      collected.push(...catHits);
    }
  }

  const variants: VariationKey[] = ['A', 'B', 'C'];
  let savedCount = 0;
  variants.forEach((vKey, idx) => {
    const hit = collected[idx];
    if (!hit) return;
    const key = dishVisualKey(params.projectId, params.recipe.id, params.level, vKey);
    setVisualAsset(key, {
      imageUrl: hit.thumbUrl,
      sourceKind: 'web_photo',
      credit: hit.credit,
      sourcePageUrl: hit.pageUrl,
      updatedAt: Date.now(),
    });
    savedCount++;
  });

  return { sourceKind: 'web_photo', count: savedCount };
}

export async function populateTablescapeVisuals(params: {
  projectId: string;
  options: TablescapeOption[];
  guests: number;
  vesselPalette: VesselPaletteKey;
  themeContext?: string;
  usedUrls?: Set<string>;
  preferWebPhotosOnly?: boolean;
  apiKeyOverride?: string;
}): Promise<{ sourceKind: 'generated' | 'web_photo'; modelUsed?: string; count: number }> {
  const used = params.usedUrls || new Set<string>();
  const canTryAi = !params.preferWebPhotosOnly && (Boolean(params.apiKeyOverride) || hasAiStudioKey());

  if (canTryAi) {
    try {
      const prompt = buildTablescapeTriptychPrompt(
        params.options,
        params.guests,
        params.vesselPalette,
        params.themeContext,
      );
      const { panels, modelUsed } = await runNanoBananaTriptych(prompt, params.apiKeyOverride);
      for (const vKey of ['A', 'B', 'C'] as const) {
        setVisualAsset(tablescapeVisualKey(params.projectId, vKey), {
          imageUrl: panels[vKey],
          sourceKind: 'generated',
          credit: `AI Studio (${modelUsed})`,
          modelUsed,
          updatedAt: Date.now(),
        });
      }
      return { sourceKind: 'generated', modelUsed, count: 3 };
    } catch {
      // Fall through to real tablescape photography
    }
  }

  const tableQueries = [
    'dinner table candles wine glasses',
    'table setting plates napkins',
    'restaurant dining table candles',
  ];
  const collected: CommonsImageHit[] = [];
  for (const tq of tableQueries) {
    if (collected.length >= 3) break;
    const hits = await searchWikimediaCommonsPhotos(tq, used, 1);
    collected.push(...hits);
  }
  if (collected.length < 3) {
    for (const cat of ['Category:Table_settings', 'Category:Restaurant_tables']) {
      if (collected.length >= 3) break;
      const catHits = await fetchWikimediaCategoryPhotos(cat, used, 3 - collected.length);
      collected.push(...catHits);
    }
  }

  const variants: VariationKey[] = ['A', 'B', 'C'];
  let count = 0;
  for (let i = 0; i < variants.length; i++) {
    if (collected[i]) {
      setVisualAsset(tablescapeVisualKey(params.projectId, variants[i]), {
        imageUrl: collected[i].thumbUrl,
        sourceKind: 'web_photo',
        credit: collected[i].credit,
        sourcePageUrl: collected[i].pageUrl,
        updatedAt: Date.now(),
      });
      count++;
    }
  }
  return { sourceKind: 'web_photo', count };
}

/**
 * Generates/fetches visually distinct images across the entire active Stage 2 studio
 * (3 Tablescape options + each course's currently active effort tier) with `<= 2`
 * concurrent calls so Free-Tier rate limits stay happy.
 */
export async function populateAllStage2Visuals(params: {
  projectId: string;
  recipes: RecipeSpec[];
  activeLevels: Record<string, PlatingLevel>;
  tablescapeOptions: TablescapeOption[];
  guests: number;
  vesselPalette: VesselPaletteKey;
  exclusions: string[];
  styleHints?: Record<string, string>;
  themeContext?: string;
  preferWebPhotosOnly?: boolean;
  forceRefresh?: boolean;
  apiKeyOverride?: string;
  onProgress?: (status: string) => void;
}): Promise<{ generatedCount: number; webPhotoCount: number }> {
  const usedUrls = new Set<string>();
  let generatedCount = 0;
  let webPhotoCount = 0;

  // 1. Tablescape A | B | C
  const hasTables =
    !params.forceRefresh &&
    (['A', 'B', 'C'] as const).every((v) =>
      Boolean(getVisualAsset(tablescapeVisualKey(params.projectId, v))),
    );
  if (!hasTables) {
    params.onProgress?.('Creating distinct A / B / C tablescape visuals...');
    const tRes = await populateTablescapeVisuals({
      projectId: params.projectId,
      options: params.tablescapeOptions,
      guests: params.guests,
      vesselPalette: params.vesselPalette,
      themeContext: params.themeContext,
      usedUrls,
      preferWebPhotosOnly: params.preferWebPhotosOnly,
      apiKeyOverride: params.apiKeyOverride,
    });
    if (tRes.sourceKind === 'generated') generatedCount += tRes.count;
    else webPhotoCount += tRes.count;
  }

  // 2. Courses (process up to 2 courses concurrently for responsive UX without 429 bursts)
  const queue = params.recipes.filter((rec) => {
    if (params.forceRefresh) return true;
    const lvl = params.activeLevels[rec.id] || rec.plating_level || 'Elevated';
    return !(['A', 'B', 'C'] as const).every((v) =>
      Boolean(getVisualAsset(dishVisualKey(params.projectId, rec.id, lvl, v))),
    );
  });

  for (let i = 0; i < queue.length; i += 2) {
    const batch = queue.slice(i, i + 2);
    params.onProgress?.(
      `Creating distinct A / B / C plating visuals (${Math.min(i + batch.length, queue.length)}/${queue.length}): ${batch.map((b) => b.short_title || b.title).join(' & ')}...`,
    );
    const results = await Promise.all(
      batch.map((rec) => {
        const lvl = params.activeLevels[rec.id] || rec.plating_level || 'Elevated';
        return populateDishTierVisuals({
          projectId: params.projectId,
          recipe: rec,
          level: lvl,
          vesselPalette: params.vesselPalette,
          exclusions: params.exclusions,
          styleHint: params.styleHints?.[rec.id],
          usedUrls,
          preferWebPhotosOnly: params.preferWebPhotosOnly,
          apiKeyOverride: params.apiKeyOverride,
        });
      }),
    );
    for (const r of results) {
      if (r.sourceKind === 'generated') generatedCount += r.count;
      else webPhotoCount += r.count;
    }
  }

  return { generatedCount, webPhotoCount };
}

export function resolveLockedDishVisual(
  projectId: string,
  dishId: string,
  level: PlatingLevel,
  variant: VariationKey,
  customUpload?: string,
): VisualAsset | undefined {
  if (customUpload) {
    return {
      imageUrl: customUpload,
      sourceKind: 'user_upload',
      credit: 'Your Reference Photo',
      updatedAt: 0,
    };
  }
  return getVisualAsset(dishVisualKey(projectId, dishId, level, variant));
}
