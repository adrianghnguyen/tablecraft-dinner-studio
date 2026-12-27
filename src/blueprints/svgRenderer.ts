import type {
  DishMatrix,
  PlatingLevel,
  PlatingVariation,
  RecipeSpec,
  SketchDiagram,
  TablescapeBlueprint,
  VariationKey,
  VesselPaletteKey,
  VesselShape,
} from '../types/plan';
import { foldText } from '../compiler/compileDinnerPlan';

export interface VesselVisualTheme {
  key: VesselPaletteKey;
  label: string;
  shortLabel: string;
  rimFill: string;
  wellFill: string;
  stroke: string;
  wellStroke: string;
  swatch: string;
}

export const VESSEL_THEMES: Record<VesselPaletteKey, VesselVisualTheme> = {
  warm_cream: {
    key: 'warm_cream',
    label: 'Warm Matte Cream Stoneware',
    shortLabel: 'Warm Cream',
    rimFill: '#F4EDE0',
    wellFill: '#FFFDF8',
    stroke: '#2A221C',
    wellStroke: '#B6A590',
    swatch: '#EFE6D5',
  },
  white_porcelain: {
    key: 'white_porcelain',
    label: 'White Bistro Porcelain',
    shortLabel: 'White Porcelain',
    rimFill: '#F7F8FA',
    wellFill: '#FFFFFF',
    stroke: '#2A2522',
    wellStroke: '#C5C8CE',
    swatch: '#FFFFFF',
  },
  charcoal_slate: {
    key: 'charcoal_slate',
    label: 'Charcoal Matte Slate',
    shortLabel: 'Charcoal Slate',
    rimFill: '#33302E',
    wellFill: '#413D3A',
    stroke: '#1C1917',
    wellStroke: '#6D655F',
    swatch: '#363230',
  },
  celadon_sage: {
    key: 'celadon_sage',
    label: 'Celadon / Sage Stoneware',
    shortLabel: 'Celadon Sage',
    rimFill: '#DCE6DC',
    wellFill: '#EDF3EC',
    stroke: '#243028',
    wellStroke: '#96AB98',
    swatch: '#D7E3D7',
  },
  terracotta_clay: {
    key: 'terracotta_clay',
    label: 'Unglazed Terracotta & Clay',
    shortLabel: 'Terracotta',
    rimFill: '#DFB69B',
    wellFill: '#F0D5C2',
    stroke: '#3A2319',
    wellStroke: '#B27C5E',
    swatch: '#D69F7E',
  },
  clear_glass: {
    key: 'clear_glass',
    label: 'Clear Bistro Glassware',
    shortLabel: 'Clear Glass',
    rimFill: '#EEF4F7',
    wellFill: '#FFFFFF',
    stroke: '#2A3338',
    wellStroke: '#9FB1BC',
    swatch: '#E5EFF5',
  },
};

function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderChefSketchSvg(
  diagram: SketchDiagram | undefined,
  dishTitle: string,
  activePin: number | null = null,
  recipeId = '',
  overridePalette?: VesselPaletteKey,
): string {
  const d: SketchDiagram = diagram || {
    vessel_shape: 'round',
    view: 'overhead',
    elements: [
      {
        pin: 1,
        label: dishTitle,
        clock: 'Center',
        kind: 'hero',
        x: 160,
        y: 110,
        rx: 42,
        ry: 28,
        color: '#C97A4B',
        note: 'Center neatly with clean rim margin.',
      },
    ],
  };

  const view = d.view === 'side' ? 'side' : 'overhead';
  const vessel = (d.vessel_shape || (view === 'side' ? 'glass' : 'round')).toLowerCase() as VesselShape;
  const paletteKey: VesselPaletteKey =
    vessel === 'glass'
      ? 'clear_glass'
      : overridePalette && overridePalette !== 'clear_glass'
        ? overridePalette
        : d.vessel_color || 'warm_cream';
  const theme = VESSEL_THEMES[paletteKey] || VESSEL_THEMES.warm_cream;
  const isDarkPlate = paletteKey === 'charcoal_slate';

  const ink = isDarkPlate ? '#F5EFE6' : '#2A221C';
  const plateStroke = theme.stroke;
  const grid = '#E6DAC7';
  const accent = '#A44528';

  const gridLines: string[] = [];
  for (let gx = 20; gx < 320; gx += 20) {
    gridLines.push(
      `<line x1="${gx}" y1="0" x2="${gx}" y2="220" stroke="${grid}" stroke-width="${gx % 60 === 0 ? 0.7 : 0.35}" />`,
    );
  }
  for (let gy = 20; gy < 220; gy += 20) {
    gridLines.push(
      `<line x1="0" y1="${gy}" x2="320" y2="${gy}" stroke="${grid}" stroke-width="${gy % 60 === 0 ? 0.7 : 0.35}" />`,
    );
  }

  let vesselSvg = '';
  const glassStyle = d.glass_style || 'highball';
  if (vessel === 'glass' || view === 'side') {
    if (glassStyle === 'coupe') {
      vesselSvg = `
        <line x1="28" y1="194" x2="292" y2="194" stroke="#8C7B6B" stroke-width="1" stroke-dasharray="4 3" />
        <path d="M98 58 Q104 118 160 120 Q216 118 222 58 Z" fill="${theme.wellFill}" fill-opacity="0.74" stroke="#2A221C" stroke-width="1.8" stroke-linejoin="round" />
        <ellipse cx="160" cy="58" rx="62" ry="8" fill="#FAF6F0" fill-opacity="0.88" stroke="#2A221C" stroke-width="1.4" />
        <line x1="160" y1="120" x2="160" y2="188" stroke="#2A221C" stroke-width="2.4" />
        <ellipse cx="160" cy="191" rx="36" ry="5.5" fill="#F3ECE1" stroke="#2A221C" stroke-width="1.5" />
      `;
    } else if (glassStyle === 'rocks') {
      vesselSvg = `
        <line x1="28" y1="192" x2="292" y2="192" stroke="#8C7B6B" stroke-width="1" stroke-dasharray="4 3" />
        <path d="M108 74 L116 176 Q118 184 160 184 Q202 184 204 176 L212 74 Z" fill="${theme.wellFill}" fill-opacity="0.74" stroke="#2A221C" stroke-width="1.9" />
        <rect x="115" y="168" width="90" height="14" rx="4" fill="#E3EDF2" fill-opacity="0.75" stroke="#2A221C" stroke-width="1.1" />
        <ellipse cx="160" cy="74" rx="52" ry="7" fill="#FAF6F0" fill-opacity="0.86" stroke="#2A221C" stroke-width="1.4" />
      `;
    } else if (glassStyle === 'carafe') {
      vesselSvg = `
        <line x1="28" y1="192" x2="292" y2="192" stroke="#8C7B6B" stroke-width="1" stroke-dasharray="4 3" />
        <path d="M104 42 L114 82 Q92 126 102 178 Q106 186 134 186 Q162 186 166 178 Q176 126 154 82 L164 42 Z" fill="${theme.wellFill}" fill-opacity="0.72" stroke="#2A221C" stroke-width="1.8" />
        <path d="M196 106 L202 178 Q204 185 224 185 Q244 185 246 178 L252 106 Z" fill="${theme.wellFill}" fill-opacity="0.74" stroke="#2A221C" stroke-width="1.6" />
      `;
    } else {
      vesselSvg = `
        <line x1="28" y1="192" x2="292" y2="192" stroke="#8C7B6B" stroke-width="1" stroke-dasharray="4 3" />
        <path d="M122 40 L132 152 Q135 165 160 165 Q185 165 188 152 L198 40 Z" fill="${theme.wellFill}" fill-opacity="0.72" stroke="#2A221C" stroke-width="1.8" stroke-linejoin="round" />
        <ellipse cx="160" cy="40" rx="38" ry="7" fill="#FAF6F0" fill-opacity="0.86" stroke="#2A221C" stroke-width="1.4" />
        <line x1="160" y1="165" x2="160" y2="188" stroke="#2A221C" stroke-width="2.2" />
        <ellipse cx="160" cy="190" rx="30" ry="5" fill="#F3ECE1" stroke="#2A221C" stroke-width="1.5" />
      `;
    }
  } else if (vessel === 'bowl') {
    vesselSvg = `
      <circle cx="162" cy="113" r="90" fill="rgba(42,34,28,0.08)" />
      <circle cx="160" cy="110" r="90" fill="${theme.rimFill}" stroke="${plateStroke}" stroke-width="2" />
      <circle cx="160" cy="110" r="81" fill="none" stroke="${theme.wellStroke}" stroke-width="0.9" stroke-dasharray="3 3" />
      <circle cx="160" cy="110" r="65" fill="${theme.wellFill}" stroke="${theme.wellStroke}" stroke-width="1.1" />
    `;
  } else if (vessel === 'platter' || vessel === 'oval') {
    vesselSvg = `
      <ellipse cx="162" cy="113" rx="126" ry="82" fill="rgba(42,34,28,0.08)" />
      <ellipse cx="160" cy="110" rx="126" ry="82" fill="${theme.rimFill}" stroke="${plateStroke}" stroke-width="2" />
      <ellipse cx="160" cy="110" rx="106" ry="65" fill="${theme.wellFill}" stroke="${theme.wellStroke}" stroke-width="1" stroke-dasharray="4 3" />
    `;
  } else {
    vesselSvg = `
      <circle cx="162" cy="113" r="94" fill="rgba(42,34,28,0.08)" />
      <circle cx="160" cy="110" r="94" fill="${theme.rimFill}" stroke="${plateStroke}" stroke-width="2" />
      <circle cx="160" cy="110" r="74" fill="${theme.wellFill}" stroke="${theme.wellStroke}" stroke-width="1" stroke-dasharray="4 3" />
    `;
  }

  const clockGuides =
    view === 'overhead'
      ? `
      <line x1="160" y1="12" x2="160" y2="208" stroke="${isDarkPlate ? 'rgba(255,255,255,0.18)' : '#C5B5A0'}" stroke-width="0.7" stroke-dasharray="3 4" />
      <line x1="56" y1="110" x2="264" y2="110" stroke="${isDarkPlate ? 'rgba(255,255,255,0.18)' : '#C5B5A0'}" stroke-width="0.7" stroke-dasharray="3 4" />
      <text x="160" y="12" text-anchor="middle" font-size="9" font-family="ui-monospace, monospace" fill="#7D6C5C">12</text>
      <text x="273" y="113" text-anchor="start" font-size="9" font-family="ui-monospace, monospace" fill="#7D6C5C">3</text>
      <text x="160" y="217" text-anchor="middle" font-size="9" font-family="ui-monospace, monospace" fill="#7D6C5C">6</text>
      <text x="47" y="113" text-anchor="end" font-size="9" font-family="ui-monospace, monospace" fill="#7D6C5C">9</text>
    `
      : '';

  const shapeParts: string[] = [];
  const pinParts: string[] = [];

  (d.elements || []).forEach((el, idx) => {
    const pin = el.pin ?? idx + 1;
    const x = Number.isFinite(el.x) ? el.x : 160;
    const y = Number.isFinite(el.y) ? el.y : 110;
    const rx = Number.isFinite(el.rx) ? Number(el.rx) : 24;
    const ry = Number.isFinite(el.ry) ? Number(el.ry) : 16;
    const rot = Number.isFinite(el.rotate) ? Number(el.rotate) : 0;
    const fill = el.color || '#D9A773';
    const kind = (el.kind || 'hero').toLowerCase();
    const isHot = activePin !== null && Number(activePin) === Number(pin);
    const strokeCol = isHot ? accent : ink;
    const sw = isHot ? 2.4 : 1.35;
    const tf = rot ? ` transform="rotate(${rot} ${x} ${y})"` : '';

    if (kind === 'dots') {
      shapeParts.push(`
        <g${tf}>
          <circle cx="${x - 16}" cy="${y - 16}" r="7.5" fill="${fill}" fill-opacity="0.92" stroke="${strokeCol}" stroke-width="${sw}" />
          <circle cx="${x - 1}" cy="${y - 2}" r="5.5" fill="${fill}" fill-opacity="0.92" stroke="${strokeCol}" stroke-width="${sw}" />
          <circle cx="${x + 11}" cy="${y + 11}" r="3.8" fill="${fill}" fill-opacity="0.92" stroke="${strokeCol}" stroke-width="${sw}" />
          <circle cx="${x + 20}" cy="${y + 21}" r="2.4" fill="${fill}" fill-opacity="0.92" stroke="${strokeCol}" stroke-width="1" />
        </g>
      `);
    } else if (kind === 'shingle') {
      shapeParts.push(`
        <g${tf}>
          ${[-1.2, -0.4, 0.4, 1.2]
            .map(
              (step, sIdx) => `
            <rect x="${x + step * (rx * 0.42) - rx * 0.45}" y="${y - step * (ry * 0.22) - ry * 0.45}" width="${rx * 0.92}" height="${ry * 0.88}" rx="8" fill="${fill}" fill-opacity="${0.76 + sIdx * 0.06}" stroke="${strokeCol}" stroke-width="${sw}" transform="rotate(-18 ${x + step * (rx * 0.42)} ${y - step * (ry * 0.22)})" />
          `,
            )
            .join('')}
        </g>
      `);
    } else if (kind === 'swoosh' || kind === 'crescent') {
      shapeParts.push(`
        <path d="M${x - rx} ${y + ry * 0.5} C${x - rx * 0.85} ${y - ry * 1.1}, ${x + rx * 0.35} ${y - ry * 1.05}, ${x + rx * 1.05} ${y - ry * 0.25} C${x + rx * 0.35} ${y - ry * 0.45}, ${x - rx * 0.3} ${y - ry * 0.1}, ${x - rx * 0.55} ${y + ry * 0.78} Q${x - rx * 0.88} ${y + ry * 0.82} ${x - rx} ${y + ry * 0.5} Z" fill="${fill}" fill-opacity="0.86" stroke="${strokeCol}" stroke-width="${sw}" stroke-linejoin="round"${tf} />
      `);
    } else if (kind === 'ring_stack') {
      shapeParts.push(`
        <g${tf}>
          <ellipse cx="${x}" cy="${y + 12}" rx="${rx * 0.82}" ry="${ry * 0.52}" fill="${fill}" fill-opacity="0.72" stroke="${strokeCol}" stroke-width="${sw}" />
          <rect x="${x - rx * 0.82}" y="${y - 10}" width="${rx * 1.64}" height="22" rx="5" fill="${fill}" fill-opacity="0.88" stroke="${strokeCol}" stroke-width="${sw}" />
          <ellipse cx="${x}" cy="${y - 10}" rx="${rx * 0.82}" ry="${ry * 0.52}" fill="${fill}" fill-opacity="0.98" stroke="${strokeCol}" stroke-width="${sw}" />
        </g>
      `);
    } else if (kind === 'mirror_pool') {
      shapeParts.push(`
        <g${tf}>
          <ellipse cx="${x}" cy="${y}" rx="${rx * 1.18}" ry="${ry * 1.18}" fill="${fill}" fill-opacity="0.58" stroke="${strokeCol}" stroke-width="${sw}" />
          <circle cx="${x - rx * 0.5}" cy="${y - ry * 0.3}" r="3.2" fill="#5A8F49" fill-opacity="0.88" />
          <circle cx="${x + rx * 0.48}" cy="${y + ry * 0.35}" r="2.6" fill="#5A8F49" fill-opacity="0.88" />
          <circle cx="${x + rx * 0.32}" cy="${y - ry * 0.44}" r="2.1" fill="#5A8F49" fill-opacity="0.88" />
        </g>
      `);
    } else if (kind === 'rosette') {
      shapeParts.push(`
        <g${tf}>
          ${[0, 60, 120, 180, 240, 300]
            .map(
              (deg) =>
                `<ellipse cx="${x}" cy="${y - ry * 0.45}" rx="${rx * 0.38}" ry="${ry * 0.62}" fill="${fill}" fill-opacity="0.84" stroke="${strokeCol}" stroke-width="1.1" transform="rotate(${deg} ${x} ${y})" />`,
            )
            .join('')}
          <circle cx="${x}" cy="${y}" r="${Math.min(rx, ry) * 0.32}" fill="${fill}" stroke="${strokeCol}" stroke-width="${sw}" />
        </g>
      `);
    } else if (kind === 'trio') {
      shapeParts.push(`
        <g${tf}>
          <ellipse cx="${x - rx * 0.95}" cy="${y}" rx="${rx * 0.38}" ry="${ry * 0.58}" fill="${fill}" fill-opacity="0.9" stroke="${strokeCol}" stroke-width="${sw}" />
          <ellipse cx="${x}" cy="${y}" rx="${rx * 0.38}" ry="${ry * 0.58}" fill="${fill}" fill-opacity="0.9" stroke="${strokeCol}" stroke-width="${sw}" />
          <ellipse cx="${x + rx * 0.95}" cy="${y}" rx="${rx * 0.38}" ry="${ry * 0.58}" fill="${fill}" fill-opacity="0.9" stroke="${strokeCol}" stroke-width="${sw}" />
        </g>
      `);
    } else if (kind === 'lean') {
      shapeParts.push(`
        <g${tf}>
          <rect x="${x - rx}" y="${y - ry * 0.45}" width="${rx * 1.4}" height="${ry * 1.05}" rx="10" fill="${fill}" fill-opacity="0.78" stroke="${strokeCol}" stroke-width="${sw}" />
          <rect x="${x - rx * 0.3}" y="${y - ry * 1.05}" width="${rx * 1.4}" height="${ry * 1.05}" rx="10" fill="${fill}" fill-opacity="0.94" stroke="${strokeCol}" stroke-width="${sw}" transform="rotate(-24 ${x} ${y - ry * 0.3})" />
        </g>
      `);
    } else if (kind === 'mound') {
      shapeParts.push(`
        <g${tf}>
          <ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" fill-opacity="0.76" stroke="${strokeCol}" stroke-width="${sw}" />
          <ellipse cx="${x - rx * 0.12}" cy="${y - ry * 0.14}" rx="${rx * 0.66}" ry="${ry * 0.62}" fill="${fill}" fill-opacity="0.94" stroke="${strokeCol}" stroke-width="0.9" stroke-dasharray="3 2" />
        </g>
      `);
    } else if (kind === 'sauce') {
      shapeParts.push(`
        <ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" fill-opacity="0.54" stroke="${strokeCol}" stroke-width="${sw}" stroke-dasharray="5 3"${tf} />
      `);
    } else if (kind === 'scatter') {
      shapeParts.push(`
        <g${tf} fill="${fill}" stroke="${strokeCol}" stroke-width="0.9">
          <circle cx="${x - 12}" cy="${y - 6}" r="3.6" />
          <circle cx="${x + 5}" cy="${y - 10}" r="2.9" />
          <circle cx="${x + 14}" cy="${y + 4}" r="3.3" />
          <circle cx="${x - 5}" cy="${y + 9}" r="2.8" />
          <circle cx="${x + 1}" cy="${y - 1}" r="2.4" />
        </g>
      `);
    } else if (kind === 'garnish') {
      shapeParts.push(`
        <g${tf}>
          <path d="M${x - rx} ${y + ry * 0.4} Q${x} ${y - ry * 1.15} ${x + rx} ${y - ry * 0.25} Q${x + rx * 0.1} ${y + ry * 0.65} ${x - rx} ${y + ry * 0.4} Z" fill="${fill}" fill-opacity="0.9" stroke="${strokeCol}" stroke-width="${sw}" />
          <path d="M${x - rx * 0.65} ${y + ry * 0.2} L${x + rx * 0.65} ${y - ry * 0.18}" fill="none" stroke="${strokeCol}" stroke-width="0.8" />
        </g>
      `);
    } else if (kind === 'side') {
      shapeParts.push(`
        <polygon points="${x - rx},${y + ry} ${x},${y - ry} ${x + rx},${y + ry * 0.72}" fill="${fill}" fill-opacity="0.86" stroke="${strokeCol}" stroke-width="${sw}" stroke-linejoin="round"${tf} />
      `);
    } else if (kind === 'arc') {
      shapeParts.push(`
        <path d="M${x - rx} ${y} Q${x} ${y - ry} ${x + rx} ${y}" fill="none" stroke="${fill}" stroke-width="6" stroke-linecap="round" opacity="0.82"${tf} />
      `);
    } else if (kind === 'glass_fill') {
      if (glassStyle === 'coupe') {
        shapeParts.push(`
          <path d="M106 72 Q112 114 160 116 Q208 114 214 72 Z" fill="${fill}" fill-opacity="0.68" stroke="#2A221C" stroke-width="1.2" />
          <ellipse cx="160" cy="72" rx="53" ry="5" fill="#FFF8EE" fill-opacity="0.65" />
        `);
      } else if (glassStyle === 'rocks') {
        shapeParts.push(`
          <path d="M113 102 L117 166 L203 166 L207 102 Z" fill="${fill}" fill-opacity="0.66" stroke="#2A221C" stroke-width="1.2" />
          <circle cx="160" cy="132" r="24" fill="#FFFFFF" fill-opacity="0.62" stroke="#2A221C" stroke-width="1" />
        `);
      } else if (glassStyle === 'carafe') {
        shapeParts.push(`
          <path d="M105 98 Q95 134 103 176 Q108 183 134 183 Q160 183 165 176 Q173 134 163 98 Z" fill="${fill}" fill-opacity="0.66" stroke="#2A221C" stroke-width="1.1" />
          <path d="M199 128 L203 176 Q205 182 224 182 Q243 182 245 176 L249 128 Z" fill="${fill}" fill-opacity="0.62" stroke="#2A221C" stroke-width="1.1" />
        `);
      } else {
        shapeParts.push(`
          <path d="M126 66 L133 151 Q136 162 160 162 Q184 162 187 151 L194 66 Z" fill="${fill}" fill-opacity="0.64" stroke="#2A221C" stroke-width="1.2" />
          <rect x="141" y="88" width="16" height="16" rx="3" fill="#FFFFFF" fill-opacity="0.68" stroke="#2A221C" stroke-width="0.85" transform="rotate(-12 149 96)" />
          <rect x="160" y="114" width="16" height="16" rx="3" fill="#FFFFFF" fill-opacity="0.68" stroke="#2A221C" stroke-width="0.85" transform="rotate(14 168 122)" />
        `);
      }
    } else {
      shapeParts.push(`
        <ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" fill-opacity="0.86" stroke="${strokeCol}" stroke-width="${sw}"${tf} />
      `);
    }

    const pinX = Number.isFinite(el.pin_x) ? Number(el.pin_x) : x;
    const pinY = Number.isFinite(el.pin_y) ? Number(el.pin_y) : y;
    const pr = isHot ? 11.5 : 9.5;
    pinParts.push(`
      <g class="sketch-pin-group" data-sketch-pin="${escapeHtml(pin)}" data-sketch-recipe="${escapeHtml(recipeId)}">
        ${isHot ? `<circle cx="${pinX}" cy="${pinY}" r="15" fill="${accent}" fill-opacity="0.22" stroke="${accent}" stroke-width="1.1" />` : ''}
        <circle cx="${pinX}" cy="${pinY}" r="${pr}" fill="${isHot ? accent : '#2A221C'}" stroke="#FAF6F0" stroke-width="1.6" />
        <text x="${pinX}" y="${pinY + 3.5}" text-anchor="middle" font-size="10" font-weight="700" font-family="-apple-system,Segoe UI,sans-serif" fill="#FFFFFF">${escapeHtml(pin)}</text>
      </g>
    `);
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 220" class="sketch-svg" role="img" aria-label="${escapeHtml(dishTitle)} plating blueprint">
    <rect x="0" y="0" width="320" height="220" rx="10" fill="#FBF6EC" />
    ${gridLines.join('')}
    ${vesselSvg}
    ${clockGuides}
    ${shapeParts.join('')}
    ${pinParts.join('')}
  </svg>`;
}

export function renderTablescapeSvg(
  blueprint: TablescapeBlueprint | undefined,
  guests = 4,
  overridePalette?: VesselPaletteKey,
): string {
  const bp: TablescapeBlueprint = blueprint || {
    runner_color: '#E6D8C5',
    linen_tone: '#F7F1E6',
    vessel_palette: 'warm_cream',
    candle_style: 'taper',
    greenery_note: 'Low herbs & citrus bowls',
    accent_color: '#A44528',
  };
  const palette = VESSEL_THEMES[overridePalette || bp.vessel_palette] || VESSEL_THEMES.warm_cream;
  const count = Math.max(2, Math.min(10, Math.round(guests)));
  const topCount = Math.ceil(count / 2);
  const botCount = count - topCount;

  const settings: string[] = [];
  const drawPlace = (cx: number, cy: number, topRow: boolean): void => {
    const glassOffsetX = topRow ? -16 : 16;
    const glassOffsetY = topRow ? 18 : -18;
    settings.push(`
      <g>
        <circle cx="${cx}" cy="${cy}" r="16" fill="${palette.rimFill}" stroke="${palette.stroke}" stroke-width="1.3" />
        <circle cx="${cx}" cy="${cy}" r="11" fill="${palette.wellFill}" stroke="${palette.wellStroke}" stroke-width="0.8" />
        <rect x="${cx - 21}" y="${cy - 8}" width="2.2" height="16" rx="1" fill="#8C7B6B" />
        <rect x="${cx + 19}" y="${cy - 8}" width="2.2" height="16" rx="1" fill="#8C7B6B" />
        <circle cx="${cx + glassOffsetX}" cy="${cy + glassOffsetY}" r="5" fill="#EEF5F8" fill-opacity="0.85" stroke="#5E6B73" stroke-width="1" />
      </g>
    `);
  };

  for (let i = 0; i < topCount; i++) {
    const cx = 76 + ((240 - 76) * (i + 0.5)) / topCount + (topCount === 1 ? 40 : 0);
    const spanStart = 68;
    const spanWidth = 264;
    const x = spanStart + (spanWidth * (i + 0.5)) / topCount;
    void cx;
    drawPlace(x, 44, true);
  }
  for (let i = 0; i < botCount; i++) {
    const spanStart = 68;
    const spanWidth = 264;
    const x = spanStart + (spanWidth * (i + 0.5)) / Math.max(1, botCount);
    drawPlace(x, 156, false);
  }

  const candlePositions = [115, 200, 285];
  const candles = candlePositions
    .map((cx, i) => {
      const cy = i % 2 === 0 ? 96 : 104;
      const radius = bp.candle_style === 'lantern' ? 9 : 6.5;
      return `
        <g>
          <circle cx="${cx}" cy="${cy}" r="18" fill="#F5B963" fill-opacity="0.22" />
          <circle cx="${cx}" cy="${cy}" r="${radius}" fill="#FFF5DF" stroke="${bp.accent_color}" stroke-width="1.3" />
          <circle cx="${cx}" cy="${cy}" r="2.3" fill="#E67E22" />
        </g>
      `;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200" class="tablescape-svg" role="img" aria-label="Overhead tablescape blueprint for ${count} guests">
    <rect x="0" y="0" width="400" height="200" rx="12" fill="#F6EFE3" />
    <rect x="34" y="18" width="332" height="164" rx="22" fill="${bp.linen_tone}" stroke="#CBBBA4" stroke-width="1.8" />
    <rect x="50" y="80" width="300" height="40" rx="8" fill="${bp.runner_color}" stroke="#C2B097" stroke-width="1" stroke-dasharray="4 3" />
    <circle cx="156" cy="100" r="13" fill="#DCE8D6" stroke="#536B4E" stroke-width="1.1" />
    <circle cx="244" cy="100" r="12" fill="#E5EFF5" stroke="#546E7A" stroke-width="1.1" />
    ${candles}
    ${settings.join('')}
  </svg>`;
}

/**
 * Deterministically builds a complete, culinarily grounded 3x3 Plating Matrix
 * (`Effortless | Elevated | Stretch` x `A | B | C`) for ANY recipe without requiring paid image generation.
 */
export function buildDefaultDishMatrix(
  recipe: Pick<RecipeSpec, 'id' | 'title' | 'short_title' | 'course' | 'ingredients'>,
  preferredPalette: VesselPaletteKey = 'warm_cream',
): DishMatrix {
  const short = recipe.short_title || recipe.title;
  const courseLow = foldText(recipe.course || '');
  const titleLow = foldText(recipe.title || '');
  const isDrink =
    courseLow.includes('aperitif') ||
    courseLow.includes('drink') ||
    /\b(spritz|fizz|paloma|tonic|cocktail|mocktail|wine|tea)\b/.test(titleLow);
  const isBowl =
    /\b(bowl|broth|soup|ramen|stew|braise|coq au vin|polenta|mousse|pot de creme|flan|caramel)\b/.test(
      titleLow,
    );
  const isDessert = courseLow.includes('dessert');

  const ingNames = (recipe.ingredients || [])
    .map((ing) => (typeof ing === 'string' ? ing : ing.item))
    .filter(Boolean);
  const trimDishPhrase = (phrase: string, maxChars = 28): string => {
    const cleaned = phrase.trim();
    if (cleaned.length <= maxChars) return cleaned;
    const cut = cleaned.slice(0, maxChars);
    const wordSafe = /\s/.test(cut) ? cut.replace(/\s+\S*$/, '') : cut;
    return wordSafe.replace(/\s+\b(?:with|and|&|in|on|of|for|over|a|an|the)$/i, '').trim() || cut.trim();
  };
  const heroLabel = trimDishPhrase(short, 28);
  const nonStructuralIngs = ingNames.filter(
    (n) => !/\b(?:egg|eggs|egg\s+yolks?|flour|cornstarch|baking\s+powder|baking\s+soda|gelatin|yeast|water)\b/i.test(n),
  );
  const secLabel =
    nonStructuralIngs.find((n) =>
      /\b(?:sauce|jus|glaze|syrup|caramel|tahini|vinaigrette|dressing|creme|cream|condensed\s+milk|yogurt|broth|oil|butter|reduction|puree|honey|espresso)\b/i.test(
        n,
      ),
    ) ||
    nonStructuralIngs[1] ||
    (isDrink ? 'Ice & Bubbles' : isDessert ? 'Caramel / Creme' : 'Aromatic Base');
  const garnishLabel =
    nonStructuralIngs.find((n) =>
      /\b(herb|cilantro|mint|basil|thyme|rosemary|pistachio|walnut|hazelnut|sesame|lime|lemon|orange|shallot|olive|radish|salt|espresso)\b/i.test(
        n,
      ),
    ) ||
    nonStructuralIngs[nonStructuralIngs.length - 1] ||
    'Fresh Finish';

  const combinedText = `${titleLow} ${ingNames.join(' ').toLowerCase()}`;
  const heroColor = isDrink
    ? /\b(hibiscus|campari|aperol|berry|pomegranate|rose|negroni)\b/.test(combinedText)
      ? '#C84B42'
      : /\b(matcha|herb|cucumber|lime|mint|basil)\b/.test(combinedText)
        ? '#5F9E5A'
        : '#E69A4C'
    : /\b(carrot|squash|sweet potato|mango|orange|saffron|apricot|peach)\b/.test(combinedText)
      ? '#D97236'
      : /\b(shishito|arugula|edamame|broccolini|asparagus|matcha|cucumber|kale|green|herb)\b/.test(combinedText)
        ? '#558B4E'
        : /\b(cod|halibut|scallop|burrata|ricotta|flan|panna cotta|polenta|cauliflower|tofu)\b/.test(combinedText)
          ? '#E6CFA8'
          : /\b(beet|tomato|radicchio|tuna|berry|cherry)\b/.test(combinedText)
            ? '#B54442'
            : isDessert
              ? '#6E412B'
              : '#A85532';
  const sauceColor = /\b(tahini|yogurt|creme|cream|ricotta|coconut|condensed milk)\b/.test(combinedText)
    ? '#EFE3CC'
    : /\b(pesto|chimichurri|herb oil|salsa verde|matcha)\b/.test(combinedText)
      ? '#6B9E5B'
      : isDessert
        ? '#C8843E'
        : '#D49B58';
  const garnishColor = /\b(sesame|black sesame|espresso|nori|truffle)\b/.test(combinedText)
    ? '#3B322C'
    : isDessert
      ? '#C85A48'
      : '#467B4B';
  const vesselLabel = VESSEL_THEMES[preferredPalette]?.label || 'Warm Matte Cream Stoneware';

  if (isDrink) {
    const mkGlass = (
      glassStyle: NonNullable<SketchDiagram['glass_style']>,
      title: string,
      summary: string,
      rimCue: string,
      garnishX: number,
      garnishY: number,
      tools: string,
      steps: string[],
      tip?: string,
    ): PlatingVariation => ({
      title,
      summary,
      vessel:
        glassStyle === 'coupe'
          ? 'Chilled stemmed coupe glass (frosted 15m in freezer)'
          : glassStyle === 'rocks'
            ? 'Heavy-base rocks tumbler over large clear cube'
            : glassStyle === 'carafe'
              ? 'Chilled glass carafe with low bistro tumblers'
              : 'Chilled highball or stemmed spritz glass',
      tools,
      steps,
      tip_title: tip ? 'Bar Pass Cue' : undefined,
      tip,
      source_kind: 'blueprint',
      sketch_diagram: {
        vessel_shape: 'glass',
        view: 'side',
        glass_style: glassStyle,
        vessel_color: 'clear_glass',
        rim_note: rimCue,
        elements: [
          {
            pin: 1,
            label: heroLabel,
            clock: 'Base pour',
            kind: 'glass_fill',
            x: glassStyle === 'carafe' ? 134 : 160,
            y: glassStyle === 'coupe' ? 92 : 126,
            color: heroColor,
            pin_x: glassStyle === 'carafe' ? 134 : 158,
            pin_y: glassStyle === 'coupe' ? 94 : 132,
            note: 'Pour chilled over clear ice so dilution stays slow.',
          },
          {
            pin: 2,
            label: garnishLabel,
            clock: 'Rim / Top',
            kind: 'garnish',
            x: garnishX,
            y: garnishY,
            rx: 18,
            ry: 9,
            color: garnishColor,
            pin_x: garnishX,
            pin_y: garnishY,
            note: 'Express citrus oils across glass rim before resting garnish.',
          },
        ],
      },
    });

    return {
      Effortless: {
        time_per_plate: '~25s / glass',
        variations: {
          A: mkGlass(
            'highball',
            'Chilled Highball & Expressed Peel',
            'Crisp, unhurried bistro pour over clear ice with expressed citrus peel on the rim.',
            'Side elevation · Chilled highball with expressed peel',
            192,
            42,
            'Jigger, bar spoon, vegetable peeler',
            [
              'Fill chilled highball glasses with fresh ice cubes.',
              'Pour base and top gently with sparkling mixer.',
              'Express citrus peel over top and rest on rim.',
            ],
          ),
          B: mkGlass(
            'carafe',
            'Pitcher Carafe & Table Pour',
            'Pre-batched chilled carafe set on a linen coaster so guests top their own glasses.',
            'Side elevation · Self-serve chilled carafe + tumbler',
            238,
            106,
            'Glass carafe, ice bucket, tongs',
            [
              'Batch base in glass carafe 30 minutes ahead.',
              'Stage tumblers with herb sprig already tucked in.',
              'Top with bubbles tableside as guests arrive.',
            ],
          ),
          C: mkGlass(
            'rocks',
            'Low Tumbler & Citrus Wheel Float',
            'Relaxed rocks glass over ice with a thin citrus wheel floating cleanly on top.',
            'Side elevation · Low bistro rocks glass with citrus wheel',
            160,
            82,
            'Sharp paring knife, bar spoon',
            [
              'Slice thin, even 3mm citrus wheels ahead.',
              'Pour chilled drink over ice in heavy-bottomed tumblers.',
              'Float citrus wheel flat on top.',
            ],
          ),
        },
      },
      Elevated: {
        time_per_plate: '~45s / glass',
        variations: {
          A: mkGlass(
            'highball',
            'Two-Tone Layered Strata & Herb Plume',
            'Distinct botanical base layer topped gently over a spoon back for a sunset gradient.',
            'Side elevation · Layered horizontal gradient pour',
            184,
            38,
            'Bar spoon, citrus zester',
            [
              'Pour dense base syrup or botanical over ice first.',
              'Float sparkling top slowly down the back of a spoon.',
              'Clap fresh herb sprig once and tuck upright beside ice.',
            ],
            'Clapping herbs gently between palms releases volatile aromatics without bruising.',
          ),
          B: mkGlass(
            'coupe',
            'Stemmed Coupe & Half-Seasoned Rim',
            'Delicate half-rimmed coupe leaving guests a choice of salted or clean sips.',
            'Side elevation · Frosted coupe with asymmetric rim',
            108,
            56,
            'Small saucer, citrus wedge',
            [
              'Swipe only the outer half of each coupe rim with citrus.',
              'Dip lightly in flaky salt or aromatic sugar.',
              'Strain chilled drink cleanly into center.',
            ],
          ),
          C: mkGlass(
            'rocks',
            'Crystal Sphere & Long Ribbon Twist',
            'Channel-knife citrus ribbon draped around a single oversized cube in a rocks glass.',
            'Side elevation · Rocks tumbler with interior citrus spiral',
            196,
            78,
            'Channel knife or Y-peeler',
            [
              'Curl citrus strip around a bar spoon handle ahead.',
              'Set single large cube into rocks glass and drape spiral.',
              'Pour chilled mix smoothly to anchor the ribbon.',
            ],
          ),
        },
      },
      Stretch: {
        time_per_plate: '~90s / glass',
        variations: {
          A: mkGlass(
            'rocks',
            'Botanical Ice Sphere & Tableside Spritz',
            'Herb-frozen clear sphere with tableside sparkling pour and expressed oil mist.',
            'Side elevation · Botanical ice sphere in rocks glass',
            160,
            76,
            'Large sphere mold (frozen D-1), bar spoon',
            [
              'Freeze herb leaf inside large ice molds the night before.',
              'Set one crystal sphere into each chilled rocks glass.',
              'Pour chilled base tableside right as guests take seats.',
            ],
            'Freeze boiled water in silicone molds D-1 for clearer, slower-melting ice.',
          ),
          B: mkGlass(
            'highball',
            'Dehydrated Citrus & Skewer Bridge',
            'Crisp oven-dried citrus wheel clipped cleanly to a tall highball edge.',
            'Side elevation · Clipped botanical wheel garnish',
            194,
            38,
            'Mini wooden clip or cocktail pick',
            [
              'Dry thin citrus slices at 200°F during D-1 prep.',
              'Build layered drink over fresh ice columns.',
              'Clip dried wheel + fresh herb tip onto rim.',
            ],
          ),
          C: mkGlass(
            'coupe',
            'Three-Band Stemmed Coupe Presentation',
            'Frosted coupe with clear base, aromatic float, and micro-blossom center.',
            'Side elevation · Stratified stemmed coupe',
            160,
            56,
            'Cocktail shaker, fine mesh strainer',
            [
              'Hard-shake base with ice and double-strain into coupe.',
              'Top gently with effervescent float.',
              'Rest single blossom or fine peel coin dead-center.',
            ],
          ),
        },
      },
    };
  }

  const baseVessel: VesselShape = isBowl ? 'bowl' : courseLow.includes('snack') ? 'platter' : 'round';
  const tempCue = isDessert || courseLow.includes('counterpoint') || courseLow.includes('salad')
    ? 'Chilled or cool room-temp'
    : 'Warmed (5m in low oven or hot-water rinse, dried clean)';

  const mkPlate = (
    vesselShape: VesselShape,
    title: string,
    summary: string,
    rimNote: string,
    tools: string,
    steps: string[],
    elements: SketchDiagram['elements'],
    tip?: string,
  ): PlatingVariation => ({
    title,
    summary,
    vessel: `${tempCue} ${vesselLabel.toLowerCase()} (${vesselShape})`,
    tools,
    steps,
    tip_title: tip ? "Chef's Pass Tip" : undefined,
    tip,
    source_kind: 'blueprint',
    sketch_diagram: {
      vessel_shape: vesselShape,
      view: 'overhead',
      vessel_color: preferredPalette,
      rim_note: rimNote,
      elements,
    },
  });

  return {
    Effortless: {
      time_per_plate: '~40s / plate',
      variations: {
        A: mkPlate(
          baseVessel,
          'Classic Centered Bistro Nest',
          'Generous centered mound with wide clean ceramic rim and natural herb scatter.',
          'Overhead · Classic centered placement with 35% clean rim',
          'Large serving spoon, clean kitchen towel for rims',
          [
            'Spoon base neatly into center well, keeping rim spotless.',
            `Nestle ${heroLabel} directly on top for natural height.`,
            `Finish with ${garnishLabel} and quick rim check.`,
          ],
          [
            {
              pin: 1,
              label: secLabel,
              clock: 'Center',
              kind: 'sauce',
              x: 160,
              y: 112,
              rx: 46,
              ry: 34,
              color: sauceColor,
              pin_x: 122,
              pin_y: 136,
              note: 'Spoon warm base into a tidy centered pool.',
            },
            {
              pin: 2,
              label: heroLabel,
              clock: 'Center',
              kind: 'mound',
              x: 160,
              y: 108,
              rx: 34,
              ry: 24,
              color: heroColor,
              pin_x: 160,
              pin_y: 104,
              note: 'Pile upward rather than spreading flat across the plate.',
            },
            {
              pin: 3,
              label: garnishLabel,
              clock: '12–2 o’clock',
              kind: 'scatter',
              x: 174,
              y: 92,
              color: garnishColor,
              pin_x: 194,
              pin_y: 80,
              note: 'Light airy scatter from 20cm above.',
            },
          ],
        ),
        B: mkPlate(
          'platter',
          'Shared Bistro Platter & Tongs',
          'Relaxed family-style oval platter placed center-table so guests serve themselves.',
          'Overhead · Shared oval platter along diagonal axis',
          'Wide oval platter, serving spoon & tongs',
          [
            'Swoosh base across center of warmed oval platter.',
            `Shingle ${heroLabel} along a gentle diagonal line.`,
            `Drape ${garnishLabel} down the spine and serve immediately.`,
          ],
          [
            {
              pin: 1,
              label: secLabel,
              clock: 'Platter bed',
              kind: 'sauce',
              x: 160,
              y: 110,
              rx: 82,
              ry: 40,
              color: sauceColor,
              pin_x: 96,
              pin_y: 132,
              note: 'Spread generous bed down platter center.',
            },
            {
              pin: 2,
              label: heroLabel,
              clock: '8 → 2 o’clock',
              kind: 'lean',
              x: 162,
              y: 108,
              rx: 48,
              ry: 24,
              rotate: -12,
              color: heroColor,
              pin_x: 162,
              pin_y: 106,
              note: 'Overlap portions slightly so tongs lift cleanly.',
            },
            {
              pin: 3,
              label: garnishLabel,
              clock: 'Top ridge',
              kind: 'garnish',
              x: 196,
              y: 92,
              rx: 26,
              ry: 10,
              color: garnishColor,
              pin_x: 218,
              pin_y: 82,
              note: 'Cluster fresh herbs along top ridge for contrast.',
            },
          ],
        ),
        C: mkPlate(
          'bowl',
          'Cozy Side-by-Side Split Bowl',
          'Two-zone comfort bowl keeping crisp textures separate from glossy sauce until first bite.',
          'Overhead · Clean 50/50 split bowl geometry',
          'Wide shallow bowls, ladle or large spoon',
          [
            `Ladle ${secLabel} into the left half of each bowl.`,
            `Tuck ${heroLabel} neatly into the right half.`,
            `Bridge the seam with ${garnishLabel}.`,
          ],
          [
            {
              pin: 1,
              label: secLabel,
              clock: '9 o’clock',
              kind: 'mound',
              x: 134,
              y: 112,
              rx: 28,
              ry: 34,
              color: sauceColor,
              pin_x: 118,
              pin_y: 114,
              note: 'Keep left zone tidy so textures stay distinct.',
            },
            {
              pin: 2,
              label: heroLabel,
              clock: '3 o’clock',
              kind: 'hero',
              x: 184,
              y: 110,
              rx: 30,
              ry: 32,
              color: heroColor,
              pin_x: 196,
              pin_y: 110,
              note: 'Nestle hero element snugly against the base.',
            },
            {
              pin: 3,
              label: garnishLabel,
              clock: '12→6 seam',
              kind: 'garnish',
              x: 160,
              y: 96,
              rx: 16,
              ry: 10,
              rotate: 75,
              color: garnishColor,
              pin_x: 160,
              pin_y: 78,
              note: 'Tuck bright garnish along the center seam.',
            },
          ],
        ),
      },
    },
    Elevated: {
      time_per_plate: '~75s / plate',
      variations: {
        A: mkPlate(
          baseVessel,
          'Off-Center Swoosh & Negative Space',
          'Spoon-back sauce swoosh at 8 o’clock with off-center hero leaving 40% calm ceramic space.',
          'Overhead · Off-center 7–8 o’clock anchor + 40% negative space',
          'Round soup spoon, tongs, damp rim towel',
          [
            `Drop 1 tbsp ${secLabel} at 9 o’clock and drag a crisp swoosh.`,
            `Anchor ${heroLabel} off-center at 4–5 o’clock leaning inward.`,
            `Crown with ${garnishLabel} leaving upper-right ceramic bare.`,
          ],
          [
            {
              pin: 1,
              label: secLabel,
              clock: '8–11 o’clock',
              kind: 'swoosh',
              x: 132,
              y: 106,
              rx: 42,
              ry: 34,
              rotate: -18,
              color: sauceColor,
              pin_x: 108,
              pin_y: 96,
              note: 'Press spoon back lightly and sweep in one confident arc.',
            },
            {
              pin: 2,
              label: heroLabel,
              clock: '4–5 o’clock',
              kind: isDessert
                ? 'ring_stack'
                : courseLow.includes('snack')
                  ? 'trio'
                  : courseLow.includes('counterpoint')
                    ? 'rosette'
                    : 'shingle',
              x: 176,
              y: 124,
              rx: 32,
              ry: 20,
              color: heroColor,
              pin_x: 184,
              pin_y: 132,
              note: 'Angle slightly for height and clean cut visibility.',
            },
            {
              pin: 3,
              label: garnishLabel,
              clock: '5 o’clock',
              kind: 'garnish',
              x: 166,
              y: 102,
              rx: 18,
              ry: 9,
              color: garnishColor,
              pin_x: 164,
              pin_y: 84,
              note: 'Place herb/crunch accent where the two elements meet.',
            },
          ],
          'Leaving 40% open plate canvas frames food effortlessly without extra work.',
        ),
        B: mkPlate(
          'oval',
          'Diagonal Shingle Line (8 → 2 o’clock)',
          'Clean diagonal rhythm across an oval or round plate showing every glossy edge.',
          'Overhead · Diagonal 8-to-2 o’clock shingle alignment',
          'Sharp chef knife, offset spatula or wide spoon',
          [
            'Wipe warm plate rim completely dry before plating.',
            `Arrange ${heroLabel} on a clean 8-to-2 o’clock diagonal.`,
            `Tuck ${secLabel} and ${garnishLabel} at odd-numbered intervals.`,
          ],
          [
            {
              pin: 1,
              label: heroLabel,
              clock: '8 → 2 axis',
              kind: 'shingle',
              x: 156,
              y: 112,
              rx: 46,
              ry: 20,
              rotate: -24,
              color: heroColor,
              pin_x: 152,
              pin_y: 116,
              note: 'Shingle 3 or 5 pieces (odd numbers read naturally to the eye).',
            },
            {
              pin: 2,
              label: secLabel,
              clock: '10 o’clock',
              kind: 'dots',
              x: 118,
              y: 88,
              color: sauceColor,
              pin_x: 104,
              pin_y: 74,
              note: 'Three graduated spoonfuls flanking upper diagonal.',
            },
            {
              pin: 3,
              label: garnishLabel,
              clock: '2 o’clock',
              kind: 'garnish',
              x: 200,
              y: 94,
              rx: 20,
              ry: 9,
              color: garnishColor,
              pin_x: 214,
              pin_y: 86,
              note: 'Crisp herb or citrus accent anchoring top end of line.',
            },
          ],
        ),
        C: mkPlate(
          'bowl',
          'Mirror Pool & Floating Island',
          'Glossy shallow pool poured first so crisp top textures stay dry and audible.',
          'Overhead · Mirror broth/sauce pool with dry crisp crown',
          'Ladle, slotted spoon, kitchen towel',
          [
            `Pour warm ${secLabel} into shallow bowl well first.`,
            `Set ${heroLabel} gently into center so top stays crisp.`,
            `Crown peak with ${garnishLabel} — never submerge crunch.`,
          ],
          [
            {
              pin: 1,
              label: secLabel,
              clock: 'Well mirror',
              kind: 'mirror_pool',
              x: 160,
              y: 110,
              rx: 48,
              ry: 48,
              color: sauceColor,
              pin_x: 114,
              pin_y: 132,
              note: 'Pour cleanly into well center without splashing rim.',
            },
            {
              pin: 2,
              label: heroLabel,
              clock: 'Center island',
              kind: isDessert ? 'rosette' : 'hero',
              x: 160,
              y: 108,
              rx: 30,
              ry: 22,
              color: heroColor,
              pin_x: 160,
              pin_y: 108,
              note: 'Rest cleanly in center so top crust stays above liquid.',
            },
            {
              pin: 3,
              label: garnishLabel,
              clock: 'Peak',
              kind: 'garnish',
              x: 168,
              y: 92,
              rx: 16,
              ry: 9,
              color: garnishColor,
              pin_x: 184,
              pin_y: 80,
              note: 'Build vertical lightness right on the dry peak.',
            },
          ],
        ),
      },
    },
    Stretch: {
      time_per_plate: '~2.5m / plate',
      variations: {
        A: mkPlate(
          baseVessel,
          'Architectural Off-Center Stack & Trio Dots',
          'Tight vertical cylinder at 7 o’clock balanced by graduated sauce pearls and airy herb canopy.',
          'Overhead · Architectural 7 o’clock ring-molded stack + graduated dots',
          '3-inch ring mold (or trimmed clean tin can), small spoon, tweezers/chopsticks',
          [
            `Pack or stack ${heroLabel} gently at 7 o’clock for crisp vertical wall.`,
            `Place graduated pearls of ${secLabel} curving toward 2 o’clock.`,
            `Perch ${garnishLabel} delicately atop the stack with chopsticks.`,
          ],
          [
            {
              pin: 1,
              label: heroLabel,
              clock: '7 o’clock',
              kind: 'ring_stack',
              x: 136,
              y: 126,
              rx: 28,
              ry: 26,
              color: heroColor,
              pin_x: 132,
              pin_y: 132,
              note: 'Lift ring mold straight up smoothly before adding garnish.',
            },
            {
              pin: 2,
              label: secLabel,
              clock: '1 → 3 arc',
              kind: 'dots',
              x: 196,
              y: 96,
              color: sauceColor,
              pin_x: 212,
              pin_y: 96,
              note: 'Large -> medium -> small dot following plate curvature.',
            },
            {
              pin: 3,
              label: garnishLabel,
              clock: 'Crown',
              kind: 'garnish',
              x: 142,
              y: 106,
              rx: 18,
              ry: 9,
              rotate: -20,
              color: garnishColor,
              pin_x: 146,
              pin_y: 90,
              note: 'Rest airy herb tips on top without compacting height.',
            },
          ],
          'No ring mold? Oil the inside of a clean ramekin or spoon tightly with two soup spoons.',
        ),
        B: mkPlate(
          'bowl',
          'Tableside Pour Choreography',
          'Dry architectural arrangement plated in the kitchen, finished with a warm tableside pitcher pour.',
          'Overhead · Dry plated jewel bowl + tableside pour zone',
          'Small warmed ceramic pitcher or teapot, chopsticks',
          [
            `Arrange ${heroLabel} and ${garnishLabel} in warmed bowls at the pass.`,
            `Transfer piping-hot ${secLabel} into a small warmed pitcher.`,
            'Pour gently around (not over) the hero tableside.',
          ],
          [
            {
              pin: 1,
              label: heroLabel,
              clock: 'Center-left',
              kind: 'lean',
              x: 146,
              y: 112,
              rx: 30,
              ry: 20,
              color: heroColor,
              pin_x: 140,
              pin_y: 116,
              note: 'Anchor dry components stably on bowl floor.',
            },
            {
              pin: 2,
              label: `${secLabel} (Tableside Pour)`,
              clock: '3–4 o’clock pour',
              kind: 'arc',
              x: 192,
              y: 118,
              rx: 26,
              ry: 20,
              color: sauceColor,
              pin_x: 206,
              pin_y: 120,
              note: 'Pour down inside bowl wall at 3 o’clock tableside.',
            },
            {
              pin: 3,
              label: garnishLabel,
              clock: '11 o’clock',
              kind: 'garnish',
              x: 144,
              y: 92,
              rx: 16,
              ry: 8,
              color: garnishColor,
              pin_x: 142,
              pin_y: 78,
              note: 'Aromatics bloom immediately as warm liquid hits the bowl.',
            },
          ],
        ),
        C: mkPlate(
          baseVessel,
          'Yin-Yang Asymmetric Duet',
          'Sculptural curve hugging the lower-left rim paired with a contrasting crisp satellite accent.',
          'Overhead · Rim-hugging curve + 55% open gallery canvas',
          'Flexible spatula or soup spoon, chopsticks, damp towel',
          [
            `Sweep ${secLabel} along inner 7–9 o’clock well border.`,
            `Nestle ${heroLabel} tightly along the curve.`,
            `Finish with ${garnishLabel} points for sharp color pop.`,
          ],
          [
            {
              pin: 1,
              label: secLabel,
              clock: '7–10 rim curve',
              kind: 'crescent',
              x: 126,
              y: 114,
              rx: 44,
              ry: 36,
              rotate: -28,
              color: sauceColor,
              pin_x: 102,
              pin_y: 106,
              note: 'Follow inner rim contour cleanly.',
            },
            {
              pin: 2,
              label: heroLabel,
              clock: '7–8 o’clock',
              kind: 'hero',
              x: 142,
              y: 132,
              rx: 28,
              ry: 20,
              rotate: -16,
              color: heroColor,
              pin_x: 144,
              pin_y: 138,
              note: 'Tuck main element against crescent base.',
            },
            {
              pin: 3,
              label: garnishLabel,
              clock: '6 & 9 accents',
              kind: 'scatter',
              x: 132,
              y: 104,
              color: garnishColor,
              pin_x: 132,
              pin_y: 84,
              note: 'Deliberate odd-numbered micro-accents.',
            },
          ],
        ),
      },
    },
  };
}

export function getLockedPlatingFromMatrix(
  recipe: RecipeSpec,
  level: PlatingLevel,
  variant: VariationKey,
  preferredPalette: VesselPaletteKey,
  customImageData?: string,
): NonNullable<RecipeSpec['plating']> {
  const matrix = recipe.matrix || buildDefaultDishMatrix(recipe, preferredPalette);
  const cell = matrix[level]?.variations[variant] || matrix.Elevated.variations.A;
  const sd: SketchDiagram = {
    ...cell.sketch_diagram,
    vessel_color:
      cell.sketch_diagram.vessel_shape === 'glass' ? 'clear_glass' : preferredPalette,
  };
  return {
    plating_level: level,
    vessel: cell.vessel,
    tools: cell.tools,
    steps: cell.steps,
    tip_title: cell.tip_title,
    tip: cell.tip,
    lesson_title: cell.lesson_title,
    lesson: cell.lesson,
    sketch_diagram: sd,
    image_data: customImageData || cell.image_data,
    source_kind: customImageData ? 'web_photo' : cell.source_kind || 'blueprint',
    source_url: cell.source_url,
    source_credit: cell.source_credit,
    candidacy_score: cell.candidacy_score,
  };
}
