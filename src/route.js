// Route analysis for one playtest session (v0.7).
// session.route = { interval, segments: [ { from, end, points: [[t, x, y], ...] } ], truncated }
// One segment per life: it starts at the level start or a respawn and ends at a death or the end of the run.
// Points are world pixels (player centre); column = floor(x / TILE), the same numbering as the column ruler.

import { TILE } from './levels.js';

export const STOP_SECONDS = 2; // standing (almost) still this long counts as a "stop" (hesitation evidence)
const STOP_RADIUS = 16; // px: half a tile

export function routeSegments(session) {
  return (session && session.route && session.route.segments) || [];
}

/** Places where the player stayed within STOP_RADIUS for STOP_SECONDS or more. */
export function findStops(points) {
  const stops = [];
  let i = 0;
  while (i < points.length) {
    const [t0, x0, y0] = points[i];
    let j = i;
    let sx = 0;
    let sy = 0;
    while (j < points.length && Math.hypot(points[j][1] - x0, points[j][2] - y0) <= STOP_RADIUS) {
      sx += points[j][1];
      sy += points[j][2];
      j += 1;
    }
    const n = j - i;
    const dur = points[j - 1][0] - t0;
    if (dur >= STOP_SECONDS) {
      stops.push({ t: t0, until: points[j - 1][0], seconds: +dur.toFixed(1), x: Math.round(sx / n), y: Math.round(sy / n) });
      i = j;
    } else {
      i += 1;
    }
  }
  return stops;
}

/** furthestCol / highestRow (row 0 = top) reached by the player, and all stops. Nulls if no route was recorded. */
export function routeStats(session) {
  let furthestCol = null;
  let highestRow = null;
  const stops = [];
  for (const seg of routeSegments(session)) {
    for (const [, x, y] of seg.points) {
      const col = Math.floor(x / TILE);
      const row = Math.max(0, Math.floor(y / TILE));
      if (furthestCol === null || col > furthestCol) furthestCol = col;
      if (highestRow === null || row < highestRow) highestRow = row;
    }
    stops.push(...findStops(seg.points));
  }
  return { furthestCol, highestRow, stops };
}
