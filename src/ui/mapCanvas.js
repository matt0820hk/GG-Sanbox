// Mini map of a stage with playtest evidence (routes, stops, deaths), drawn on an HTML canvas in the overlay.
// One renderer for the result screen (one run, replayable) and the version comparison (many runs, changed cells).
// Canvas pixels are 2× the overlay's game pixels so lines stay crisp when the overlay is scaled up.

import { TILE, parseLevel } from '../levels.js';
import { routeSegments, findStops } from '../route.js';

export const LIFE_COLORS = ['#4fd1c5', '#b48cff', '#ff9f43', '#7ee081', '#ff6fb5']; // one per life, cycling
const DPR = 2;

/** Create a canvas sized for the stage at `scale` game pixels per tile. */
export function createMapCanvas(rows, scale, className = 'map-canvas') {
  const lvl = parseLevel(rows);
  const c = document.createElement('canvas');
  c.width = lvl.width * scale * DPR;
  c.height = lvl.height * scale * DPR;
  c.style.width = `${lvl.width * scale}px`;
  c.style.height = `${lvl.height * scale}px`;
  c.className = className;
  return c;
}

/** Route evidence of one session, prepared once (segments with points, deaths, stops). */
export function runData(session) {
  const segments = routeSegments(session).filter((s) => s.points.length > 0);
  return {
    segments,
    deaths: (session.events || []).filter((e) => e.type === 'death'),
    stops: segments.flatMap((s) => findStops(s.points)),
    endT: Math.max(0, ...segments.map((s) => s.points[s.points.length - 1][0])),
  };
}

/**
 * Draw the stage and the evidence.
 * runs:      [runData + { color? }] — color = one colour for the whole run; otherwise one colour per life.
 * tMax:      draw only what happened up to this time (replay); a dot marks the player's position.
 * highlight: [{col,row}] cells outlined (what changed between versions).
 */
export function drawMap(canvas, { rows, scale, runs = [], tMax = Infinity, highlight = [], lineWidth = 2, lineAlpha = 0.9 }) {
  const lvl = parseLevel(rows);
  const W = lvl.width * scale;
  const H = lvl.height * scale;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const toMap = (px, py) => [(px / TILE) * scale, (Math.min(Math.max(py, 0), lvl.height * TILE - 4) / TILE) * scale];

  // stage
  ctx.fillStyle = '#121826';
  ctx.fillRect(0, 0, W, H);
  for (let r = 0; r < lvl.height; r++) {
    for (let c = 0; c < lvl.width; c++) {
      const t = lvl.grid[r][c];
      const X = c * scale;
      const Y = r * scale;
      if (t === '#') (ctx.fillStyle = '#3b4560'), ctx.fillRect(X, Y, scale, scale);
      else if (t === '=') (ctx.fillStyle = '#6b7894'), ctx.fillRect(X, Y, scale, Math.max(2, scale / 3));
      else if (t === '^') (ctx.fillStyle = '#f2c14e'), ctx.fillRect(X, Y + scale / 2, scale, scale / 2);
      else if (t === 'T') (ctx.fillStyle = '#f2c14e'), ctx.fillRect(X + 2, Y + 2, scale - 4, scale - 4);
      else if (t === 'D') (ctx.fillStyle = '#3ccf91'), ctx.fillRect(X, Y - scale, scale, scale * 2);
    }
  }
  ctx.strokeStyle = '#26324a';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, W - 1, H - 1);

  // changed cells
  ctx.strokeStyle = '#ffb86b';
  ctx.lineWidth = 1.5;
  for (const p of highlight) ctx.strokeRect(p.col * scale - 1, p.row * scale - 1, scale + 2, scale + 2);

  // routes
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const heads = [];
  for (const run of runs) {
    run.segments.forEach((seg, i) => {
      const pts = seg.points;
      if (pts[0][0] > tMax) return;
      const color = run.color || LIFE_COLORS[i % LIFE_COLORS.length];
      ctx.globalAlpha = lineAlpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.beginPath();
      const [sx, sy] = toMap(pts[0][1], pts[0][2]);
      ctx.moveTo(sx, sy);
      let k = 1;
      for (; k < pts.length && pts[k][0] <= tMax; k++) ctx.lineTo(...toMap(pts[k][1], pts[k][2]));
      if (k < pts.length) {
        // replay in progress inside this segment: interpolate to the current time
        const a = pts[k - 1];
        const b = pts[k];
        const f = (tMax - a[0]) / Math.max(0.001, b[0] - a[0]);
        const head = toMap(a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f);
        ctx.lineTo(...head);
        heads.push([...head, color]);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(1.5, scale * 0.25), 0, Math.PI * 2); // where this life started
      ctx.fill();
    });
  }

  // stops and deaths
  ctx.globalAlpha = 1;
  for (const run of runs) {
    ctx.strokeStyle = 'rgba(232, 237, 245, 0.85)';
    ctx.lineWidth = 1.5;
    for (const st of run.stops) {
      if (st.until > tMax) continue;
      const [cx, cy] = toMap(st.x, st.y);
      ctx.beginPath();
      ctx.arc(cx, cy, scale * (0.4 + Math.min(st.seconds, 10) * 0.06), 0, Math.PI * 2);
      ctx.stroke();
    }
    const d = Math.max(5, scale * 0.8);
    for (const e of run.deaths) {
      if (e.t > tMax) continue;
      const [cx, cy] = toMap(e.x, e.y);
      ctx.fillStyle = '#ff4d4f';
      ctx.fillRect(cx - d / 2, cy - d / 2, d, d);
      ctx.strokeStyle = '#0b0e15';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cx - d / 2, cy - d / 2, d, d);
    }
  }
  for (const [hx, hy, color] of heads) {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(hx, hy, Math.max(3, scale * 0.4), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}
