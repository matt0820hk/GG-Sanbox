// 魔塔 Maker (D-035): the second game mode. A top-view tower of up to 10 floors, 11 × 11 cells each.
// The hero has HP / ATK / DEF; monsters block the way; three colours of doors need keys of the same colour.
//
// tower design = { version, config, levels: { 1: rows[11], 2: rows[11], ... }, lastPlayed, savedAt }
//   (same shape as the platform design, so versions, snapshots and telemetry work the same way; no rules)
// The designer's nickname is shared with the platform design (state.design.designerId).
// Saved in localStorage 'ggedu.tower'; in cloud mode it travels inside the student's draft row (design.tower).

import { clone, getPath, setPath } from '../config.js';

export const SIZE = 11;
export const MAX_FLOORS = 10;
const TOWER_KEY = 'ggedu.tower';

/**
 * Map legend (one character per cell):
 *   . floor   # wall   P start (the hero; one in the tower)   X exit (one)
 *   > stairs up   < stairs down (at most one of each per floor; going up arrives on the next floor's <)
 *   y b r keys (yellow / blue / red)   Y B R doors (same colours; one key opens one door)
 *   A red gem (ATK+)   D blue gem (DEF+)   H potion (HP+)
 *   J jelly   V bat   G golem   M demon lord (boss; one)
 */
export const NAMES = {
  '.': '地板',
  '#': '牆',
  P: '起點',
  X: '出口',
  '>': '上樓梯',
  '<': '下樓梯',
  y: '黃鑰匙',
  b: '藍鑰匙',
  r: '紅鑰匙',
  Y: '黃門',
  B: '藍門',
  R: '紅門',
  A: '紅寶石',
  D: '藍寶石',
  H: '血瓶',
  J: '果凍怪',
  V: '蝙蝠',
  G: '石像兵',
  M: '魔王',
};

export const MONSTERS = { J: 'jelly', V: 'bat', G: 'golem', M: 'boss' }; // char → config group
export const MONSTER_CHARS = new Set(Object.keys(MONSTERS));
export const DOORS = { Y: 'y', B: 'b', R: 'r' }; // door → key
export const KEYS = new Set(['y', 'b', 'r']);
export const COLOR_NAME = { y: '黃', b: '藍', r: '紅' };
export const ITEMS = { A: 'atk', D: 'def', H: 'hp' }; // gem / potion → item.<stat>
export const ONE_PER_TOWER = new Set(['P', 'X', 'M']);
export const ONE_PER_FLOOR = new Set(['>', '<']);
export const OBJECT_CHARS = new Set(['P', 'X', '>', '<', 'y', 'b', 'r', 'Y', 'B', 'R', 'A', 'D', 'H', 'J', 'V', 'G', 'M']);

/** Everything the student can set by clicking (bubbles in src/tower/ui.js). */
export const DEFAULT_TOWER_CONFIG = {
  hero: { hp: 1000, atk: 10, def: 10 },
  jelly: { hp: 50, atk: 20, def: 1 },
  bat: { hp: 60, atk: 30, def: 3 },
  golem: { hp: 100, atk: 40, def: 12 },
  boss: { hp: 300, atk: 60, def: 15 },
  item: { atk: 3, def: 3, hp: 200 }, // red gem ATK +, blue gem DEF +, potion HP +
  game: { goal: 'exit', predict: true }, // goal: 'exit' | 'boss'; predict: show each monster's damage on the map
};

// An original two-floor example (not taken from any existing 魔塔). Clearable without fighting the golem:
// the blue key behind the yellow door on 2F opens the blue door to the exit.
const FLOOR_1 = [
  '###########',
  '#P..#y..A.#',
  '#.#.#.###.#',
  '#.#.J.#H..#',
  '#.#####.###',
  '#...V...#.#',
  '###.###.#.#',
  '#y..#D#.Y.#',
  '#.#.#.#.#.#',
  '#.#...#.#>#',
  '###########',
];
const FLOOR_2 = [
  '###########',
  '#X..#.....#',
  '#...G.###.#',
  '###B#.#H..#',
  '#.....#.###',
  '#.###.#...#',
  '#.#b..Y.#.#',
  '#.#####.#.#',
  '#A..J...#.#',
  '###.#####<#',
  '###########',
];
export const DEFAULT_TOWER_LEVELS = { 1: FLOOR_1, 2: FLOOR_2 };

export const emptyFloor = () =>
  Array.from({ length: SIZE }, (_, r) => (r === 0 || r === SIZE - 1 ? '#'.repeat(SIZE) : `#${'.'.repeat(SIZE - 2)}#`));

export function defaultTower() {
  return { version: 1, config: clone(DEFAULT_TOWER_CONFIG), levels: clone(DEFAULT_TOWER_LEVELS), lastPlayed: null, savedAt: null };
}

/** Number of floors (levels are keyed 1..n without gaps). */
export const floorCount = (t) => Object.keys(t.levels).length;

function validFloors(levels) {
  if (!levels || typeof levels !== 'object') return false;
  const keys = Object.keys(levels);
  if (!keys.length || keys.length > MAX_FLOORS) return false;
  for (let i = 1; i <= keys.length; i++) {
    const rows = levels[i];
    if (!Array.isArray(rows) || rows.length !== SIZE) return false;
    if (rows.some((row) => typeof row !== 'string' || row.length !== SIZE || /[^.#PX><ybrYBRADHJVGM]/.test(row))) return false;
  }
  return true;
}

/** Numbers only, clamped to the allowed range of each setting; unknown keys dropped. */
function cleanConfig(saved) {
  const out = clone(DEFAULT_TOWER_CONFIG);
  if (!saved || typeof saved !== 'object') return out;
  for (const [group, vars] of Object.entries(DEFAULT_TOWER_CONFIG)) {
    for (const k of Object.keys(vars)) {
      const key = `${group}.${k}`;
      const v = getPath(saved, key);
      if (v === undefined) continue;
      const lim = LIMITS[key];
      if (lim && typeof v === 'number' && Number.isFinite(v)) setPath(out, key, Math.min(lim[1], Math.max(lim[0], Math.round(v))));
      else if (key === 'game.goal' && (v === 'exit' || v === 'boss')) setPath(out, key, v);
      else if (key === 'game.predict' && typeof v === 'boolean') setPath(out, key, v);
    }
  }
  return out;
}

/** [min, max] of every number setting. ATK / DEF may be 0; HP at least 1. */
export const LIMITS = {
  'hero.hp': [1, 99999],
  'hero.atk': [0, 9999],
  'hero.def': [0, 9999],
  'item.atk': [0, 999],
  'item.def': [0, 999],
  'item.hp': [0, 99999],
};
for (const m of ['jelly', 'bat', 'golem', 'boss']) {
  LIMITS[`${m}.hp`] = [1, 99999];
  LIMITS[`${m}.atk`] = [0, 9999];
  LIMITS[`${m}.def`] = [0, 9999];
}

/** Any saved tower (this browser, a cloud draft, a published entry) → a valid tower; null if it is not one. */
export function normalizeTower(s) {
  if (!s || !s.config) return null;
  return {
    version: s.version || 1,
    config: cleanConfig(s.config),
    levels: validFloors(s.levels) ? clone(s.levels) : clone(DEFAULT_TOWER_LEVELS),
    lastPlayed: s.lastPlayed ?? null,
    savedAt: s.savedAt || null,
  };
}

export function loadTower() {
  try {
    const t = normalizeTower(JSON.parse(localStorage.getItem(TOWER_KEY)));
    if (t) return t;
  } catch {
    // ignore corrupt storage and fall back to the example
  }
  return defaultTower();
}

// Called after every save (cloud mode: src/platform/store.js keeps it in the student's draft).
let saveHook = null;
export function onTowerSaved(fn) {
  saveHook = fn;
}

export function saveTower(t) {
  t.savedAt = new Date().toISOString();
  localStorage.setItem(TOWER_KEY, JSON.stringify(t));
  if (saveHook) saveHook(t);
}

/** The part of a tower that is shared / published / stored in sessions. */
export const towerPayload = (t) => ({ gameMode: 'tower', config: clone(t.config), levels: clone(t.levels) });

// ---------- combat (shared by the play scene, the editor's damage preview and the result screen) ----------

/**
 * The hero attacks first; hits alternate quickly.
 *   hero damage per hit    = hero ATK − monster DEF   (0 or less: the hero cannot hurt it)
 *   monster damage per hit = max(0, monster ATK − hero DEF)
 *   rounds = ceil(monster HP / hero damage per hit); HP lost = (rounds − 1) × monster damage per hit
 * Returns { canHurt, rounds, heroHit, monsterHit, loss, win } — win = the hero survives (loss < hero HP).
 */
export function fight(hero, mon) {
  const heroHit = hero.atk - mon.def;
  const monsterHit = Math.max(0, mon.atk - hero.def);
  if (heroHit <= 0) return { canHurt: false, rounds: Infinity, heroHit: 0, monsterHit, loss: Infinity, win: false };
  const rounds = Math.ceil(mon.hp / heroHit);
  const loss = (rounds - 1) * monsterHit;
  return { canHurt: true, rounds, heroHit, monsterHit, loss, win: loss < hero.hp };
}

/** Cells of one character on one floor. */
export function findAll(rows, ch) {
  const out = [];
  rows.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) if (row[c] === ch) out.push({ col: c, row: r });
  });
  return out;
}

/** First cell of `ch` anywhere in the tower: { floor, col, row } or null. */
export function findInTower(levels, ch) {
  for (let f = 1; levels[f]; f++) {
    const cells = findAll(levels[f], ch);
    if (cells.length) return { floor: f, ...cells[0] };
  }
  return null;
}

/**
 * Can the hero get from the start to a cell with `target` (e.g. 'X' or 'M') at all? Walls block; doors, monsters and
 * items count as passable (as if every door could be opened and every monster beaten), stairs link the floors
 * ('>' on floor f → '<' on f+1, '<' → '>' on f-1). So `false` means a wall or a missing stair is in the way.
 */
export function canReach(levels, target) {
  const start = findInTower(levels, 'P');
  if (!start) return false;
  const key = (f, c, r) => `${f},${c},${r}`;
  const seen = new Set([key(start.floor, start.col, start.row)]);
  const queue = [start];
  const push = (floor, col, row) => {
    const rows = levels[floor];
    if (!rows || row < 0 || col < 0 || row >= rows.length || col >= rows[row].length || rows[row][col] === '#') return;
    const k = key(floor, col, row);
    if (seen.has(k)) return;
    seen.add(k);
    queue.push({ floor, col, row });
  };
  while (queue.length) {
    const { floor, col, row } = queue.shift();
    const ch = levels[floor][row][col];
    if (ch === target) return true;
    push(floor, col + 1, row);
    push(floor, col - 1, row);
    push(floor, col, row + 1);
    push(floor, col, row - 1);
    const other = ch === '>' ? [floor + 1, '<'] : ch === '<' ? [floor - 1, '>'] : null;
    if (other && levels[other[0]]) for (const p of findAll(levels[other[0]], other[1])) push(other[0], p.col, p.row);
  }
  return false;
}

export function setCell(rows, col, row, ch) {
  rows[row] = rows[row].slice(0, col) + ch + rows[row].slice(col + 1);
}
