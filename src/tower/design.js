// 魔塔 Maker (D-035): the second game mode. A top-view tower of up to 10 floors, 11 × 11 cells each.
// The hero has HP / ATK / DEF; monsters block the way; three colours of doors need keys of the same colour.
//
// tower design = { version, config, levels: { 1: rows[11], 2: rows[11], ... }, lastPlayed, savedAt }
//   (same shape as the platform design, so versions, snapshots and telemetry work the same way; no rules)
// The designer's nickname is shared with the platform design (state.design.designerId).
// Saved in localStorage 'ggedu.tower'; in cloud mode it travels inside the student's draft row (design.tower).

import { clone, getPath, setPath } from '../config.js';
import { t } from '../i18n.js';
import { cleanPredictions } from '../predictions.js';

export const SIZE = 11;
export const MAX_FLOORS = 10;
const TOWER_KEY = 'ggedu.tower';

/**
 * Map legend (one character per cell):
 *   . floor   # wall   P start (the hero; one in the tower)   X exit (one)
 *   > stairs up   < stairs down (at most one of each per floor; going up arrives on the next floor's <)
 *   y b r keys (yellow / blue / red)   Y B R doors (same colours; one key opens one door)
 *   A red gem (ATK+)   D blue gem (DEF+)   H potion (HP+)
 *   M demon lord (boss; one)   any character of MONSTER_POOL: one of the student's monster kinds (config.monsters;
 *   the example tower has J jelly, V bat, G golem)
 */
export const NAMES = {
  '.': t('地板'),
  '#': t('牆'),
  P: t('起點'),
  X: t('出口'),
  '>': t('上樓梯'),
  '<': t('下樓梯'),
  y: t('黃鑰匙'),
  b: t('藍鑰匙'),
  r: t('紅鑰匙'),
  Y: t('黃門'),
  B: t('藍門'),
  R: t('紅門'),
  A: t('紅寶石'),
  D: t('藍寶石'),
  H: t('血瓶'),
  M: t('魔王'),
};

// ---------- monster kinds (owner, 2026-12-06): students add their own ----------
// Each kind is one map character with a look (one of the four original sprites), a colour (preset or any), a name and
// HP / ATK / DEF: config.monsters = { J: { name, look, color, hp, atk, def }, ... }. M is always the boss (one in the
// tower; its look, colour, name and numbers can change too). name '' = the default name (look + colour), so the default
// names follow the language. Before v0.13 the config had fixed groups jelly / bat / golem / boss (normalizeTower converts).
export const BOSS = 'M';
export const LOOKS = ['jelly', 'bat', 'golem', 'boss'];
export const LOOK_NAME = { jelly: t('果凍怪'), bat: t('蝙蝠'), golem: t('石像兵'), boss: t('魔王') };
export const BASE_COLOR = { jelly: '#3ccf91', bat: '#9d7cf6', golem: '#3b4560', boss: '#e5484d' };
/** Preset colours [hex, name]; any other #rrggbb is allowed too (colour picker). */
export const MONSTER_COLORS = [
  ['#3ccf91', t('綠')],
  ['#4fd1c5', t('青')],
  ['#4c8dff', t('藍')],
  ['#9d7cf6', t('紫')],
  ['#f472b6', t('粉紅')],
  ['#e5484d', t('紅')],
  ['#f28c28', t('橙')],
  ['#f2c14e', t('黃')],
  ['#e8edf5', t('白')],
  ['#3b4560', t('灰')],
];
/** Map characters for monster kinds (M is the boss). Creation order = this order. */
export const MONSTER_POOL = 'JVGCEFIKLNOQSTUWZacdefghijklmnopqstuvwxz';
export const MAX_MONSTERS = MONSTER_POOL.length; // kinds besides the boss: one map character each
export const NAME_MAX = 12; // 12, not 8: English names are longer (owner, 2026-12-06: 中英版本)
const HEX = /^#[0-9a-f]{6}$/i;
const DEFAULT_MONSTERS = {
  J: { name: '', look: 'jelly', color: '#3ccf91', hp: 50, atk: 20, def: 1 },
  V: { name: '', look: 'bat', color: '#9d7cf6', hp: 60, atk: 30, def: 3 },
  G: { name: '', look: 'golem', color: '#3b4560', hp: 100, atk: 40, def: 12 },
  M: { name: '', look: 'boss', color: '#e5484d', hp: 300, atk: 60, def: 15 },
};
/** Numbers of a new kind, by look (the example's numbers). */
export const LOOK_STATS = { jelly: [50, 20, 1], bat: [60, 30, 3], golem: [100, 40, 12], boss: [300, 60, 15] };

export const isMonsterChar = (ch) => ch === BOSS || MONSTER_POOL.includes(ch);
/** The monster kind of a map character in this config, or null. */
export const monsterOf = (cfg, ch) => (cfg && cfg.monsters && cfg.monsters[ch]) || null;
/** Monster characters of a config: the student's kinds in creation order, then the boss. */
export const monsterChars = (cfg) => [...MONSTER_POOL].filter((ch) => monsterOf(cfg, ch)).concat(monsterOf(cfg, BOSS) ? [BOSS] : []);
export const freeMonsterChar = (cfg) => [...MONSTER_POOL].find((ch) => !monsterOf(cfg, ch)) || null;
export const colorName = (hex) => {
  const c = MONSTER_COLORS.find(([x]) => x === String(hex).toLowerCase());
  return c ? c[1] : '';
};

/** Student-facing name of a monster kind: its own name, or look + colour (e.g. 紅果凍怪; the look's own colour: 果凍怪). */
export function monsterName(cfg, ch) {
  const m = monsterOf(cfg, ch);
  if (!m) return OLD_KIND_NAME[ch] || NAMES[ch] || ch;
  if (m.name) return m.name;
  const look = LOOK_NAME[m.look];
  if (m.color === BASE_COLOR[m.look]) return look;
  const c = colorName(m.color);
  return c ? t('{0}{1}', c, look) : t('自訂色{0}', look); // colour + look: 紅果凍怪 / Red Jelly
}
/** Name of any map character (monster names come from the config). */
export const nameOf = (cfg, ch) => (isMonsterChar(ch) && monsterOf(cfg, ch) ? monsterName(cfg, ch) : NAMES[ch] || ch);
/** Telemetry before v0.13 recorded the monster group ('jelly' …) as `kind`; since then the map character. */
const OLD_KIND_NAME = { jelly: t('果凍怪'), bat: t('蝙蝠'), golem: t('石像兵'), boss: t('魔王') };
export const kindName = (cfg, kind) => (OLD_KIND_NAME[kind] ? OLD_KIND_NAME[kind] : monsterName(cfg, kind));

export const DOORS = { Y: 'y', B: 'b', R: 'r' }; // door → key
export const KEYS = new Set(['y', 'b', 'r']);
export const COLOR_NAME = { y: t('黃'), b: t('藍'), r: t('紅') };
export const ITEMS = { A: 'atk', D: 'def', H: 'hp' }; // gem / potion → item.<stat>
export const ONE_PER_TOWER = new Set(['P', 'X', 'M']);
export const ONE_PER_FLOOR = new Set(['>', '<']);
export const OBJECT_CHARS = new Set(['P', 'X', '>', '<', 'y', 'b', 'r', 'Y', 'B', 'R', 'A', 'D', 'H', BOSS, ...MONSTER_POOL]);

/** Everything the student can set by clicking (bubbles in src/tower/ui.js). */
export const DEFAULT_TOWER_CONFIG = {
  hero: { hp: 1000, atk: 10, def: 10 },
  monsters: DEFAULT_MONSTERS,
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

const CELL_CHARS = new Set(['.', '#', ...OBJECT_CHARS]);

function validFloors(levels) {
  if (!levels || typeof levels !== 'object') return false;
  const keys = Object.keys(levels);
  if (!keys.length || keys.length > MAX_FLOORS) return false;
  for (let i = 1; i <= keys.length; i++) {
    const rows = levels[i];
    if (!Array.isArray(rows) || rows.length !== SIZE) return false;
    if (rows.some((row) => typeof row !== 'string' || row.length !== SIZE || [...row].some((ch) => !CELL_CHARS.has(ch)))) return false;
  }
  return true;
}

/** Numbers only, clamped to the allowed range of each setting; unknown keys dropped. */
function cleanConfig(saved) {
  const out = clone(DEFAULT_TOWER_CONFIG);
  if (!saved || typeof saved !== 'object') return out;
  out.monsters = cleanMonsters(saved);
  for (const [group, vars] of Object.entries(DEFAULT_TOWER_CONFIG)) {
    if (group === 'monsters') continue;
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

/** [min, max] of every number setting. ATK / DEF may be 0; HP at least 1. Monsters: see limitOf(). */
export const LIMITS = {
  'hero.hp': [1, 99999],
  'hero.atk': [0, 9999],
  'hero.def': [0, 9999],
  'item.atk': [0, 999],
  'item.def': [0, 999],
  'item.hp': [0, 99999],
};
const MONSTER_LIMITS = { hp: [1, 99999], atk: [0, 9999], def: [0, 9999] };
/** [min, max] of a number setting ('hero.hp', 'monsters.J.atk', …), or null if it is not a number. */
export function limitOf(key) {
  if (LIMITS[key]) return LIMITS[key];
  const m = /^monsters\.(.)\.(hp|atk|def)$/.exec(key);
  return m ? MONSTER_LIMITS[m[2]] : null;
}

const clampInt = (v, [lo, hi], dflt) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : dflt);
/** Letters / digits / spaces / a few marks, at most NAME_MAX characters ('' = default name). */
export const cleanName = (v) =>
  typeof v === 'string' ? [...v.replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim()].slice(0, NAME_MAX).join('') : '';

/** config.monsters of any saved tower; older towers (groups jelly / bat / golem / boss) become J / V / G / M. */
function cleanMonsters(saved) {
  const old = { J: 'jelly', V: 'bat', G: 'golem', M: 'boss' };
  const src =
    saved.monsters && typeof saved.monsters === 'object'
      ? saved.monsters
      : Object.fromEntries(Object.entries(old).map(([ch, g]) => [ch, { ...DEFAULT_MONSTERS[ch], ...(saved[g] && typeof saved[g] === 'object' ? saved[g] : {}) }]));
  const out = {};
  for (const ch of [...MONSTER_POOL, BOSS]) {
    const m = src[ch];
    if (!m || typeof m !== 'object') continue;
    const look = LOOKS.includes(m.look) ? m.look : ch === BOSS ? 'boss' : 'jelly';
    const [hp, atk, def] = LOOK_STATS[look];
    out[ch] = {
      name: cleanName(m.name),
      look,
      color: HEX.test(m.color) ? m.color.toLowerCase() : BASE_COLOR[look],
      hp: clampInt(m.hp, MONSTER_LIMITS.hp, hp),
      atk: clampInt(m.atk, MONSTER_LIMITS.atk, atk),
      def: clampInt(m.def, MONSTER_LIMITS.def, def),
    };
  }
  if (!out[BOSS]) out[BOSS] = clone(DEFAULT_MONSTERS[BOSS]);
  return out;
}

/** Any saved tower config → a valid one (older formats converted). */
export const normalizeTowerConfig = (c) => cleanConfig(c);

/** Map cells with a monster kind the config does not have become floor. */
function dropUnknownMonsters(levels, cfg) {
  for (const f of Object.keys(levels)) levels[f] = levels[f].map((row) => [...row].map((ch) => (isMonsterChar(ch) && !monsterOf(cfg, ch) ? '.' : ch)).join(''));
  return levels;
}

/** Any saved tower (this browser, a cloud draft, a published entry) → a valid tower; null if it is not one. */
export function normalizeTower(s) {
  if (!s || !s.config) return null;
  const config = cleanConfig(s.config);
  return {
    version: s.version || 1,
    config,
    levels: dropUnknownMonsters(validFloors(s.levels) ? clone(s.levels) : clone(DEFAULT_TOWER_LEVELS), config),
    lastPlayed: s.lastPlayed ?? null,
    predictions: cleanPredictions(s.predictions), // D-044 (src/ui/predict.js)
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
