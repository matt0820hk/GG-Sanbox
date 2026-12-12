// Mini maps of a 魔塔 (D-035) on an HTML canvas: every floor side by side, with optional playtest evidence
// (route per floor, stops, places where the hero could not win a fight) and highlighted cells (version changes).
// Used by the 作品平台 cards, the result screen and the version comparison. Canvas pixels are 2× game pixels.

import { SIZE, isMonsterChar, monsterOf } from './design.js';
import { findStops } from '../route.js';
import { drawPin } from '../ui/mapCanvas.js';
import { t } from '../i18n.js';

const DPR = 2;
const TILE = 32; // world pixels per cell in the play scene (route points)
const LABEL_H = 14;

const FILL = {
  '#': '#3b4560',
  P: '#4fd1c5',
  X: '#3ccf91',
  '>': '#e8edf5',
  '<': '#f28c28',
  Y: '#f2c14e',
  B: '#4c8dff',
  R: '#e5484d',
};
const DOT = { y: '#f2c14e', b: '#4c8dff', r: '#e5484d', A: '#e5484d', D: '#4c8dff', H: '#ff8fb1', J: '#3ccf91', V: '#9d7cf6', G: '#8b96a8', M: '#ff4d4f' };
/** Dot colour of a cell: a monster in its own colour (the dark grey shows lighter), other objects fixed. */
function dotColor(config, ch) {
  const m = monsterOf(config, ch);
  if (m) return m.color === '#3b4560' ? '#8b96a8' : m.color;
  return DOT[ch] || (isMonsterChar(ch) ? '#ff8fb1' : null);
}

/** Layout: floors left to right, `perRow` per row, each SIZE × scale plus a "1F" label above. */
export function towerLayout(count, { scale, perRow = 5, gap = 6, labels = true }) {
  const fw = SIZE * scale;
  const lh = labels ? LABEL_H : 0;
  const cols = Math.min(count, perRow);
  const rows = Math.ceil(count / perRow);
  const origin = (i) => ({ x: (i % perRow) * (fw + gap), y: Math.floor(i / perRow) * (fw + lh + gap) + lh });
  return { fw, lh, width: cols * fw + (cols - 1) * gap, height: rows * (fw + lh) + (rows - 1) * gap, origin };
}

export function createTowerCanvas(levels, opts, className = 'tower-map') {
  const n = Math.min(Object.keys(levels).length, opts.maxFloors || Infinity);
  const L = towerLayout(n, opts);
  const c = document.createElement('canvas');
  c.width = L.width * DPR;
  c.height = L.height * DPR;
  c.style.width = `${L.width}px`;
  c.style.height = `${L.height}px`;
  c.className = className;
  return c;
}

/**
 * Route evidence of one 魔塔 session: segments (each has .floor), stops, refused fights.
 * Same idea as runData() in src/ui/mapCanvas.js.
 */
export function towerRunData(session) {
  const segments = ((session.route && session.route.segments) || []).filter((s) => s.points.length > 0);
  return {
    segments,
    stops: segments.flatMap((s) => findStops(s.points).map((p) => ({ ...p, floor: s.floor || 1 }))),
    refused: (session.events || []).filter((e) => e.type === 'fight_refused'),
    fights: (session.events || []).filter((e) => e.type === 'fight'),
    // where the player pointed on the result screen (D-045): [{ floor, col, row }]
    spots: (Array.isArray(session.feelSpots) ? session.feelSpots : []).filter((p) => p && Number.isInteger(p.floor) && Number.isInteger(p.col) && Number.isInteger(p.row)).slice(0, 3),
    endT: Math.max(0, ...segments.map((s) => s.points[s.points.length - 1][0])),
  };
}

/**
 * Draw the floors and the evidence.
 * runs: [towerRunData + { color? }]; tMax: replay time; highlight: [{ floor, col, row }];
 * maxFloors: draw only the first n floors (a "+n" label tells how many more).
 */
export function drawTower(canvas, { levels, config = null, scale, perRow = 5, gap = 6, labels = true, maxFloors = Infinity, runs = [], tMax = Infinity, highlight = [], lineWidth = 2, lineAlpha = 0.9 }) {
  const total = Object.keys(levels).length;
  const n = Math.min(total, maxFloors);
  const L = towerLayout(n, { scale, perRow, gap, labels });
  const ctx = canvas.getContext('2d');
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, L.width, L.height);
  for (let i = 0; i < n; i++) {
    const f = i + 1;
    const o = L.origin(i);
    const rows = levels[f];
    ctx.fillStyle = '#161d2b';
    ctx.fillRect(o.x, o.y, L.fw, L.fw);
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const ch = rows[r][c];
        const x = o.x + c * scale;
        const y = o.y + r * scale;
        if (FILL[ch]) {
          ctx.fillStyle = FILL[ch];
          if (ch === '#') ctx.fillRect(x, y, scale, scale);
          else if (ch === 'Y' || ch === 'B' || ch === 'R') ctx.fillRect(x + scale * 0.1, y, scale * 0.8, scale);
          else ctx.fillRect(x + scale * 0.2, y + scale * 0.2, scale * 0.6, scale * 0.6);
        } else if (dotColor(config, ch)) {
          ctx.fillStyle = dotColor(config, ch);
          ctx.beginPath();
          ctx.arc(x + scale / 2, y + scale / 2, scale * (isMonsterChar(ch) ? 0.38 : 0.24), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    if (labels) {
      ctx.fillStyle = '#8b96a8';
      ctx.font = '11px "Noto Sans TC","Microsoft JhengHei",sans-serif';
      ctx.textBaseline = 'bottom';
      const more = i === n - 1 && total > n ? t('　+{0} 層', total - n) : '';
      ctx.fillText(`${f}F${more}`, o.x, o.y - 2);
    }
  }
  const cell = (floor, col, row) => {
    const i = floor - 1;
    if (i < 0 || i >= n) return null;
    const o = L.origin(i);
    return { x: o.x + (col + 0.5) * scale, y: o.y + (row + 0.5) * scale };
  };
  const toMap = (floor, px, py) => cell(floor, px / TILE - 0.5, py / TILE - 0.5);

  // routes
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const run of runs) {
    ctx.globalAlpha = lineAlpha;
    ctx.strokeStyle = run.color || '#4fd1c5';
    ctx.lineWidth = lineWidth;
    for (const seg of run.segments) {
      const pts = seg.points.filter((p) => p[0] <= tMax);
      if (!pts.length) continue;
      ctx.beginPath();
      pts.forEach(([, x, y], k) => {
        const m = toMap(seg.floor || 1, x, y);
        if (!m) return;
        if (k === 0) ctx.moveTo(m.x, m.y);
        else ctx.lineTo(m.x, m.y);
      });
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // stops: hollow circles
    ctx.strokeStyle = '#e8edf5';
    ctx.lineWidth = 1.5;
    for (const s of run.stops) {
      if (s.t > tMax) continue;
      const m = toMap(s.floor, s.x, s.y);
      if (!m) continue;
      ctx.beginPath();
      ctx.arc(m.x, m.y, Math.max(3, scale * 0.42), 0, Math.PI * 2);
      ctx.stroke();
    }
    // could not win: red cross on the monster
    ctx.strokeStyle = '#ff4d4f';
    ctx.lineWidth = 2;
    for (const e of run.refused) {
      if (e.t > tMax) continue;
      const m = cell(e.floor, e.col, e.row);
      if (!m) continue;
      const d = Math.max(2.5, scale * 0.32);
      ctx.beginPath();
      ctx.moveTo(m.x - d, m.y - d);
      ctx.lineTo(m.x + d, m.y + d);
      ctx.moveTo(m.x + d, m.y - d);
      ctx.lineTo(m.x - d, m.y + d);
      ctx.stroke();
    }
    // replay: the hero's position at tMax
    if (tMax !== Infinity) {
      let last = null;
      for (const seg of run.segments) for (const p of seg.points) if (p[0] <= tMax && (!last || p[0] >= last.p[0])) last = { p, floor: seg.floor || 1 };
      if (last) {
        const m = toMap(last.floor, last.p[1], last.p[2]);
        if (m) {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(m.x, m.y, Math.max(3, scale * 0.3), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
  // where players pointed (D-045)
  for (const run of runs) {
    for (const p of run.spots || []) {
      const m = cell(p.floor, p.col, p.row);
      if (m) drawPin(ctx, m.x, m.y, Math.max(10, scale * 1.1), run.color || '#ffffff');
    }
  }
  // changed cells
  ctx.strokeStyle = '#ffb86b';
  ctx.lineWidth = 2;
  for (const h of highlight) {
    const m = cell(h.floor, h.col, h.row);
    if (m) ctx.strokeRect(m.x - scale / 2 + 1, m.y - scale / 2 + 1, scale - 2, scale - 2);
  }
}
