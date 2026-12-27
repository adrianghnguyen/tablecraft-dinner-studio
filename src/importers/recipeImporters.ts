import type {
  CourseSlot,
  ImportedLibraryRecipe,
  RecipeIngredient,
  RecipeSpec,
  RecipeStep,
} from '../types/plan';
import { parseStringIngredient, slugDash } from '../compiler/compileDinnerPlan';

/**
 * Pure Web-Platform ZIP archive reader supporting Stored (method 0) and Deflate (method 8)
 * entries via standard `DecompressionStream('deflate-raw')` — zero external dependencies!
 */
export async function extractHtmlFilesFromZip(
  buffer: ArrayBuffer,
): Promise<{ filename: string; content: string }[]> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);

  // Locate End of Central Directory (EOCD) signature 0x06054b50 scanning backward
  let eocdOffset = -1;
  const minPos = Math.max(0, bytes.length - 65558);
  for (let i = bytes.length - 22; i >= minPos; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('File is not a valid .zip archive.');
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  const decoder = new TextDecoder('utf-8');
  const results: { filename: string; content: string }[] = [];

  let ptr = cdOffset;
  for (let idx = 0; idx < totalEntries && ptr + 46 <= bytes.length; idx++) {
    if (view.getUint32(ptr, true) !== 0x02014b50) break;
    const compressionMethod = view.getUint16(ptr + 10, true);
    const compressedSize = view.getUint32(ptr + 20, true);
    const uncompressedSize = view.getUint32(ptr + 24, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localHeaderOffset = view.getUint32(ptr + 42, true);

    const filename = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
    ptr += 46 + nameLen + extraLen + commentLen;

    if (
      filename.endsWith('/') ||
      filename.includes('__MACOSX') ||
      !/\.html?$/i.test(filename) ||
      uncompressedSize > 15 * 1024 * 1024
    ) {
      continue;
    }

    if (localHeaderOffset + 30 > bytes.length) continue;
    if (view.getUint32(localHeaderOffset, true) !== 0x04034b50) continue;
    const localNameLen = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const rawSlice = bytes.subarray(dataStart, dataStart + compressedSize);

    let uncompressedBytes: Uint8Array;
    if (compressionMethod === 0) {
      uncompressedBytes = rawSlice;
    } else if (compressionMethod === 8) {
      uncompressedBytes = await inflateRaw(rawSlice);
    } else {
      continue;
    }

    results.push({
      filename,
      content: decoder.decode(uncompressedBytes),
    });
  }

  return results;
}

async function inflateRaw(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Browser does not support DecompressionStream; upload the extracted recipes.html file instead.');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  const safeChunk = new Uint8Array(compressed.byteLength);
  safeChunk.set(compressed);
  void writer.write(safeChunk);
  void writer.close();

  const reader = ds.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      total += value.byteLength;
    }
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const ch of chunks) {
    merged.set(ch, offset);
    offset += ch.byteLength;
  }
  return merged;
}

function cleanNodeText(el: Element | null): string {
  if (!el) return '';
  const clone = el.cloneNode(true) as Element;
  clone.querySelectorAll('.sr-only, script, style').forEach((n) => n.remove());
  return (clone.textContent || '').replace(/\s+/g, ' ').trim();
}

function extractDomainLabel(url: string): string {
  if (!url) return 'CopyMeThat Library';
  try {
    const host = new URL(url).hostname.replace(/^www\./i, '');
    return host || 'CopyMeThat Library';
  } catch {
    return 'CopyMeThat Library';
  }
}

/**
 * Parses CopyMeThat HTML export documents (`recipes.html` or per-recipe HTML files),
 * mirroring `copymethat_mcp/cache.py::_parse_export_recipe_node` including sub-recipe groups.
 */
export function parseCopyMeThatHtml(
  html: string,
  fallbackStem = 'recipe',
): ImportedLibraryRecipe[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const recipeBlocks = Array.from(doc.querySelectorAll('div.recipe'));
  const targets: Element[] = recipeBlocks.length > 0 ? recipeBlocks : doc.body ? [doc.body] : [];

  const recipes: ImportedLibraryRecipe[] = [];
  const usedIds = new Set<string>();

  targets.forEach((node, idx) => {
    const titleEl = node.querySelector('.recipe_title, #name, h1, h2');
    const title = cleanNodeText(titleEl);
    if (!title) return;

    const sourceEl = node.querySelector('a.orig_recipe_link[href], a#original_link[href]');
    const rawHref = (sourceEl?.getAttribute('href') || '').trim();
    const sourceUrl = /^https?:\/\//i.test(rawHref) ? rawHref : '';

    const servings = cleanNodeText(node.querySelector('.servings, #recipeYield'));
    const description = cleanNodeText(node.querySelector('.recipe_description, #description'));
    const isStarred = Boolean(node.querySelector('#starred'));
    const madeThis = Boolean(node.querySelector('#made_this'));

    let rating = 0;
    const ratingText = cleanNodeText(node.querySelector('.rating, #ratingValue'));
    const rMatch = /[0-5]/.exec(ratingText);
    if (rMatch) rating = Number(rMatch[0]);

    const tags: string[] = [];
    const tagsEl = node.querySelector('.tags');
    if (tagsEl) {
      cleanNodeText(tagsEl)
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .forEach((t) => tags.push(t));
    } else {
      node.querySelectorAll('.recipeCategory').forEach((cat) => {
        cleanNodeText(cat)
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
          .forEach((t) => tags.push(t));
      });
    }

    // Parse ingredients + subheaders
    const ingredients: RecipeIngredient[] = [];
    const ingContainer = node.querySelector('#recipeIngredients');
    if (ingContainer) {
      let currentGroup = '';
      Array.from(ingContainer.children).forEach((ch) => {
        if (ch.classList.contains('recipeIngredient_spacer')) return;
        const txt = cleanNodeText(ch);
        if (!txt) return;
        if (ch.classList.contains('recipeIngredient_subheader') || /^for the\b|:$/i.test(txt)) {
          currentGroup = txt.replace(/:$/, '').trim();
          return;
        }
        const parsed = parseStringIngredient(txt);
        if (parsed.item) {
          if (currentGroup) parsed.group = currentGroup;
          ingredients.push(parsed);
        }
      });
    } else {
      node
        .querySelectorAll(
          'ul.ingreds li.ingred_line, .ingreds li.ingred_line, ul.ingreds li, .recipeIngredients .recipeIngredient, ul.recipeIngredients li',
        )
        .forEach((li) => {
          if (li.querySelector('li')) return;
          const txt = cleanNodeText(li);
          if (!txt) return;
          const parsed = parseStringIngredient(txt);
          if (parsed.item) ingredients.push(parsed);
        });
    }

    // Parse steps
    const steps: RecipeStep[] = [];
    const stepContainer = node.querySelector('#recipeInstructions');
    if (stepContainer) {
      Array.from(stepContainer.children).forEach((ch) => {
        if (ch.classList.contains('instruction') || ch.tagName.toLowerCase() === 'li') {
          const txt = cleanNodeText(ch);
          if (txt) steps.push(txt);
        }
      });
    } else {
      node
        .querySelectorAll(
          'ol#steps_pretty li.step_line, ol.steps li.step_line, ol.steps li, .recipeInstructions .recipeStep, ol.recipeInstructions li',
        )
        .forEach((li) => {
          if (li.querySelector('li')) return;
          const txt = cleanNodeText(li);
          if (txt) steps.push(txt);
        });
    }

    const noteLines: string[] = [];
    node
      .querySelectorAll(
        'ul.notes li.note_line, .notes li.note_line, ul.notes li, #recipeNotes .recipeNote, .recipeNotes .recipeNote, ul#recipeNotes li',
      )
      .forEach((li) => {
        if (li.querySelector('li')) return;
        const txt = cleanNodeText(li);
        if (txt && !txt.startsWith('--- cmt-meta ---')) noteLines.push(txt);
      });

    if (ingredients.length === 0 && steps.length === 0) return;

    let id = slugDash(title, `${fallbackStem}-${idx + 1}`);
    let n = 2;
    while (usedIds.has(id)) id = `${slugDash(title)}-${n++}`;
    usedIds.add(id);

    recipes.push({
      id,
      title,
      description,
      servings,
      source_url: sourceUrl,
      source_label: sourceUrl ? extractDomainLabel(sourceUrl) : 'CopyMeThat Library',
      tags,
      rating,
      is_starred: isStarred,
      made_this: madeThis,
      ingredients,
      steps,
      notes: noteLines.join(' '),
    });
  });

  return recipes;
}

export async function importCopyMeThatFile(file: File): Promise<ImportedLibraryRecipe[]> {
  if (/\.zip$/i.test(file.name)) {
    const buf = await file.arrayBuffer();
    const htmlEntries = await extractHtmlFilesFromZip(buf);
    const all: ImportedLibraryRecipe[] = [];
    for (const entry of htmlEntries) {
      const stem = entry.filename.replace(/\.[^.]+$/, '');
      all.push(...parseCopyMeThatHtml(entry.content, stem));
    }
    return all;
  }
  const text = await file.text();
  return parseCopyMeThatHtml(text, file.name.replace(/\.[^.]+$/, ''));
}

export function convertImportedToRecipeSpec(
  imported: ImportedLibraryRecipe,
  course: CourseSlot,
): RecipeSpec {
  const servMatch = /(\d+)/.exec(imported.servings || '');
  const baseGuests = servMatch ? Math.max(1, Math.min(20, Number(servMatch[1]))) : 4;
  return {
    id: `${imported.id}-${course.toLowerCase().replace(/\s+/g, '-')}`,
    course,
    short_title: imported.title.length > 34 ? imported.title.slice(0, 34).trim() : imported.title,
    title: imported.title,
    base_guests: baseGuests,
    make_ahead: 'Day-Of prep & finish',
    time_label: '30m',
    plating_level: 'Elevated',
    source_url: imported.source_url || undefined,
    source_label: imported.source_label || 'CopyMeThat Library',
    origin_badge: 'CopyMeThat',
    host_note: imported.notes || imported.description || undefined,
    ingredients: imported.ingredients.length
      ? imported.ingredients
      : [{ item: 'Seasoning & pantry staples', buy_timing: 'pantry_check', in_pantry_default: true }],
    steps: imported.steps.length ? imported.steps : ['Prepare and season to taste.'],
  };
}

/**
 * Deterministic offline parser turning raw pasted recipe text (from any website,
 * notes app, or chat message) into a structured `RecipeSpec` with zero API keys!
 */
export function parsePastedRecipeText(
  rawText: string,
  course: CourseSlot,
  overrideTitle?: string,
  sourceUrl?: string,
): RecipeSpec {
  const lines = (rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    throw new Error('Paste at least a dish title and a few ingredients or steps.');
  }

  let title = (overrideTitle || '').trim();
  let cursor = 0;
  if (!title) {
    title = lines[0].replace(/^#+\s*/, '').trim();
    cursor = 1;
  }

  let baseGuests = 4;
  const ingredients: RecipeIngredient[] = [];
  const steps: RecipeStep[] = [];
  let section: 'auto' | 'ingredients' | 'steps' = 'auto';
  let currentGroup = '';

  for (let i = cursor; i < lines.length; i++) {
    const line = lines[i];
    const servMatch = /^(?:servings?|yield|serves|makes)\s*[:\-]?\s*(\d+)/i.exec(line);
    if (servMatch) {
      baseGuests = Math.max(1, Math.min(24, Number(servMatch[1])));
      continue;
    }
    if (/^(?:#+\s*)?(?:ingredients?|what you(?:'ll)? need)\s*:?$/i.test(line)) {
      section = 'ingredients';
      continue;
    }
    if (/^(?:#+\s*)?(?:instructions?|directions?|method|steps?|preparation)\s*:?$/i.test(line)) {
      section = 'steps';
      continue;
    }

    if (section === 'ingredients') {
      if (/^for the\b|:$/i.test(line) && line.length < 48) {
        currentGroup = line.replace(/:$/, '').trim();
        continue;
      }
      const parsed = parseStringIngredient(line);
      if (parsed.item) {
        if (currentGroup) parsed.group = currentGroup;
        ingredients.push(parsed);
      }
      continue;
    }

    if (section === 'steps') {
      steps.push(line.replace(/^(?:step\s*)?\d+[.)\-:]\s*/i, '').replace(/^[-•*]\s*/, ''));
      continue;
    }

    // Auto-classify line: short lines starting with numbers/fractions/bullets look like ingredients
    const looksLikeNumberedStep = /^(?:step\s*\d+|\d+[.)])\s+[A-Z]/i.test(line) && line.length > 45;
    const looksLikeIng =
      !looksLikeNumberedStep &&
      (line.length < 68 &&
        (/^(\d|[¼½¾⅓⅔⅛]|[-•*]\s*\d)/.test(line) || /^[-•*]\s+/.test(line)));

    if (looksLikeIng && steps.length === 0) {
      const parsed = parseStringIngredient(line);
      if (parsed.item) ingredients.push(parsed);
    } else {
      steps.push(line.replace(/^(?:step\s*)?\d+[.)\-:]\s*/i, '').replace(/^[-•*]\s*/, ''));
    }
  }

  if (ingredients.length === 0 && steps.length > 0) {
    ingredients.push({
      item: `${title} main ingredients`,
      buy_timing: 'day_before',
      est_cost: 10,
    });
  }
  if (steps.length === 0) {
    steps.push(`Prepare and plate ${title} right before serving.`);
  }

  const cleanUrl = sourceUrl && /^https?:\/\//i.test(sourceUrl.trim()) ? sourceUrl.trim() : undefined;
  return {
    id: `${slugDash(title, 'custom-dish')}-${Date.now().toString(36).slice(-4)}`,
    course,
    short_title: title.length > 34 ? title.slice(0, 34).trim() : title,
    title,
    base_guests: baseGuests,
    make_ahead: 'Day-Of prep & finish',
    time_label: '30m',
    plating_level: 'Elevated',
    source_url: cleanUrl,
    source_label: cleanUrl ? extractDomainLabel(cleanUrl) : 'Custom Recipe',
    origin_badge: cleanUrl ? 'Web URL' : 'Custom',
    ingredients,
    steps,
  };
}
