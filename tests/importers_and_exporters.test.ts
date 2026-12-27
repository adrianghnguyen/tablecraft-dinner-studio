import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  convertImportedToRecipeSpec,
  extractHtmlFilesFromZip,
  parseCopyMeThatHtml,
  parsePastedRecipeText,
} from '../src/importers/recipeImporters';
import {
  VESSEL_THEMES,
  buildDefaultDishMatrix,
  renderChefSketchSvg,
  renderTablescapeSvg,
} from '../src/blueprints/svgRenderer';
import {
  buildObsidianNoteMarkdown,
  buildStandaloneKitchenHtml,
  formatShoppingListClipboard,
} from '../src/exporters/exportBundles';
import {
  CURATED_MENU_PRESETS,
  DEFAULT_TABLESCAPE_OPTIONS,
} from '../src/catalog/curatedMenus';
import {
  buildDinnerSpecFromProject,
  createProjectFromPreset,
} from '../src/state/store';
import { compileDinnerPlan } from '../src/compiler/compileDinnerPlan';
import type { RecipeIngredient, VesselPaletteKey } from '../src/types/plan';

function buildSyntheticZipBuffer(filename: string, htmlContent: string): ArrayBuffer {
  const nameBytes = Buffer.from(filename, 'utf8');
  const rawBytes = Buffer.from(htmlContent, 'utf8');
  const compressed = deflateRawSync(rawBytes);

  const localHeader = Buffer.alloc(30 + nameBytes.length);
  localHeader.writeUInt32LE(0x04034b50, 0);
  localHeader.writeUInt16LE(20, 4);
  localHeader.writeUInt16LE(8, 8); // deflate
  localHeader.writeUInt32LE(compressed.length, 18);
  localHeader.writeUInt32LE(rawBytes.length, 22);
  localHeader.writeUInt16LE(nameBytes.length, 26);
  nameBytes.copy(localHeader, 30);

  const cdOffset = localHeader.length + compressed.length;
  const cdHeader = Buffer.alloc(46 + nameBytes.length);
  cdHeader.writeUInt32LE(0x02014b50, 0);
  cdHeader.writeUInt16LE(20, 4);
  cdHeader.writeUInt16LE(20, 6);
  cdHeader.writeUInt16LE(8, 10); // deflate
  cdHeader.writeUInt32LE(compressed.length, 20);
  cdHeader.writeUInt32LE(rawBytes.length, 24);
  cdHeader.writeUInt16LE(nameBytes.length, 28);
  cdHeader.writeUInt32LE(0, 42);
  nameBytes.copy(cdHeader, 46);

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(cdHeader.length, 12);
  eocd.writeUInt32LE(cdOffset, 16);

  const full = Buffer.concat([localHeader, compressed, cdHeader, eocd]);
  return full.buffer.slice(full.byteOffset, full.byteOffset + full.byteLength);
}

describe('CopyMeThat & Offline Recipe Importers', () => {
  it('extracts and parses CopyMeThat export .zip archives in-browser using DecompressionStream', async () => {
    const syntheticHtml = `<!DOCTYPE html><html><body>
      <div class="recipe">
        <div id="name">Crispy Duck Fat Potatoes</div>
        <a id="original_link" href="https://example.com/potatoes">Source</a>
        <div id="servings">Serves 6</div>
        <ul id="recipeIngredients">
          <li class="recipeIngredient">3 lbs Yukon Gold potatoes</li>
          <li class="recipeIngredient">4 tbsp duck fat</li>
          <li class="recipeIngredient">1 tsp flaky sea salt</li>
        </ul>
        <ol id="recipeInstructions">
          <li class="recipeInstruction">Parboil quartered potatoes until edges turn chalky.</li>
          <li class="recipeInstruction">Roast in hot duck fat at 450F until shattering crisp.</li>
        </ol>
      </div>
    </body></html>`;

    const synthEntries = await extractHtmlFilesFromZip(
      buildSyntheticZipBuffer('recipes.html', syntheticHtml),
    );
    expect(synthEntries).toHaveLength(1);
    const synthParsed = parseCopyMeThatHtml(synthEntries[0].content, synthEntries[0].filename);
    expect(synthParsed).toHaveLength(1);
    expect(synthParsed[0].title).toBe('Crispy Duck Fat Potatoes');
    expect(synthParsed[0].ingredients.length).toBe(3);

    const convertedSynth = convertImportedToRecipeSpec(synthParsed[0], 'Counterpoint');
    expect(convertedSynth.course).toBe('Counterpoint');
    expect(convertedSynth.origin_badge).toBe('CopyMeThat');

    // Also verify against monorepo golden fixture when running inside copymethat-mcp
    const zipPath = resolve(__dirname, '../../tests/fixtures/export_cmt_real_format.zip');
    if (existsSync(zipPath)) {
      const rawBuf = readFileSync(zipPath);
      const arrayBuffer = rawBuf.buffer.slice(
        rawBuf.byteOffset,
        rawBuf.byteOffset + rawBuf.byteLength,
      );
      const htmlEntries = await extractHtmlFilesFromZip(arrayBuffer);
      expect(htmlEntries.length).toBeGreaterThan(0);
      const parsedRecipes = htmlEntries.flatMap((entry) =>
        parseCopyMeThatHtml(entry.content, entry.filename),
      );
      expect(parsedRecipes.length).toBeGreaterThan(0);
    }
  });

  it('parses offline pasted recipe text into structured ingredients and steps with zero API keys', () => {
    const raw = `
      Charred Meyer Lemon & Burrata Salad
      Serves: 6

      Ingredients:
      - 2 balls fresh burrata
      - 3 tbsp extra-virgin olive oil
      - 1/2 tsp flaky sea salt
      - 4 cups wild arugula

      Instructions:
      1. Halve Meyer lemons and sear cut-side down until caramelized.
      2. Arrange arugula on chilled platter and tear burrata over top.
      3. Drizzle with olive oil and finish with flaky salt.
    `;

    const spec = parsePastedRecipeText(raw, 'Counterpoint');
    expect(spec.title).toBe('Charred Meyer Lemon & Burrata Salad');
    expect(spec.course).toBe('Counterpoint');
    expect(spec.base_guests).toBe(6);
    expect(spec.ingredients).toHaveLength(4);
    const firstIng = spec.ingredients[0] as RecipeIngredient;
    expect(firstIng.qty).toBe(2);
    expect(spec.steps).toHaveLength(3);
  });
});

describe('Parametric Chef SVG Blueprints & Portable Exporters', () => {
  it('renders 3x3 dish matrices across all 6 home vessel palettes and dynamic tablescape SVGs', () => {
    const project = createProjectFromPreset(CURATED_MENU_PRESETS[0].id);
    const sampleDish = project.recipes[2]; // Star Main
    const palettes = Object.keys(VESSEL_THEMES) as VesselPaletteKey[];
    expect(palettes).toHaveLength(6);

    for (const palette of palettes) {
      const matrix = buildDefaultDishMatrix(sampleDish, palette);
      for (const level of ['Effortless', 'Elevated', 'Stretch'] as const) {
        for (const variant of ['A', 'B', 'C'] as const) {
          const cell = matrix[level].variations[variant];
          expect(cell.title.length).toBeGreaterThan(3);
          const svg = renderChefSketchSvg(
            cell.sketch_diagram,
            cell.title,
            null,
            sampleDish.id,
            palette,
          );
          expect(svg).toContain('<svg');
          expect(svg).toContain('viewBox="0 0 320 220"');
        }
      }
    }

    const bp = DEFAULT_TABLESCAPE_OPTIONS[0].blueprint;
    const table4 = renderTablescapeSvg(bp, 4, 'warm_cream');
    const table8 = renderTablescapeSvg(bp, 8, 'charcoal_slate');
    expect(table4).toContain('<svg');
    expect(table8.length).toBeGreaterThan(table4.length);
  });

  it('exports valid standalone offline Kitchen HTML, Obsidian Markdown, and clipboard shopping list', () => {
    const project = createProjectFromPreset(CURATED_MENU_PRESETS[0].id);
    project.guests = 6;
    project.exclusions = ['no shellfish'];
    project.runtime.debriefNotes = 'Braised short ribs held beautifully for 20 extra minutes.';

    const spec = buildDinnerSpecFromProject(project);
    const { plan, report } = compileDinnerPlan(spec);

    const html = buildStandaloneKitchenHtml(plan, report, project);
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain(plan.title);
    expect(html).toContain('<svg');
    expect(html).toContain('Offline Kitchen Mission Center');
    expect(html).toContain('Timeline &amp; Service');
    expect(html.split('<script').length).toBe(2);

    const md = buildObsidianNoteMarkdown(plan, report, project);
    expect(md).toContain('---');
    expect(md).toContain('# Dinner -');
    expect(md).toContain('## Locked Target Looks & Tablescape');
    expect(md).toContain('no shellfish');
    expect(md).toContain('Braised short ribs held beautifully');

    const clip = formatShoppingListClipboard(plan, project);
    expect(clip).toContain('Shopping List (6 guests)');
    expect(clip).toContain('- [ ]');
  });
});
