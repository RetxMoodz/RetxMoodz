import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as si from 'simple-icons';
import subsetFont from 'subset-font';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const FONT_DIR = path.join(ROOT, 'node_modules/@fontsource/jetbrains-mono/files');

export const THEMES = {
  light: {
    name: 'light',
    cardBg: '#FBF3EC',
    cardBorder: '#EAD3CC',
    tileBg: '#F4E8DE',
    tileBorder: '#E6CCC4',
    pillBg: '#F1E2DD',
    text: '#1E0B0C',
    muted: '#7A5E5A',
    accent: '#E1141A',
    accentBright: '#E1141A',
    sweepHighlight: '#FF5A5E',
    squares: ['#F1E2DD', '#F7C6BF', '#F08A80', '#E1141A', '#9A0B10'],
    portraitShades: ['#F1E2DD', '#F8CFC8', '#F4A49B', '#EE7269', '#E1141A', '#B20E13', '#76080C'],
    langShades: ['#E1141A', '#9A0B10', '#F08A80', '#C7383E', '#F7C6BF', '#6A090D'],
  },
  dark: {
    name: 'dark',
    cardBg: '#140A0B',
    cardBorder: '#2E1A1C',
    tileBg: '#1C0E10',
    tileBorder: '#382022',
    pillBg: '#24100F',
    text: '#FBF3EC',
    muted: '#A98F8B',
    accent: '#E1141A',
    accentBright: '#FF5A5E',
    sweepHighlight: '#FF9A9C',
    squares: ['#24100F', '#5A0D12', '#9A1218', '#E1141A', '#FF5A5E'],
    portraitShades: ['#24100F', '#470B0E', '#6F0E14', '#9A1218', '#C8141A', '#E82C32', '#FF666A'],
    langShades: ['#FF5A5E', '#E1141A', '#B21218', '#F28B82', '#751015', '#D94348'],
  },
};

export const FONT_5X7 = {
  A: ['..#..', '.#.#.', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.####', '#....', '#....', '#....', '#....', '#....', '.####'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.####', '#....', '#....', '#..##', '#...#', '#...#', '.####'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
  J: ['..###', '...#.', '...#.', '...#.', '#..#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#...#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  '0': ['.###.', '#..##', '#.#.#', '#.#.#', '##..#', '#...#', '.###.'],
  '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '#####'],
  '2': ['.###.', '#...#', '....#', '..##.', '.#...', '#....', '#####'],
  '3': ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  '4': ['#...#', '#...#', '#...#', '#####', '....#', '....#', '....#'],
  '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  '6': ['.###.', '#....', '####.', '#...#', '#...#', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
  '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
  '_': ['.....', '.....', '.....', '.....', '.....', '.....', '#####'],
  '.': ['.....', '.....', '.....', '.....', '.....', '..#..', '..#..'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
};

const CUSTOM_ICONS = {
  windows: {
    hex: '0078D4',
    paths: [
      'M3 4.5L11 3.3V11H3V4.5ZM12 3.15L21 1.8V11H12V3.15ZM3 12H11V19.7L3 18.5V12ZM12 12H21V21.2L12 19.85V12Z',
    ],
  },
  csharp: {
    hex: '68217A',
    paths: [
      'M12 2L20.66 7V17L12 22L3.34 17V7L12 2Z',
    ],
    strokeOnly: true,
    innerText: 'C#',
  },
  email: {
    hex: 'E1141A',
    paths: [
      'M3 5.5C3 4.67 3.67 4 4.5 4H19.5C20.33 4 21 4.67 21 5.5V18.5C21 19.33 20.33 20 19.5 20H4.5C3.67 20 3 19.33 3 18.5V5.5ZM4.8 6L12 11.4L19.2 6H4.8ZM19.5 7.8L12.6 13C12.24 13.27 11.76 13.27 11.4 13L4.5 7.8V18.5H19.5V7.8Z',
    ],
  },
  linkedin: {
    hex: '0A66C2',
    paths: [
      'M19 3A2 2 0 0 1 21 5V19A2 2 0 0 1 19 21H5A2 2 0 0 1 3 19V5A2 2 0 0 1 5 3H19M18.5 18.5V13.2A3.26 3.26 0 0 0 15.24 9.94C14.39 9.94 13.4 10.46 12.92 11.24V10.13H10.13V18.5H12.92V13.57C12.92 12.8 13.54 12.17 14.31 12.17A1.4 1.4 0 0 1 15.71 13.57V18.5H18.5M6.88 8.56A1.68 1.68 0 0 0 8.56 6.88C8.56 5.95 7.81 5.19 6.88 5.19A1.69 1.69 0 0 0 5.19 6.88C5.19 7.81 5.95 8.56 6.88 8.56M8.27 18.5V10.13H5.5V18.5H8.27Z',
    ],
  },
};

const SLUG_ALIASES = {
  node: 'nodedotjs',
  nodejs: 'nodedotjs',
  tailwind: 'tailwindcss',
  css3: 'css',
  mail: 'email',
  gmail: 'gmail',
  'c++': 'cplusplus',
  'c#': 'csharp',
};

function relativeLuminance(hex) {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const f = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

export function getIconSvg(rawSlug, theme, x, y, size) {
  const norm = String(rawSlug || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const slug = SLUG_ALIASES[norm] || norm;

  const custom = CUSTOM_ICONS[slug];
  if (custom) {
    let color = `#${custom.hex}`;
    if (theme.name === 'dark' && relativeLuminance(custom.hex) < 0.14) {
      color = theme.text;
    }
    const scale = (size / 24).toFixed(4);
    if (custom.strokeOnly) {
      return (
        `<g transform="translate(${x},${y}) scale(${scale})">` +
        custom.paths
          .map((d) => `<path d="${d}" fill="none" stroke="${theme.accentBright}" stroke-width="1.8" stroke-linejoin="round"/>`)
          .join('') +
        `<text x="12" y="15.2" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="8.8" font-weight="700" fill="${theme.text}">${escapeXml(custom.innerText)}</text>` +
        `</g>`
      );
    }
    return (
      `<g transform="translate(${x},${y}) scale(${scale})">` +
      custom.paths.map((d) => `<path d="${d}" fill="${color}"/>`).join('') +
      `</g>`
    );
  }

  const key = 'si' + slug.charAt(0).toUpperCase() + slug.slice(1);
  const icon = slug !== 'sharp' ? si[key] : null;
  if (icon) {
    let color = `#${icon.hex}`;
    if (theme.name === 'dark' && relativeLuminance(icon.hex) < 0.14) {
      color = theme.text;
    } else if (theme.name === 'light' && relativeLuminance(icon.hex) > 0.85) {
      color = theme.text;
    }
    const scale = (size / 24).toFixed(4);
    return `<g transform="translate(${x},${y}) scale(${scale})"><path d="${icon.path}" fill="${color}"/></g>`;
  }

  // Fallback crisp code-bracket line icon
  const scale = (size / 24).toFixed(4);
  return (
    `<g transform="translate(${x},${y}) scale(${scale})" fill="none" stroke="${theme.accentBright}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">` +
    `<polyline points="8 7 3 12 8 17"/><polyline points="16 7 21 12 16 17"/><line x1="14" y1="5" x2="10" y2="19"/>` +
    `</g>`
  );
}

export function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function shortHash(input) {
  return crypto.createHash('sha1').update(String(input)).digest('hex').slice(0, 7);
}

export function seededRand(seed) {
  const h = crypto.createHash('sha256').update(String(seed)).digest();
  return h.readUInt32BE(0) / 0xffffffff;
}

export function wrapText(text, maxChars) {
  const words = String(text || '').trim().split(/\s+/);
  const lines = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current += ' ' + w;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

let fontCache = null;

async function loadFonts() {
  if (fontCache) return fontCache;
  const [reg, bold] = await Promise.all([
    fs.readFile(path.join(FONT_DIR, 'jetbrains-mono-latin-400-normal.woff2')),
    fs.readFile(path.join(FONT_DIR, 'jetbrains-mono-latin-700-normal.woff2')),
  ]);
  fontCache = { reg, bold };
  return fontCache;
}

export async function buildFontCss(textSamples) {
  const { reg, bold } = await loadFonts();
  const uniqueChars = Array.from(new Set(String(textSamples || ' ').split(''))).join('');
  const safeChars = uniqueChars || ' ';
  const [subReg, subBold] = await Promise.all([
    subsetFont(reg, safeChars, { targetFormat: 'woff2' }),
    subsetFont(bold, safeChars, { targetFormat: 'woff2' }),
  ]);
  return `
    @font-face {
      font-family: 'JetBrains Mono';
      font-style: normal;
      font-weight: 400;
      src: url('data:font/woff2;base64,${subReg.toString('base64')}') format('woff2');
    }
    @font-face {
      font-family: 'JetBrains Mono';
      font-style: normal;
      font-weight: 700;
      src: url('data:font/woff2;base64,${subBold.toString('base64')}') format('woff2');
    }
  `;
}

export function buildPopWavesCss(count, { prefix = 'pw', startPct = 1, spanPct = 22, durPct = 5.5, holdEndPct = 85, clearEndPct = 92, fromScale = 0.35 } = {}) {
  const rules = [];
  for (let i = 0; i < count; i++) {
    const s = +(startPct + (count > 1 ? (i / (count - 1)) * spanPct : 0)).toFixed(2);
    const peak = +(s + durPct * 0.65).toFixed(2);
    const e = +(s + durPct).toFixed(2);
    rules.push(`
      .${prefix}-${i} {
        transform-box: fill-box;
        transform-origin: center;
        animation: ${prefix}-anim-${i} 12s cubic-bezier(0.22, 1, 0.36, 1) infinite;
      }
      @keyframes ${prefix}-anim-${i} {
        0%, ${s}% { opacity: 0; transform: scale(${fromScale}); }
        ${peak}% { opacity: 1; transform: scale(1.08); }
        ${e}%, ${holdEndPct}% { opacity: 1; transform: scale(1); }
        ${clearEndPct}%, 100% { opacity: 0; transform: scale(0.55); }
      }
    `);
  }
  return rules.join('\n');
}

export function cardHeader(x, y, title, cmd, theme, extraRight = '') {
  return (
    `<g>` +
    `<rect x="${x}" y="${y - 10}" width="10" height="10" rx="2.4" fill="${theme.accent}"/>` +
    `<text x="${x + 20}" y="${y}" font-family="JetBrains Mono, ui-monospace, monospace" font-size="16" font-weight="700" fill="${theme.text}">${escapeXml(title)}</text>` +
    `<text x="${x + 20 + title.length * 10.5 + 14}" y="${y}" font-family="JetBrains Mono, ui-monospace, monospace" font-size="14" font-weight="400" fill="${theme.muted}">${escapeXml(cmd)}</text>` +
    extraRight +
    `</g>`
  );
}

export function sampleBadge(width, y, theme) {
  const w = 96;
  const x = width - 32 - w;
  return (
    `<g>` +
    `<rect x="${x}" y="${y - 14}" width="${w}" height="20" rx="5" fill="${theme.pillBg}" stroke="${theme.cardBorder}" stroke-width="1"/>` +
    `<text x="${x + w / 2}" y="${y}" text-anchor="middle" font-family="JetBrains Mono, ui-monospace, monospace" font-size="10.5" font-weight="400" fill="${theme.muted}">Sample data</text>` +
    `</g>`
  );
}

export async function wrapSvg({ width, height, theme, body, css, textUsed }) {
  const fontCss = await buildFontCss(textUsed);
  const fullCss = `
    text { font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
    .anim-base { opacity: 1; transform: none; }
    @media (prefers-reduced-motion: no-preference) {
      ${css}
    }
    @media (prefers-reduced-motion: reduce) {
      * { animation: none !important; transition: none !important; }
    }
  `;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">\n` +
    `  <style><![CDATA[\n${fontCss}\n${fullCss}\n  ]]></style>\n` +
    `  <rect x="0.75" y="0.75" width="${width - 1.5}" height="${height - 1.5}" rx="14" fill="${theme.cardBg}" stroke="${theme.cardBorder}" stroke-width="1.5"/>\n` +
    `  ${body}\n` +
    `</svg>\n`
  );
}
