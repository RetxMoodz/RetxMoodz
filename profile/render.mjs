import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import {
  THEMES,
  FONT_5X7,
  getIconSvg,
  escapeXml,
  shortHash,
  seededRand,
  wrapText,
  buildPopWavesCss,
  cardHeader,
  sampleBadge,
  wrapSvg,
} from './lib/theme.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const DATA_PATH = path.join(__dirname, 'data', 'github.json');
const CARDS_DIR = path.join(__dirname, 'cards');
const README_PATH = path.join(ROOT, 'README.md');
const PREVIEW_PATH = path.join(__dirname, 'preview.html');

function buildSampleCalendar() {
  const weeks = [];
  const end = new Date('2026-12-15T00:00:00Z');
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 52 * 7 - start.getUTCDay());
  const cur = new Date(start);
  let total = 0;
  let longestDates = [];
  for (let w = 0; w < 53; w++) {
    const days = [];
    for (let d = 0; d < 7; d++) {
      const iso = cur.toISOString().slice(0, 10);
      const r = seededRand(`sample-${iso}`);
      const count = r > 0.42 ? Math.floor(r * 6) : 0;
      total += count;
      days.push({ date: iso, contributionCount: count });
      cur.setUTCDate(cur.getUTCDate() + 1);
    }
    weeks.push({ contributionDays: days });
  }
  const allDays = weeks.flatMap((w) => w.contributionDays);
  let run = [];
  for (const day of allDays) {
    if (day.contributionCount > 0) {
      run.push(day.date);
      if (run.length > longestDates.length) longestDates = [...run];
    } else {
      run = [];
    }
  }
  return {
    totalContributions: total,
    weeks,
    rangeStart: allDays[0].date,
    rangeEnd: allDays[allDays.length - 1].date,
    currentStreak: { length: 4, start: allDays[allDays.length - 4].date, end: allDays[allDays.length - 1].date },
    longestStreak: {
      length: longestDates.length,
      start: longestDates[0],
      end: longestDates[longestDates.length - 1],
      dates: longestDates,
    },
  };
}

async function loadPortraitGrid(avatarRelPath) {
  const size = 40;
  const fullPath = path.resolve(ROOT, avatarRelPath);
  const { data: gray } = await sharp(fullPath)
    .resize(size, size, { fit: 'cover', kernel: 'nearest' })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });

  // Flood-fill background strictly from outer image borders so bright cheek/skin highlights are never treated as background
  const bgMask = new Uint8Array(size * size);
  const queue = [];
  const trySeed = (x, y) => {
    const idx = y * size + x;
    if (!bgMask[idx] && gray[idx] >= 225) {
      bgMask[idx] = 1;
      queue.push(idx);
    }
  };
  for (let i = 0; i < size; i++) {
    trySeed(i, 0);
    trySeed(i, size - 1);
    trySeed(0, i);
    trySeed(size - 1, i);
  }
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const cx = cur % size;
    const cy = Math.floor(cur / size);
    for (const [nx, ny] of [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]]) {
      if (nx >= 0 && ny >= 0 && nx < size && ny < size) {
        const nIdx = ny * size + nx;
        if (!bgMask[nIdx] && gray[nIdx] >= 225) {
          bgMask[nIdx] = 1;
          queue.push(nIdx);
        }
      }
    }
  }

  const isBg = (x, y) => x < 0 || y < 0 || x >= size || y >= size || bgMask[y * size + x] === 1;
  const grid = [];
  for (let y = 0; y < size; y++) {
    const row = [];
    for (let x = 0; x < size; x++) {
      const lum = gray[y * size + x];
      if (isBg(x, y)) {
        row.push(null);
      } else {
        // Trim only 1px JPEG fringe at exterior border touching outer bgMask (never interior pixels)
        const touchesBg = isBg(x - 1, y) || isBg(x + 1, y) || isBg(x, y - 1) || isBg(x, y + 1);
        if (touchesBg && lum > 155) {
          row.push(null);
        } else {
          row.push(Math.max(0, Math.min(1, (lum - 12) / 215)));
        }
      }
    }
    grid.push(row);
  }
  return grid;
}

async function renderHeader(config, portraitGrid, theme) {
  const width = 1280;
  const height = 420;
  const waves = 26;

  // 40x40 portrait on left
  const pX0 = 36;
  const pY0 = 30.75;
  const pPitch = 9;
  const pSize = 7.5;
  let portraitSvg = '';

  for (let y = 0; y < 40; y++) {
    for (let x = 0; x < 40; x++) {
      const norm = portraitGrid[y][x];
      const px = (pX0 + x * pPitch).toFixed(2);
      const py = (pY0 + y * pPitch).toFixed(2);
      if (norm === null) {
        portraitSvg += `<rect x="${px}" y="${py}" width="${pSize}" height="${pSize}" rx="1.6" fill="${theme.portraitShades[0]}"/>`;
      } else {
        const idx = theme.name === 'dark'
          ? 1 + Math.min(5, Math.floor(norm * 6))
          : 6 - Math.min(5, Math.floor(norm * 6));
        const w = Math.min(waves - 1, Math.floor(((x + y) / 78) * waves));
        portraitSvg += `<rect class="anim-base pw-${w}" x="${px}" y="${py}" width="${pSize}" height="${pSize}" rx="1.6" fill="${theme.portraitShades[idx]}"/>`;
      }
    }
  }

  // Pixel 5x7 name grid on right
  const rawName = String(config.headerName || config.username || 'DEV')
    .toUpperCase()
    .slice(0, 8);
  const chars = rawName.split('');
  const letterGap = chars.length <= 4 ? 2 : 1;
  const letterCols = chars.length * 5 + Math.max(0, chars.length - 1) * letterGap;
  const gridCols = Math.max(29, letterCols + 4);
  const gridRows = 9;
  const rightX0 = 428;
  const rightW = 808;
  const pitch = Math.floor(rightW / gridCols);
  const sq = Math.max(10, pitch - 4);
  const gridActualW = (gridCols - 1) * pitch + sq;
  const gX0 = rightX0 + Math.round((rightW - gridActualW) / 2);
  const gY0 = 34 + Math.round((248 - ((gridRows - 1) * pitch + sq)) / 2);
  const startCol = Math.floor((gridCols - letterCols) / 2);

  // Build lit letter coordinates
  const litSet = new Set();
  let curCol = startCol;
  for (const ch of chars) {
    const glyph = FONT_5X7[ch] || FONT_5X7[' '];
    for (let gy = 0; gy < 7; gy++) {
      for (let gx = 0; gx < 5; gx++) {
        if (glyph[gy][gx] === '#') {
          litSet.add(`${curCol + gx},${1 + gy}`);
        }
      }
    }
    curCol += 5 + letterGap;
  }

  // Background random graph squares + lit name squares
  let nameBgSvg = '';
  let nameLitSvg = '';
  const randLevels = 4;
  for (let cy = 0; cy < gridRows; cy++) {
    for (let cx = 0; cx < gridCols; cx++) {
      const rx = gX0 + cx * pitch;
      const ry = gY0 + cy * pitch;
      const r = seededRand(`hdr-${cx}-${cy}`);
      const rLvl = r > 0.68 ? 3 : r > 0.42 ? 2 : r > 0.2 ? 1 : 0;
      const key = `${cx},${cy}`;
      if (rLvl > 0) {
        nameBgSvg += `<rect class="bg-lvl-${rLvl}" x="${rx}" y="${ry}" width="${sq}" height="${sq}" rx="4" fill="${theme.squares[0]}"/>`;
      } else {
        nameBgSvg += `<rect x="${rx}" y="${ry}" width="${sq}" height="${sq}" rx="4" fill="${theme.squares[0]}"/>`;
      }
      if (litSet.has(key)) {
        const colIdx = Math.max(0, Math.min(gridCols - 1, cx));
        nameLitSvg += `<rect class="anim-base let-col-${colIdx}" x="${rx}" y="${ry}" width="${sq}" height="${sq}" rx="4" fill="${theme.accentBright}"/>`;
      }
    }
  }

  // Role & subline
  const role = config.role || '';
  const roleSize = role.length > 56 ? 16 : 19;
  const subText = config.location?.trim() ? config.location.trim() : `@${config.username}`;
  const subSvg =
    `<g class="anim-base fade-sub">` +
    `<rect x="${gX0}" y="357" width="10" height="10" rx="2.4" fill="${theme.accent}"/>` +
    `<text x="${gX0 + 20}" y="367" font-size="14.5" font-weight="400" fill="${theme.muted}">${escapeXml(subText)}</text>` +
    `</g>`;

  const body =
    `<g>${portraitSvg}</g>` +
    `<g>${nameBgSvg}${nameLitSvg}</g>` +
    `<text class="anim-base fade-role" x="${gX0}" y="330" font-size="${roleSize}" font-weight="700" fill="${theme.text}">${escapeXml(role)}</text>` +
    subSvg;

  // CSS: hold finished (0..37%) -> clear + random graph (37..49%) -> portrait ripple + name left-to-right + sweep (49..69%) -> hold (69..100%)
  let css = buildPopWavesCss(waves, { prefix: 'pw', startPct: 44, spanPct: 16, durPct: 4.5 });
  for (let lvl = 1; lvl <= randLevels; lvl++) {
    css += `
      .bg-lvl-${lvl} {
        animation: bg-morph-${lvl} 11s ease-in-out infinite;
      }
      @keyframes bg-morph-${lvl} {
        0%, 38% { fill: ${theme.squares[0]}; }
        43%, 49% { fill: ${theme.squares[lvl]}; }
        58%, 100% { fill: ${theme.squares[0]}; }
      }
    `;
  }
  for (let c = 0; c < gridCols; c++) {
    const tOn = +(48 + (c / Math.max(1, gridCols - 1)) * 9.5).toFixed(2);
    const tSw = +(60 + (c / Math.max(1, gridCols - 1)) * 7).toFixed(2);
    css += `
      .let-col-${c} {
        transform-box: fill-box;
        transform-origin: center;
        animation: let-c-${c} 11s ease-out infinite;
      }
      @keyframes let-c-${c} {
        0%, 37% { opacity: 1; transform: scale(1); fill: ${theme.accentBright}; }
        42%, ${tOn}% { opacity: 0; transform: scale(0.3); fill: ${theme.accentBright}; }
        ${(tOn + 3).toFixed(2)}% { opacity: 1; transform: scale(1.08); fill: ${theme.accentBright}; }
        ${(tOn + 5).toFixed(2)}% { opacity: 1; transform: scale(1); fill: ${theme.accentBright}; }
        ${tSw}% { opacity: 1; transform: scale(1.1); fill: ${theme.sweepHighlight}; }
        ${(tSw + 4).toFixed(2)}%, 100% { opacity: 1; transform: scale(1); fill: ${theme.accentBright}; }
      }
    `;
  }
  css += `
    .fade-role { animation: fade-txt-1 11s ease-out infinite; }
    .fade-sub { animation: fade-txt-2 11s ease-out infinite; }
    @keyframes fade-txt-1 {
      0%, 37% { opacity: 1; transform: translateY(0); }
      42%, 50% { opacity: 0; transform: translateY(6px); }
      58%, 100% { opacity: 1; transform: translateY(0); }
    }
    @keyframes fade-txt-2 {
      0%, 37% { opacity: 1; transform: translateY(0); }
      42%, 53% { opacity: 0; transform: translateY(6px); }
      61%, 100% { opacity: 1; transform: translateY(0); }
    }
  `;

  const textUsed = role + subText;
  return wrapSvg({ width, height, theme, body, css, textUsed });
}

async function renderAbout(config, theme) {
  const commits = config.about || [];
  const width = 1280;
  const rowPitch = 42;
  const startY = 94;
  const height = Math.max(240, startY + commits.length * rowPitch + 18);
  const lineX = 52;
  const lineEndY = startY + Math.max(0, commits.length - 1) * rowPitch;
  const lineLen = Math.max(10, lineEndY - startY);

  let rowsSvg = '';
  let textUsed = 'about git log --graph (HEAD -> main)';
  let css = `
    .branch-line {
      stroke-dasharray: ${lineLen};
      stroke-dashoffset: 0;
      animation: draw-branch 11s ease-out infinite;
    }
    @keyframes draw-branch {
      0%, 37% { stroke-dashoffset: 0; opacity: 1; }
      42%, 44% { stroke-dashoffset: ${lineLen}; opacity: 0.2; }
      63%, 100% { stroke-dashoffset: 0; opacity: 1; }
    }
  `;

  commits.forEach((c, idx) => {
    const cy = startY + idx * rowPitch;
    const hash = shortHash(c.message + c.date);
    const isHead = idx === 0;
    const msgX = isHead ? 286 : 152;
    const dot = isHead
      ? `<circle cx="${lineX}" cy="${cy - 5}" r="5.5" fill="${theme.cardBg}" stroke="${theme.accentBright}" stroke-width="2.6"/>`
      : `<circle cx="${lineX}" cy="${cy - 5}" r="4.5" fill="${theme.accent}"/>`;
    const headTag = isHead
      ? `<text x="152" y="${cy}" font-size="14.5" font-weight="700" fill="${theme.accentBright}">(HEAD -&gt; main)</text>`
      : '';

    textUsed += hash + c.message + c.date;
    rowsSvg +=
      `<g class="anim-base c-row-${idx}">` +
      dot +
      `<text x="76" y="${cy}" font-size="14.5" font-weight="400" fill="${theme.muted}">${hash}</text>` +
      headTag +
      `<text x="${msgX}" y="${cy}" font-size="15" font-weight="400" fill="${theme.text}">${escapeXml(c.message)}</text>` +
      `<text x="1244" y="${cy}" text-anchor="end" font-size="13.5" font-weight="400" fill="${theme.muted}">${escapeXml(c.date)}</text>` +
      `</g>`;

    const t0 = +(44 + idx * 3.5).toFixed(2);
    const t1 = +(t0 + 5.5).toFixed(2);
    css += `
      .c-row-${idx} { animation: crow-${idx} 11s ease-out infinite; }
      @keyframes crow-${idx} {
        0%, 37% { opacity: 1; transform: translateX(0); }
        42%, ${t0}% { opacity: 0; transform: translateX(-10px); }
        ${t1}%, 100% { opacity: 1; transform: translateX(0); }
      }
    `;
  });

  const body =
    cardHeader(36, 40, 'about', 'git log --graph', theme) +
    `<line class="anim-base branch-line" x1="${lineX}" y1="${startY - 5}" x2="${lineX}" y2="${lineEndY - 5}" stroke="${theme.accent}" stroke-width="2.5" stroke-linecap="round"/>` +
    rowsSvg;

  return wrapSvg({ width, height, theme, body, css, textUsed });
}

async function renderStack(config, theme) {
  const stack = (config.stack || []).slice(0, 16);
  const cols = 8;
  const rows = Math.max(1, Math.ceil(stack.length / cols));
  const tileW = 136;
  const tileH = 104;
  const gap = 16;
  const x0 = 40;
  const y0 = 78;
  const width = 1280;
  const height = y0 + rows * tileH + (rows - 1) * gap + 30;
  const cmd = `ls ~/stack | wc -l  ${stack.length}`;
  let textUsed = 'stack' + cmd;

  let tilesSvg = '';
  let css = '';
  stack.forEach((item, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const tx = x0 + col * (tileW + gap);
    const ty = y0 + row * (tileH + gap);
    textUsed += item.name;

    const iconMarkup = getIconSvg(item.slug || item.name, theme, tx + (tileW - 36) / 2, ty + 20, 36);
    tilesSvg +=
      `<g class="anim-base tile-${i}">` +
      `<rect x="${tx}" y="${ty}" width="${tileW}" height="${tileH}" rx="10" fill="${theme.tileBg}" stroke="${theme.tileBorder}" stroke-width="1.2"/>` +
      iconMarkup +
      `<text x="${tx + tileW / 2}" y="${ty + 82}" text-anchor="middle" font-size="12.5" font-weight="400" fill="${theme.text}">${escapeXml(item.name)}</text>` +
      `</g>`;

    const t0 = +(44 + i * 1.1).toFixed(2);
    const tMid = +(t0 + 3).toFixed(2);
    const t1 = +(t0 + 5).toFixed(2);
    css += `
      .tile-${i} {
        transform-box: fill-box;
        transform-origin: center;
        animation: flip-${i} 11s cubic-bezier(0.22, 1, 0.36, 1) infinite;
      }
      @keyframes flip-${i} {
        0%, 37% { opacity: 1; transform: scaleX(1) scaleY(1); }
        42%, ${t0}% { opacity: 0; transform: scaleX(0.12) scaleY(0.88); }
        ${tMid}% { opacity: 1; transform: scaleX(1.05) scaleY(1.02); }
        ${t1}%, 100% { opacity: 1; transform: scaleX(1) scaleY(1); }
      }
    `;
  });

  const body = cardHeader(36, 40, 'stack', cmd, theme) + tilesSvg;
  return wrapSvg({ width, height, theme, body, css, textUsed });
}

async function renderStats(stats, isSample, theme) {
  const width = 630;
  const height = 360;
  const items = [
    { label: 'Commits', val: stats.commits },
    { label: 'PRs', val: stats.prs },
    { label: 'Issues', val: stats.issues },
    { label: 'Stars', val: stats.stars },
    { label: 'Repos', val: stats.repos },
  ];
  const maxBlocks = 8;
  const blockW = 30;
  const blockH = 20;
  const gapY = 4;
  const pitchY = blockH + gapY;
  const baseY = 294;
  const colCenters = [90, 202, 315, 428, 540];

  let textUsed = 'stats gh api user/stats' + (isSample ? 'Sample data' : '');
  let towersSvg = '';
  let css = '';
  let blockIndex = 0;

  items.forEach((item, colIdx) => {
    const cx = colCenters[colIdx];
    const bx = cx - blockW / 2;
    const count = item.val <= 0
      ? 0
      : Math.max(2, Math.min(maxBlocks, Math.round((Math.log10(item.val + 1) / Math.log10(120 + 1)) * maxBlocks)));

    textUsed += String(item.val) + item.label;

    if (count === 0) {
      const by = baseY - blockH;
      towersSvg += `<rect class="anim-base blk-${blockIndex}" x="${bx}" y="${by}" width="${blockW}" height="${blockH}" rx="4" fill="${theme.squares[0]}" stroke="${theme.cardBorder}" stroke-width="1"/>`;
      const t0 = +(44 + colIdx * 3).toFixed(2);
      css += `
        .blk-${blockIndex} { animation: drop-${blockIndex} 11s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
        @keyframes drop-${blockIndex} {
          0%, 37% { opacity: 1; transform: translateY(0); }
          42%, ${t0}% { opacity: 0; transform: translateY(-16px); }
          ${(t0 + 5).toFixed(2)}%, 100% { opacity: 1; transform: translateY(0); }
        }
      `;
      blockIndex++;
    } else {
      for (let b = 0; b < count; b++) {
        const by = baseY - (b + 1) * blockH - b * gapY;
        const shadeIdx = Math.min(4, 2 + Math.floor((b / Math.max(1, count - 1)) * 2.4));
        towersSvg += `<rect class="anim-base blk-${blockIndex}" x="${bx}" y="${by}" width="${blockW}" height="${blockH}" rx="4" fill="${theme.squares[shadeIdx]}"/>`;
        const t0 = +(44 + colIdx * 2.8 + b * 1).toFixed(2);
        const t1 = +(t0 + 4.5).toFixed(2);
        css += `
          .blk-${blockIndex} { animation: drop-${blockIndex} 11s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
          @keyframes drop-${blockIndex} {
            0%, 37% { opacity: 1; transform: translateY(0); }
            42%, ${t0}% { opacity: 0; transform: translateY(-20px); }
            ${(t0 + 3).toFixed(2)}% { opacity: 1; transform: translateY(2px); }
            ${t1}%, 100% { opacity: 1; transform: translateY(0); }
          }
        `;
        blockIndex++;
      }
    }

    const topY = count === 0 ? baseY - blockH : baseY - count * pitchY + gapY;
    const valY = topY - 12;
    towersSvg +=
      `<text class="anim-base stat-val-${colIdx}" x="${cx}" y="${valY}" text-anchor="middle" font-size="16" font-weight="700" fill="${theme.text}">${item.val}</text>` +
      `<text x="${cx}" y="328" text-anchor="middle" font-size="12.5" font-weight="400" fill="${theme.muted}">${item.label}</text>`;

    const vt0 = +(47 + colIdx * 2.8).toFixed(2);
    css += `
      .stat-val-${colIdx} { animation: sval-${colIdx} 11s ease-out infinite; }
      @keyframes sval-${colIdx} {
        0%, 37% { opacity: 1; transform: translateY(0); }
        42%, ${vt0}% { opacity: 0; transform: translateY(-6px); }
        ${(vt0 + 4.5).toFixed(2)}%, 100% { opacity: 1; transform: translateY(0); }
      }
    `;
  });

  const badge = isSample ? sampleBadge(width, 40, theme) : '';
  const body =
    cardHeader(32, 40, 'stats', 'gh api user/stats', theme, badge) +
    `<line x1="40" y1="${baseY + 4}" x2="590" y2="${baseY + 4}" stroke="${theme.cardBorder}" stroke-width="1"/>` +
    towersSvg;

  return wrapSvg({ width, height, theme, body, css, textUsed });
}

function allocate100Squares(langs) {
  const top = langs.slice(0, 5);
  const used = top.reduce((s, l) => s + l.percent, 0);
  const items = [...top];
  if (langs.length > 5 && used < 99.5) {
    items.push({ name: 'Other', percent: Math.max(0, 100 - used) });
  }
  const sum = items.reduce((s, l) => s + l.percent, 0) || 1;
  const scaled = items.map((l, idx) => {
    const exact = (l.percent / sum) * 100;
    const floor = Math.floor(exact);
    return { ...l, idx, exact, count: floor, rem: exact - floor };
  });
  let remSum = 100 - scaled.reduce((s, l) => s + l.count, 0);
  const sortedByRem = [...scaled].sort((a, b) => b.rem - a.rem);
  for (let i = 0; i < remSum; i++) {
    sortedByRem[i % sortedByRem.length].count++;
  }
  return scaled.filter((l) => l.count > 0);
}

async function renderLanguages(languages, isSample, theme) {
  const width = 630;
  const height = 360;
  const allocated = allocate100Squares(languages);

  // Build 100 cells
  const cells = [];
  allocated.forEach((lang, idx) => {
    const color = theme.langShades[idx % theme.langShades.length];
    for (let k = 0; k < lang.count; k++) {
      cells.push(color);
    }
  });
  while (cells.length < 100) cells.push(theme.squares[0]);

  const gX0 = 36;
  const gY0 = 82;
  const sq = 20;
  const pitch = 24;
  const waves = 25;

  let gridSvg = '';
  for (let i = 0; i < 100; i++) {
    const row = Math.floor(i / 10);
    const col = i % 10;
    const x = gX0 + col * pitch;
    const y = gY0 + row * pitch;
    const w = Math.min(waves - 1, Math.floor((i / 100) * waves));
    gridSvg += `<rect class="anim-base pw-${w}" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="4" fill="${cells[i]}"/>`;
  }

  let legendSvg = '';
  let textUsed = 'languages 10x10 breakdown' + (isSample ? 'Sample data' : '');
  let css = buildPopWavesCss(waves, { prefix: 'pw', startPct: 44, spanPct: 18, durPct: 4.5 });

  allocated.forEach((lang, idx) => {
    const ly = 104 + idx * 42;
    const color = theme.langShades[idx % theme.langShades.length];
    const pctStr = `${lang.percent.toFixed(1)}%`;
    textUsed += lang.name + pctStr;
    legendSvg +=
      `<g class="anim-base leg-${idx}">` +
      `<rect x="310" y="${ly - 12}" width="14" height="14" rx="3.5" fill="${color}"/>` +
      `<text x="334" y="${ly}" font-size="14" font-weight="400" fill="${theme.text}">${escapeXml(lang.name)}</text>` +
      `<text x="594" y="${ly}" text-anchor="end" font-size="14" font-weight="700" fill="${theme.muted}">${pctStr}</text>` +
      `</g>`;
    const t0 = +(46 + idx * 2.8).toFixed(2);
    css += `
      .leg-${idx} { animation: leg-${idx} 11s ease-out infinite; }
      @keyframes leg-${idx} {
        0%, 37% { opacity: 1; transform: translateX(0); }
        42%, ${t0}% { opacity: 0; transform: translateX(8px); }
        ${(t0 + 4.5).toFixed(2)}%, 100% { opacity: 1; transform: translateX(0); }
      }
    `;
  });

  const badge = isSample ? sampleBadge(width, 40, theme) : '';
  const body = cardHeader(32, 40, 'languages', '10x10 breakdown', theme, badge) + gridSvg + legendSvg;
  return wrapSvg({ width, height, theme, body, css, textUsed });
}

function formatDateRange(start, end) {
  if (!start || !end) return '—';
  const fmt = (iso) => {
    const d = new Date(iso + 'T00:00:00Z');
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  };
  return start === end ? fmt(start) : `${fmt(start)} – ${fmt(end)}`;
}

async function renderStreak(calendar, isSample, theme) {
  const width = 1280;
  const height = 340;
  const weeks = (calendar.weeks || []).slice(-53);
  const allDays = weeks.flatMap((w) => w.contributionDays || []);
  const maxCount = Math.max(1, ...allDays.map((d) => d.contributionCount || 0));
  const longestDates = calendar.longestStreak?.dates || [];
  const longestMap = new Map(longestDates.map((d, i) => [d, i]));

  const gX0 = 36;
  const gY0 = 104;
  const sq = 13;
  const pitch = 16;
  const waves = 22;

  let textUsed = 'streak contributions --year Less More' + (isSample ? 'Sample data' : '');
  let monthsSvg = '';
  let lastMonth = '';
  let cellsSvg = '';
  let streakHighlightCss = '';

  weeks.forEach((week, wIdx) => {
    const wx = gX0 + wIdx * pitch;
    const firstDay = week.contributionDays?.[0];
    if (firstDay) {
      const m = new Date(firstDay.date + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
      if (m !== lastMonth && wIdx < 50) {
        monthsSvg += `<text x="${wx}" y="88" font-size="11.5" font-weight="400" fill="${theme.muted}">${m}</text>`;
        textUsed += m;
        lastMonth = m;
      }
    }
    const wave = Math.min(waves - 1, Math.floor((wIdx / Math.max(1, weeks.length - 1)) * waves));
    (week.contributionDays || []).forEach((day, dIdx) => {
      const cy = gY0 + dIdx * pitch;
      const cnt = day.contributionCount || 0;
      const lvl = cnt === 0 ? 0 : 1 + Math.min(3, Math.floor((cnt / maxCount) * 3.99));
      const streakOrder = longestMap.get(day.date);
      if (streakOrder !== undefined && longestDates.length > 0) {
        const cls = `st-day-${streakOrder}`;
        const tLight = +(56 + (streakOrder / Math.max(1, longestDates.length - 1)) * 9).toFixed(2);
        const fillBase = theme.squares[lvl];
        const fillHi = theme.accentBright;
        cellsSvg += `<rect class="anim-base ${cls}" x="${wx}" y="${cy}" width="${sq}" height="${sq}" rx="3" fill="${fillHi}"/>`;
        const wStart = +(43 + wave * 0.45).toFixed(2);
        streakHighlightCss += `
          .${cls} {
            transform-box: fill-box;
            transform-origin: center;
            animation: ${cls}-anim 11s ease-out infinite;
          }
          @keyframes ${cls}-anim {
            0%, 37% { opacity: 1; transform: scale(1); fill: ${fillHi}; }
            41%, ${wStart}% { opacity: 0; transform: scale(0.3); fill: ${fillBase}; }
            ${(wStart + 3.5).toFixed(2)}%, ${tLight}% { opacity: 1; transform: scale(1); fill: ${fillBase}; }
            ${(tLight + 2.5).toFixed(2)}% { opacity: 1; transform: scale(1.22); fill: ${theme.sweepHighlight}; }
            ${(tLight + 5).toFixed(2)}%, 100% { opacity: 1; transform: scale(1); fill: ${fillHi}; }
          }
        `;
      } else {
        cellsSvg += `<rect class="anim-base pw-${wave}" x="${wx}" y="${cy}" width="${sq}" height="${sq}" rx="3" fill="${theme.squares[lvl]}"/>`;
      }
    });
  });

  // Legend below grid
  const legY = 236;
  let legendSvg = `<text x="720" y="${legY + 11}" font-size="11.5" fill="${theme.muted}">Less</text>`;
  for (let i = 0; i < 5; i++) {
    legendSvg += `<rect x="${756 + i * 17}" y="${legY}" width="13" height="13" rx="3" fill="${theme.squares[i]}"/>`;
  }
  legendSvg += `<text x="846" y="${legY + 11}" font-size="11.5" fill="${theme.muted}">More</text>`;

  // Highlight explanation tag bottom-left under grid
  const spanLabel = formatDateRange(calendar.rangeStart, calendar.rangeEnd);
  textUsed += spanLabel;
  legendSvg += `<text x="36" y="${legY + 11}" font-size="12" fill="${theme.muted}">${escapeXml(spanLabel)}</text>`;

  const fmtDays = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;
  const metrics = [
    {
      label: 'Total Contributions',
      value: String(calendar.totalContributions ?? 0),
      sub: formatDateRange(calendar.rangeStart, calendar.rangeEnd),
    },
    {
      label: 'Current Streak',
      value: fmtDays(calendar.currentStreak?.length ?? 0),
      sub: calendar.currentStreak?.length
        ? formatDateRange(calendar.currentStreak.start, calendar.currentStreak.end)
        : 'No active streak today',
    },
    {
      label: 'Longest Streak',
      value: fmtDays(calendar.longestStreak?.length ?? 0),
      sub: calendar.longestStreak?.length
        ? formatDateRange(calendar.longestStreak.start, calendar.longestStreak.end)
        : 'No streak recorded yet',
    },
  ];

  let metricsSvg = '';
  let css =
    buildPopWavesCss(waves, { prefix: 'pw', startPct: 43, spanPct: 16, durPct: 4.5 }) +
    streakHighlightCss;

  metrics.forEach((m, i) => {
    const mx = 910;
    const my = 76 + i * 82;
    const mw = 334;
    const mh = 70;
    textUsed += m.label + m.value + m.sub;
    metricsSvg +=
      `<g class="anim-base met-${i}">` +
      `<rect x="${mx}" y="${my}" width="${mw}" height="${mh}" rx="10" fill="${theme.tileBg}" stroke="${theme.tileBorder}" stroke-width="1.2"/>` +
      `<text x="${mx + 18}" y="${my + 26}" font-size="12" font-weight="400" fill="${theme.muted}">${escapeXml(m.label)}</text>` +
      `<text x="${mx + 18}" y="${my + 52}" font-size="20" font-weight="700" fill="${theme.text}">${escapeXml(m.value)}</text>` +
      `<text x="${mx + mw - 16}" y="${my + 51}" text-anchor="end" font-size="11" font-weight="400" fill="${theme.muted}">${escapeXml(m.sub)}</text>` +
      `</g>`;
    const t0 = +(46 + i * 3.5).toFixed(2);
    css += `
      .met-${i} { animation: met-${i} 11s ease-out infinite; }
      @keyframes met-${i} {
        0%, 37% { opacity: 1; transform: translateX(0); }
        42%, ${t0}% { opacity: 0; transform: translateX(10px); }
        ${(t0 + 5).toFixed(2)}%, 100% { opacity: 1; transform: translateX(0); }
      }
    `;
  });

  const badge = isSample ? sampleBadge(width, 40, theme) : '';
  const body =
    cardHeader(36, 40, 'streak', 'contributions --year', theme, badge) +
    monthsSvg +
    cellsSvg +
    legendSvg +
    metricsSvg;

  return wrapSvg({ width, height, theme, body, css, textUsed });
}

async function renderProjectsHeader(theme) {
  const width = 1280;
  const height = 68;
  const sqCount = 12;
  let sqSvg = '';
  for (let i = 0; i < sqCount; i++) {
    const sx = 1244 - (sqCount - i) * 18;
    const shade = theme.squares[1 + (i % 4)];
    sqSvg += `<rect class="anim-base pw-${i}" x="${sx}" y="27" width="12" height="12" rx="3" fill="${shade}"/>`;
  }
  const css = buildPopWavesCss(sqCount, { prefix: 'pw', startPct: 44, spanPct: 16, durPct: 4.5 });
  const body = cardHeader(36, 39, 'projects', 'ls ~/focus', theme) + sqSvg;
  return wrapSvg({ width, height, theme, body, css, textUsed: 'projects ls ~/focus' });
}

async function renderProjectCard(project, idx, theme) {
  const width = 630;
  const height = 210;
  let textUsed = project.name + project.description + project.language + '↗';

  // 2x2 pixel emblem at top-left
  const emblem =
    `<rect class="anim-base pw-0" x="32" y="30" width="9" height="9" rx="2" fill="${theme.squares[2]}"/>` +
    `<rect class="anim-base pw-1" x="43" y="30" width="9" height="9" rx="2" fill="${theme.squares[4]}"/>` +
    `<rect class="anim-base pw-2" x="32" y="41" width="9" height="9" rx="2" fill="${theme.squares[3]}"/>` +
    `<rect class="anim-base pw-3" x="43" y="41" width="9" height="9" rx="2" fill="${theme.squares[1]}"/>`;

  const lines = wrapText(project.description, 49).slice(0, 2);
  const descSvg = lines
    .map((line, lIdx) => `<text x="32" y="${94 + lIdx * 24}" font-size="14" font-weight="400" fill="${theme.muted}">${escapeXml(line)}</text>`)
    .join('');

  // Bottom tags aligned right
  const tags = (project.tags || []).slice(0, 3);
  let cursorX = 598;
  let tagsSvg = '';
  for (let i = tags.length - 1; i >= 0; i--) {
    const tag = tags[i];
    textUsed += tag;
    const tw = Math.max(54, tag.length * 8 + 20);
    cursorX -= tw;
    const wIdx = Math.min(5, i + 2);
    tagsSvg +=
      `<g class="anim-base pw-${wIdx}">` +
      `<rect x="${cursorX}" y="156" width="${tw}" height="24" rx="6" fill="${theme.pillBg}" stroke="${theme.tileBorder}" stroke-width="1"/>` +
      `<text x="${cursorX + tw / 2}" y="172" text-anchor="middle" font-size="11.5" font-weight="400" fill="${theme.text}">${escapeXml(tag)}</text>` +
      `</g>`;
    cursorX -= 8;
  }

  const css =
    buildPopWavesCss(6, { prefix: 'pw', startPct: 44 + idx * 1.5, spanPct: 14, durPct: 4.5 }) +
    `
      .proj-title { animation: ptitle-${idx} 11s ease-out infinite; }
      @keyframes ptitle-${idx} {
        0%, 37% { opacity: 1; transform: translateX(0); }
        42%, ${(44 + idx * 1.5).toFixed(2)}% { opacity: 0; transform: translateX(-6px); }
        ${(49.5 + idx * 1.5).toFixed(2)}%, 100% { opacity: 1; transform: translateX(0); }
      }
    `;

  const body =
    emblem +
    `<text class="anim-base proj-title" x="64" y="45" font-size="17" font-weight="700" fill="${theme.text}">${escapeXml(project.name)}</text>` +
    `<text x="598" y="45" text-anchor="end" font-size="16" font-weight="700" fill="${theme.accentBright}">↗</text>` +
    descSvg +
    `<g>` +
    `<circle cx="38" cy="168" r="5.5" fill="${theme.accentBright}"/>` +
    `<text x="52" y="173" font-size="13.5" font-weight="700" fill="${theme.text}">${escapeXml(project.language)}</text>` +
    `</g>` +
    tagsSvg;

  return wrapSvg({ width, height, theme, body, css, textUsed });
}

async function renderLinkCard(link, idx, totalLinks, theme) {
  const width = totalLinks <= 2 ? 630 : 300;
  const height = 96;
  const isWide = width >= 500;
  let textUsed = link.label + (link.handle || '') + '↗';

  const iconBox =
    `<rect x="24" y="22" width="52" height="52" rx="10" fill="${theme.tileBg}" stroke="${theme.tileBorder}" stroke-width="1.2"/>` +
    getIconSvg(link.slug || link.label, theme, 36, 34, 28);

  const labelY = isWide ? 44 : 44;
  const subY = isWide ? 66 : 66;
  const handleText = link.handle || link.url;
  const maxHandle = isWide ? 36 : 16;
  const shownHandle = handleText.length > maxHandle ? handleText.slice(0, maxHandle - 1) + '…' : handleText;

  // Animated 4-square accent beside arrow
  let accSquares = '';
  const sqStart = width - 86;
  for (let i = 0; i < 4; i++) {
    accSquares += `<rect class="anim-base pw-${i}" x="${sqStart + i * 11}" y="44" width="8" height="8" rx="2" fill="${theme.squares[i + 1]}"/>`;
  }

  const css = buildPopWavesCss(4, { prefix: 'pw', startPct: 44 + idx * 2, spanPct: 14, durPct: 4.5 });
  const body =
    iconBox +
    `<text x="92" y="${labelY}" font-size="16" font-weight="700" fill="${theme.text}">${escapeXml(link.label)}</text>` +
    `<text x="92" y="${subY}" font-size="13" font-weight="400" fill="${theme.muted}">${escapeXml(shownHandle)}</text>` +
    accSquares +
    `<text x="${width - 26}" y="53" text-anchor="end" font-size="16" font-weight="700" fill="${theme.accentBright}">↗</text>`;

  return wrapSvg({ width, height, theme, body, css, textUsed });
}

async function renderFooter(theme) {
  const width = 1280;
  const height = 96;
  const cmd = 'git push origin main';
  const doneMsg = 'Everything up-to-date';
  const barCount = 28;
  const barX0 = 330;
  const pitch = 19;
  const sq = 14;
  let textUsed = '$' + cmd + doneMsg;

  let barSvg = '';
  for (let i = 0; i < barCount; i++) {
    const shade = theme.squares[1 + Math.min(3, Math.floor((i / (barCount - 1)) * 3.99))];
    barSvg += `<rect class="anim-base pw-${i}" x="${barX0 + i * pitch}" y="41" width="${sq}" height="${sq}" rx="3" fill="${shade}"/>`;
  }

  const css =
    buildPopWavesCss(barCount, { prefix: 'pw', startPct: 43, spanPct: 20, durPct: 3.5 }) +
    `
      .done-msg { animation: done-pop 11s ease-out infinite; }
      @keyframes done-pop {
        0%, 37% { opacity: 1; transform: translateX(0); }
        42%, 62% { opacity: 0; transform: translateX(8px); }
        67%, 100% { opacity: 1; transform: translateX(0); }
      }
    `;

  const body =
    `<text x="36" y="53" font-size="15" font-weight="700" fill="${theme.accentBright}">$</text>` +
    `<text x="54" y="53" font-size="15" font-weight="400" fill="${theme.text}">${cmd}</text>` +
    barSvg +
    `<g class="anim-base done-msg">` +
    `<rect x="1048" y="43" width="10" height="10" rx="2.4" fill="${theme.accentBright}"/>` +
    `<text x="1244" y="53" text-anchor="end" font-size="14.5" font-weight="700" fill="${theme.text}">${doneMsg}</text>` +
    `</g>`;

  return wrapSvg({ width, height, theme, body, css, textUsed });
}

function validateSvg(name, svg) {
  if (!svg.startsWith('<svg ') || !svg.trimEnd().endsWith('</svg>')) {
    throw new Error(`Invalid SVG root tags in ${name}`);
  }
  if (/\bNaN\b|\bundefined\b/.test(svg)) {
    throw new Error(`Found NaN or undefined in ${name}`);
  }
  const openCount = (svg.match(/<rect\b|<text\b|<g\b|<circle\b|<line\b|<path\b/g) || []).length;
  if (openCount === 0) {
    throw new Error(`Empty SVG content in ${name}`);
  }
}

function pictureTag({ darkFile, lightFile, alt, width, href }) {
  const pic =
    `<picture>\n` +
    `  <source media="(prefers-color-scheme: dark)" srcset="profile/cards/${darkFile}">\n` +
    `  <source media="(prefers-color-scheme: light)" srcset="profile/cards/${lightFile}">\n` +
    `  <img alt="${escapeXml(alt)}" src="profile/cards/${darkFile}" width="${width}">\n` +
    `</picture>`;
  if (href) {
    return `<a href="${escapeXml(href)}">${pic.replace(/\n\s*/g, '')}</a>`;
  }
  return pic;
}

function buildReadme(config) {
  const projects = (config.projects || []).slice(0, 4);
  const links = config.links || [];
  const linkWidth = links.length <= 2 ? '49%' : links.length === 3 ? '32%' : '23%';

  const projectRows = [];
  for (let i = 0; i < projects.length; i += 2) {
    const pair = projects.slice(i, i + 2).map((p, off) => {
      const idx = i + off + 1;
      return pictureTag({
        darkFile: `project-${idx}-dark.svg`,
        lightFile: `project-${idx}-light.svg`,
        alt: `${p.name} — ${p.description}`,
        width: '49%',
        href: p.url,
      });
    });
    projectRows.push(`<p align="center">\n${pair.join('\n')}\n</p>`);
  }

  const linkItems = links.map((l) =>
    pictureTag({
      darkFile: `link-${l.slug}-dark.svg`,
      lightFile: `link-${l.slug}-light.svg`,
      alt: `${l.label} — ${l.handle || l.url}`,
      width: linkWidth,
      href: l.url,
    })
  );

  return [
    `<p align="center">`,
    pictureTag({
      darkFile: 'header-dark.svg',
      lightFile: 'header-light.svg',
      alt: `${config.headerName || config.username} — ${config.role}`,
      width: '100%',
    }),
    `</p>`,
    ``,
    `<p align="center">`,
    pictureTag({
      darkFile: 'about-dark.svg',
      lightFile: 'about-light.svg',
      alt: 'About me git log graph',
      width: '100%',
    }),
    `</p>`,
    ``,
    `<p align="center">`,
    pictureTag({
      darkFile: 'stack-dark.svg',
      lightFile: 'stack-light.svg',
      alt: 'Tech stack and tools',
      width: '100%',
    }),
    `</p>`,
    ``,
    `<p align="center">`,
    pictureTag({
      darkFile: 'stats-dark.svg',
      lightFile: 'stats-light.svg',
      alt: 'GitHub activity stats',
      width: '49%',
    }),
    pictureTag({
      darkFile: 'languages-dark.svg',
      lightFile: 'languages-light.svg',
      alt: 'Language breakdown 10x10 square grid',
      width: '49%',
    }),
    `</p>`,
    ``,
    `<p align="center">`,
    pictureTag({
      darkFile: 'streak-dark.svg',
      lightFile: 'streak-light.svg',
      alt: 'GitHub contribution calendar and streak',
      width: '100%',
    }),
    `</p>`,
    ``,
    `<p align="center">`,
    pictureTag({
      darkFile: 'projects-header-dark.svg',
      lightFile: 'projects-header-light.svg',
      alt: 'Projects section header',
      width: '100%',
    }),
    `</p>`,
    ``,
    ...projectRows,
    ``,
    `<p align="center">`,
    ...linkItems,
    `</p>`,
    ``,
    `<p align="center">`,
    pictureTag({
      darkFile: 'footer-dark.svg',
      lightFile: 'footer-light.svg',
      alt: 'git push origin main — Everything up-to-date',
      width: '100%',
    }),
    `</p>`,
    ``,
  ].join('\n');
}

function buildPreviewHtml(config) {
  const projects = (config.projects || []).slice(0, 4);
  const links = config.links || [];
  const linkW = links.length <= 2 ? '49%' : links.length === 3 ? '32%' : '23%';

  const renderColumn = (mode) => `
    <div class="col ${mode}">
      <div class="badge">${mode.toUpperCase()} MODE</div>
      <div class="readme">
        <img src="cards/header-${mode}.svg" width="100%" />
        <img src="cards/about-${mode}.svg" width="100%" />
        <img src="cards/stack-${mode}.svg" width="100%" />
        <div class="pair">
          <img src="cards/stats-${mode}.svg" width="49%" />
          <img src="cards/languages-${mode}.svg" width="49%" />
        </div>
        <img src="cards/streak-${mode}.svg" width="100%" />
        <img src="cards/projects-header-${mode}.svg" width="100%" />
        <div class="pair">
          ${projects.slice(0, 2).map((_, i) => `<img src="cards/project-${i + 1}-${mode}.svg" width="49%" />`).join('')}
        </div>
        <div class="pair">
          ${projects.slice(2, 4).map((_, i) => `<img src="cards/project-${i + 3}-${mode}.svg" width="49%" />`).join('')}
        </div>
        <div class="pair">
          ${links.map((l) => `<img src="cards/link-${l.slug}-${mode}.svg" width="${linkW}" />`).join('')}
        </div>
        <img src="cards/footer-${mode}.svg" width="100%" />
      </div>
    </div>
  `;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeXml(config.username)} Profile Preview</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font-family: system-ui, sans-serif; display: grid; grid-template-columns: 1fr 1fr; min-height: 100vh; }
  .col { padding: 28px 24px; }
  .col.dark { background: #0d1117; color: #f0f6fc; }
  .col.light { background: #ffffff; color: #1f2328; border-left: 1px solid #d0d7de; }
  .badge { font-size: 12px; font-weight: 700; letter-spacing: 0.08em; margin-bottom: 14px; opacity: 0.7; }
  .readme { max-width: 896px; margin: 0 auto; display: flex; flex-direction: column; gap: 10px; }
  .pair { display: flex; justify-content: space-between; gap: 2%; }
  img { display: block; border-radius: 10px; }
  @media (max-width: 1100px) { body { grid-template-columns: 1fr; } }
</style>
</head>
<body>
  ${renderColumn('dark')}
  ${renderColumn('light')}
</body>
</html>
`;
}

async function main() {
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  let fetched = null;
  try {
    fetched = JSON.parse(await fs.readFile(DATA_PATH, 'utf8'));
  } catch {
    fetched = null;
  }

  const hasStats = Boolean(fetched?.stats);
  const stats = hasStats
    ? fetched.stats
    : { commits: 148, prs: 18, issues: 9, stars: 24, repos: 8 };

  const hasLangs = Array.isArray(fetched?.languages) && fetched.languages.length > 0;
  const languages = hasLangs
    ? fetched.languages
    : [
        { name: 'TypeScript', percent: 38.0 },
        { name: 'Rust', percent: 34.0 },
        { name: 'Python', percent: 22.0 },
        { name: 'C++', percent: 6.0 },
      ];

  const hasCalendar = Array.isArray(fetched?.calendar?.weeks) && fetched.calendar.weeks.length > 0;
  const calendar = hasCalendar ? fetched.calendar : buildSampleCalendar();

  const portraitGrid = await loadPortraitGrid(config.avatar || 'profile/avatar.jpg');
  await fs.mkdir(CARDS_DIR, { recursive: true });

  const outputs = [];
  for (const themeName of ['dark', 'light']) {
    const theme = THEMES[themeName];
    outputs.push([`header-${themeName}.svg`, await renderHeader(config, portraitGrid, theme)]);
    outputs.push([`about-${themeName}.svg`, await renderAbout(config, theme)]);
    outputs.push([`stack-${themeName}.svg`, await renderStack(config, theme)]);
    outputs.push([`stats-${themeName}.svg`, await renderStats(stats, !hasStats, theme)]);
    outputs.push([`languages-${themeName}.svg`, await renderLanguages(languages, !hasLangs, theme)]);
    outputs.push([`streak-${themeName}.svg`, await renderStreak(calendar, !hasCalendar, theme)]);
    outputs.push([`projects-header-${themeName}.svg`, await renderProjectsHeader(theme)]);

    const projects = (config.projects || []).slice(0, 4);
    for (let i = 0; i < projects.length; i++) {
      outputs.push([`project-${i + 1}-${themeName}.svg`, await renderProjectCard(projects[i], i, theme)]);
    }

    const links = config.links || [];
    for (let i = 0; i < links.length; i++) {
      outputs.push([`link-${links[i].slug}-${themeName}.svg`, await renderLinkCard(links[i], i, links.length, theme)]);
    }

    outputs.push([`footer-${themeName}.svg`, await renderFooter(theme)]);
  }

  for (const [fileName, svg] of outputs) {
    validateSvg(fileName, svg);
    await fs.writeFile(path.join(CARDS_DIR, fileName), svg, 'utf8');
  }

  await fs.writeFile(README_PATH, buildReadme(config), 'utf8');
  await fs.writeFile(PREVIEW_PATH, buildPreviewHtml(config), 'utf8');

  console.log(`Rendered and validated ${outputs.length} SVG cards -> profile/cards/`);
  console.log(`Updated README.md and profile/preview.html (stats=${hasStats ? 'live' : 'sample'}, langs=${hasLangs ? 'live' : 'sample'}, streak=${hasCalendar ? 'live' : 'sample'})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
