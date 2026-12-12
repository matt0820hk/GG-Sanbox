// 魔塔 design operations: the ONLY way to change the student's tower (same idea as src/design/ops.js, T-015):
// one validated layer for the editor (and later AI / MCP); every change logged with its `source`; undo lives here.
// All functions return { ok: true } or { ok: false, reason } (reason is student-facing Traditional Chinese).

import { state, saveTowerSoon } from '../state.js';
import { getPath, setPath } from '../config.js';
import {
  DEFAULT_TOWER_CONFIG,
  SIZE,
  MAX_FLOORS,
  NAMES,
  OBJECT_CHARS,
  BOSS,
  LOOKS,
  LOOK_STATS,
  BASE_COLOR,
  MONSTER_COLORS,
  MAX_MONSTERS,
  limitOf,
  cleanName,
  isMonsterChar,
  monsterOf,
  monsterChars,
  freeMonsterChar,
  nameOf,
  ONE_PER_TOWER,
  ONE_PER_FLOOR,
  emptyFloor,
  floorCount,
  findAll,
  findInTower,
  setCell,
  canReach,
} from './design.js';
import { t } from '../i18n.js';

export { NAMES };

const listeners = new Set();
const undoStack = [];
const opLog = [];

const T = () => state.tower;
const ok = () => ({ ok: true });
const fail = (reason) => ({ ok: false, reason });

export function onChange(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function emit(op) {
  const entry = { ...op, at: new Date().toISOString() };
  opLog.push(entry);
  if (opLog.length > 500) opLog.shift();
  saveTowerSoon();
  for (const cb of listeners) cb(entry);
}

const snapshot = () => JSON.stringify({ config: T().config, levels: T().levels });

// Undo entries: { snap, group }. A group (beginGroup … endGroup, e.g. one G-Bot「幫我改」turn) is ONE undo step.
let group = null;

function pushUndo() {
  if (group) {
    if (group.pushed) return;
    group.pushed = true;
  }
  undoStack.push({ snap: snapshot(), group: group ? group.id : null });
  if (undoStack.length > 100) undoStack.shift();
}

/** Start a change group: every change until endGroup() becomes one undo step tagged with id. */
export function beginGroup(id) {
  group = { id, pushed: false };
}

/** End the change group. Returns true if anything changed in it. */
export function endGroup() {
  const g = group;
  group = null;
  return !!(g && g.pushed);
}

/** The group id of the newest undo step (null = an ordinary change, or nothing to undo). */
export const lastGroup = () => (undoStack.length ? undoStack[undoStack.length - 1].group : null);

export function undo(source = 'student') {
  const entry = undoStack.pop();
  if (!entry) return fail(t('沒有可以復原的步驟'));
  const o = JSON.parse(entry.snap);
  T().config = o.config;
  T().levels = o.levels;
  emit({ op: 'undo', source, group: entry.group });
  return ok();
}

export const getLog = () => [...opLog];

// ---------- map ----------

const rowsOf = (floor) => T().levels[floor];
const inBounds = (col, row) => col >= 0 && row >= 0 && col < SIZE && row < SIZE;

/** Can `ch` go to (floor, col, row)? ignore = a cell whose content is being moved away (drag). */
export function canPlace(ch, floor, col, row, ignore = null) {
  const rows = rowsOf(floor);
  if (!rows) return fail(t('沒有這一層'));
  if (!inBounds(col, row)) return fail(t('在地圖以外'));
  if (ch !== '#' && !OBJECT_CHARS.has(ch)) return fail(t('不能放這種物件'));
  if (isMonsterChar(ch) && !monsterOf(T().config, ch)) return fail(t('沒有這種怪物'));
  const cur = rows[row][col];
  const isIgnored = ignore && ignore.floor === floor && ignore.col === col && ignore.row === row;
  if (cur === 'P' && !isIgnored) return fail(t('起點是固定要求：只可以拖曳移動'));
  if (ch === '#') return ok(); // a wall replaces floor or an object (except the start)
  if (cur !== '.' && !isIgnored) return fail(t('那裏已經有{0}', nameOf(T().config, cur)));
  if (ONE_PER_TOWER.has(ch)) {
    const where = findInTower(T().levels, ch);
    if (where && !(ignore && ignore.floor === where.floor && ignore.col === where.col && ignore.row === where.row)) {
      return fail(t('整座塔只可以有一個{0}（在第 {1} 層）：可以拖曳移動它', nameOf(T().config, ch), where.floor));
    }
  }
  if (ONE_PER_FLOOR.has(ch)) {
    const there = findAll(rows, ch).filter((p) => !(ignore && ignore.floor === floor && ignore.col === p.col && ignore.row === p.row));
    if (there.length) return fail(t('每層只可以有一條{0}', NAMES[ch]));
    if (ch === '<' && floor === 1) return fail(t('第 1 層下面沒有樓層'));
  }
  return ok();
}

/** Place one wall / object (one undo step). */
export function place(ch, floor, col, row, source = 'student') {
  const v = canPlace(ch, floor, col, row);
  if (!v.ok) return v;
  if (rowsOf(floor)[row][col] === ch) return ok();
  pushUndo();
  setCell(rowsOf(floor), col, row, ch);
  emit({ op: 'place', ch, floor, col, row, source });
  return ok();
}

/** Start a brush stroke: several paint() calls become ONE undo step. */
export function beginStroke() {
  pushUndo();
}

/** Paint during a brush stroke (no undo push). ch '.' erases (never the start). */
export function paint(ch, floor, col, row, source = 'student') {
  const rows = rowsOf(floor);
  if (!rows || !inBounds(col, row)) return fail(t('在地圖以外'));
  if (ch === '.') {
    if (rows[row][col] === 'P') return fail(t('起點不可以刪除：只可以拖曳移動'));
    if (rows[row][col] === '.') return ok();
  } else {
    const v = canPlace(ch, floor, col, row);
    if (!v.ok) return v;
    if (rows[row][col] === ch) return ok();
  }
  setCell(rows, col, row, ch);
  emit({ op: 'paint', ch, floor, col, row, source });
  return ok();
}

export function remove(floor, col, row, source = 'student') {
  const rows = rowsOf(floor);
  if (!rows || !inBounds(col, row)) return fail(t('在地圖以外'));
  const cur = rows[row][col];
  if (cur === 'P') return fail(t('起點不可以刪除：只可以拖曳移動'));
  if (cur === '.') return ok();
  pushUndo();
  setCell(rows, col, row, '.');
  emit({ op: 'remove', ch: cur, floor, col, row, source });
  return ok();
}

/** Move an object (or a wall) to another cell, possibly on another floor. */
export function move(from, to, source = 'student') {
  const fromRows = rowsOf(from.floor);
  if (!fromRows || !rowsOf(to.floor)) return fail(t('沒有這一層'));
  const ch = fromRows[from.row][from.col];
  if (ch === '.') return fail(t('那裏沒有東西'));
  if (from.floor === to.floor && from.col === to.col && from.row === to.row) return ok();
  const v = canPlace(ch, to.floor, to.col, to.row, from);
  if (!v.ok) return v;
  if (ch !== '#' && rowsOf(to.floor)[to.row][to.col] !== '.') return fail(t('那裏已經有{0}', nameOf(T().config, rowsOf(to.floor)[to.row][to.col])));
  pushUndo();
  setCell(fromRows, from.col, from.row, '.');
  setCell(rowsOf(to.floor), to.col, to.row, ch);
  emit({ op: 'move', ch, from, to, source });
  return ok();
}

// ---------- floors ----------

/** Add an empty floor on top. */
export function addFloor(source = 'student') {
  const n = floorCount(T());
  if (n >= MAX_FLOORS) return fail(t('最多 {0} 層', MAX_FLOORS));
  pushUndo();
  T().levels[n + 1] = emptyFloor();
  emit({ op: 'add_floor', floor: n + 1, source });
  return ok();
}

/** Remove one floor; the floors above move down by one. The floor with the start cannot be removed. */
export function removeFloor(floor, source = 'student') {
  const n = floorCount(T());
  if (n <= 1) return fail(t('最少要有 1 層'));
  if (!rowsOf(floor)) return fail(t('沒有這一層'));
  if (findAll(rowsOf(floor), 'P').length) return fail(t('起點在這一層：先把起點拖到另一層，才可以刪除這層'));
  pushUndo();
  const levels = {};
  let k = 1;
  for (let f = 1; f <= n; f++) if (f !== floor) levels[k++] = T().levels[f];
  T().levels = levels;
  emit({ op: 'remove_floor', floor, source });
  return ok();
}

// ---------- settings ----------

const MONSTER_FIELDS = ['name', 'look', 'color', 'hp', 'atk', 'def'];

/** Change one setting: 'hero.hp', 'item.atk', 'game.goal', 'monsters.J.hp', 'monsters.J.look', 'monsters.J.color', … */
export function setVariable(key, value, source = 'student') {
  const mon = /^monsters\.(.)\.(\w+)$/.exec(key);
  if (mon) {
    if (!monsterOf(T().config, mon[1])) return fail(t('沒有這種怪物'));
    if (!MONSTER_FIELDS.includes(mon[2])) return fail(t('沒有這個設定：{0}', key));
  } else if (key.startsWith('monsters') || getPath(DEFAULT_TOWER_CONFIG, key) === undefined) return fail(t('沒有這個設定：{0}', key));
  let v = value;
  const lim = limitOf(key);
  if (lim) {
    if (typeof v !== 'number' || !Number.isFinite(v)) return fail(t('要是數字'));
    const [lo, hi] = lim;
    v = Math.round(v);
    if (v < lo) return fail(t('最少是 {0}', lo));
    if (v > hi) return fail(t('最多是 {0}', hi));
  } else if (mon && mon[2] === 'name') v = cleanName(v);
  else if (mon && mon[2] === 'look' && !LOOKS.includes(v)) return fail(t('沒有這個造型'));
  else if (mon && mon[2] === 'color') {
    if (typeof v !== 'string' || !/^#[0-9a-f]{6}$/i.test(v)) return fail(t('顏色要是 #rrggbb'));
    v = v.toLowerCase();
  } else if (key === 'game.goal' && v !== 'exit' && v !== 'boss') return fail(t('通關條件只可以是「到出口」或「打倒魔王」'));
  else if (key === 'game.predict' && typeof v !== 'boolean') return fail(t('只可以開或關'));
  const old = getPath(T().config, key);
  if (old === v) return ok();
  pushUndo();
  setPath(T().config, key, v);
  emit({ op: 'set', key, from: old, value: v, source });
  return ok();
}

// ---------- monster kinds (owner, 2026-12-06) ----------

/** How many of one monster kind are on the map (all floors). */
export function countOnMap(ch) {
  return Object.values(T().levels).reduce((n, rows) => n + rows.join('').split(ch).length - 1, 0);
}

/** Add a monster kind with this look: the look's own colour if no kind of this look has it yet, else an unused preset. */
export function addMonster(look = 'jelly', source = 'student') {
  const cfg = T().config;
  if (!LOOKS.includes(look)) return fail(t('沒有這個造型'));
  const ch = freeMonsterChar(cfg);
  if (!ch) return fail(t('最多 {0} 種怪物（魔王以外）', MAX_MONSTERS));
  const used = new Set(monsterChars(cfg).filter((c) => cfg.monsters[c].look === look).map((c) => cfg.monsters[c].color));
  const color = !used.has(BASE_COLOR[look]) ? BASE_COLOR[look] : (MONSTER_COLORS.map(([hex]) => hex).find((hex) => !used.has(hex)) || BASE_COLOR[look]);
  const [hp, atk, def] = LOOK_STATS[look];
  pushUndo();
  cfg.monsters[ch] = { name: '', look, color, hp, atk, def };
  emit({ op: 'add_monster', ch, look, color, source });
  return { ok: true, ch };
}

/** Delete a monster kind and every one of it on the map (one undo step). The boss stays (just do not place it). */
export function removeMonster(ch, source = 'student') {
  const cfg = T().config;
  if (ch === BOSS) return fail(t('魔王不可以刪除：不用的話，不放在地圖上就可以'));
  if (!monsterOf(cfg, ch)) return fail(t('沒有這種怪物'));
  const cells = countOnMap(ch);
  pushUndo();
  for (const f of Object.keys(T().levels)) T().levels[f] = T().levels[f].map((row) => row.split(ch).join('.'));
  delete cfg.monsters[ch];
  emit({ op: 'remove_monster', ch, cells, source });
  return { ok: true, cells };
}

// ---------- checks before playing / publishing ----------

export function validate() {
  const tw = T();
  const issues = [];
  const n = floorCount(tw);
  if (!findInTower(tw.levels, 'P')) issues.push(t('沒有起點'));
  if (tw.config.game.goal === 'exit' && !findInTower(tw.levels, 'X')) issues.push(t('通關條件是「到出口」：要放一個出口'));
  if (tw.config.game.goal === 'boss' && !findInTower(tw.levels, 'M')) issues.push(t('通關條件是「打倒魔王」：要放一個魔王'));
  for (let f = 1; f <= n; f++) {
    const rows = tw.levels[f];
    if (findAll(rows, '>').length && (f === n || !findAll(tw.levels[f + 1], '<').length)) {
      issues.push(f === n ? t('第 {0} 層有上樓梯，但上面沒有樓層：加一層，或移走上樓梯', f) : t('第 {0} 層有上樓梯：第 {1} 層要有下樓梯', f, f + 1));
    }
    if (f > 1 && findAll(rows, '<').length && !findAll(tw.levels[f - 1], '>').length) issues.push(t('第 {0} 層有下樓梯：第 {1} 層要有上樓梯', f, f - 1));
  }
  return issues;
}

/**
 * Notes that do NOT block play (validate() issues do): the goal cannot be reached even if every door is opened and
 * every monster beaten (a wall or a stair is missing). The student may still play and find out (owner, 2026-12-06).
 */
export function warnings() {
  const tw = T();
  if (validate().length) return [];
  const target = tw.config.game.goal === 'boss' ? 'M' : 'X';
  if (canReach(tw.levels, target)) return [];
  const at = findInTower(tw.levels, target);
  return [t('即使打開所有門、打倒所有怪物，也走不到{0}（{1}F）：檢查牆和樓梯。仍然可以試玩。', target === 'M' ? t('魔王') : t('出口'), at.floor)];
}
