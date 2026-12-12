// Level maps as ASCII grids (one char = one 32x32 tile). Easy for humans and AIs to read,
// and the future map editor (Mission 3) will read/write this same format.
//
// Legend
//   .  empty            #  solid ground          =  one-way platform (jump up through it)
//   P  player start     T  treasure (level 1 must have exactly 8)
//   F  flying enemy     W  walking enemy         ^  spikes (hazard)
//   C  checkpoint       H  health pickup         D  exit door (needs the key; reaching it = stage clear)
//   R B Y  反應物 (red / blue / yellow trigger, D-046): does nothing by itself; rule cards react when something touches it

import { t } from './i18n.js';

export const TILE = 32;

// The workshop stage (single level, D-020): collect 8 treasures -> key -> exit door. 80 x 17 tiles.
const LEVEL1 = [
  '................................................................................',
  '................................................................................',
  '................................................................................',
  '................................................................................',
  '................................................................................',
  '...........................................T..F.................................',
  '.........................................====...................................',
  '............................................................F...................',
  '.................T...................................................T..........',
  '...............=====......F............====........................====.........',
  '................................................................................',
  '............T........T..............T............H..............................',
  '..........=====..........====.....=====.........====............====............',
  '................................................................................',
  '..P.....T.....W...............C..W.^^^..............W...C.T...........W.^^...D..',
  '####################...######################...##############..################',
  '####################...######################...##############..################',
];

// Default map. The student's edited map lives in state.design.levels[1] (same format).
// (Kept as an object keyed by level number so a second level could be added later.)
export const DEFAULT_LEVELS = { 1: LEVEL1 };

export const LEVEL_NAMES = { 1: t('測試關卡 STAGE-01') };

// Skeleton objects: can be moved in the editor but never deleted or painted over.
export const SKELETON = new Set(['P', 'D']);

/** Mutates rows (array of strings) in place. */
export function setCell(rows, col, row, ch) {
  const r = rows[row];
  rows[row] = r.slice(0, col) + ch + r.slice(col + 1);
}

export function countChar(rows, ch) {
  let n = 0;
  for (const r of rows) for (const c of r) if (c === ch) n += 1;
  return n;
}

export function findChar(rows, ch) {
  for (let row = 0; row < rows.length; row++) {
    const col = rows[row].indexOf(ch);
    if (col >= 0) return { col, row };
  }
  return null;
}

/** Parse an ASCII level into tiles + object spawn list. */
export function parseLevel(rows) {
  const height = rows.length;
  const width = Math.max(...rows.map((r) => r.length));
  const grid = rows.map((r) => r.padEnd(width, '.').split(''));
  const objects = [];
  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      const ch = grid[row][col];
      if (ch !== '.' && ch !== '#' && ch !== '=') objects.push({ ch, col, row });
    }
  }
  const tileAt = (col, row) => (row < 0 || row >= height || col < 0 || col >= width ? '.' : grid[row][col]);
  return {
    width,
    height,
    grid,
    objects,
    tileAt,
    isSolid: (col, row) => {
      const t = tileAt(col, row);
      return t === '#' || t === '=';
    },
  };
}
