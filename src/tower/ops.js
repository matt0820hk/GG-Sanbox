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
  LIMITS,
  OBJECT_CHARS,
  ONE_PER_TOWER,
  ONE_PER_FLOOR,
  emptyFloor,
  floorCount,
  findAll,
  findInTower,
  setCell,
  canReach,
} from './design.js';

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

function pushUndo() {
  undoStack.push(snapshot());
  if (undoStack.length > 100) undoStack.shift();
}

export function undo() {
  const snap = undoStack.pop();
  if (!snap) return fail('沒有可以復原的步驟');
  const o = JSON.parse(snap);
  T().config = o.config;
  T().levels = o.levels;
  emit({ op: 'undo', source: 'student' });
  return ok();
}

export const getLog = () => [...opLog];

// ---------- map ----------

const rowsOf = (floor) => T().levels[floor];
const inBounds = (col, row) => col >= 0 && row >= 0 && col < SIZE && row < SIZE;

/** Can `ch` go to (floor, col, row)? ignore = a cell whose content is being moved away (drag). */
export function canPlace(ch, floor, col, row, ignore = null) {
  const rows = rowsOf(floor);
  if (!rows) return fail('沒有這一層');
  if (!inBounds(col, row)) return fail('在地圖以外');
  if (ch !== '#' && !OBJECT_CHARS.has(ch)) return fail('不能放這種物件');
  const cur = rows[row][col];
  const isIgnored = ignore && ignore.floor === floor && ignore.col === col && ignore.row === row;
  if (cur === 'P' && !isIgnored) return fail('起點是固定要求：只可以拖曳移動');
  if (ch === '#') return ok(); // a wall replaces floor or an object (except the start)
  if (cur !== '.' && !isIgnored) return fail(`那裏已經有${NAMES[cur]}`);
  if (ONE_PER_TOWER.has(ch)) {
    const where = findInTower(T().levels, ch);
    if (where && !(ignore && ignore.floor === where.floor && ignore.col === where.col && ignore.row === where.row)) {
      return fail(`整座塔只可以有一個${NAMES[ch]}（在第 ${where.floor} 層）：可以拖曳移動它`);
    }
  }
  if (ONE_PER_FLOOR.has(ch)) {
    const there = findAll(rows, ch).filter((p) => !(ignore && ignore.floor === floor && ignore.col === p.col && ignore.row === p.row));
    if (there.length) return fail(`每層只可以有一條${NAMES[ch]}`);
    if (ch === '<' && floor === 1) return fail('第 1 層下面沒有樓層');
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
  if (!rows || !inBounds(col, row)) return fail('在地圖以外');
  if (ch === '.') {
    if (rows[row][col] === 'P') return fail('起點不可以刪除：只可以拖曳移動');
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
  if (!rows || !inBounds(col, row)) return fail('在地圖以外');
  const cur = rows[row][col];
  if (cur === 'P') return fail('起點不可以刪除：只可以拖曳移動');
  if (cur === '.') return ok();
  pushUndo();
  setCell(rows, col, row, '.');
  emit({ op: 'remove', ch: cur, floor, col, row, source });
  return ok();
}

/** Move an object (or a wall) to another cell, possibly on another floor. */
export function move(from, to, source = 'student') {
  const fromRows = rowsOf(from.floor);
  if (!fromRows || !rowsOf(to.floor)) return fail('沒有這一層');
  const ch = fromRows[from.row][from.col];
  if (ch === '.') return fail('那裏沒有東西');
  if (from.floor === to.floor && from.col === to.col && from.row === to.row) return ok();
  const v = canPlace(ch, to.floor, to.col, to.row, from);
  if (!v.ok) return v;
  if (ch !== '#' && rowsOf(to.floor)[to.row][to.col] !== '.') return fail(`那裏已經有${NAMES[rowsOf(to.floor)[to.row][to.col]]}`);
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
  if (n >= MAX_FLOORS) return fail(`最多 ${MAX_FLOORS} 層`);
  pushUndo();
  T().levels[n + 1] = emptyFloor();
  emit({ op: 'add_floor', floor: n + 1, source });
  return ok();
}

/** Remove one floor; the floors above move down by one. The floor with the start cannot be removed. */
export function removeFloor(floor, source = 'student') {
  const n = floorCount(T());
  if (n <= 1) return fail('最少要有 1 層');
  if (!rowsOf(floor)) return fail('沒有這一層');
  if (findAll(rowsOf(floor), 'P').length) return fail('起點在這一層：先把起點拖到另一層，才可以刪除這層');
  pushUndo();
  const levels = {};
  let k = 1;
  for (let f = 1; f <= n; f++) if (f !== floor) levels[k++] = T().levels[f];
  T().levels = levels;
  emit({ op: 'remove_floor', floor, source });
  return ok();
}

// ---------- settings ----------

export function setVariable(key, value, source = 'student') {
  const def = getPath(DEFAULT_TOWER_CONFIG, key);
  if (def === undefined) return fail(`沒有這個設定：${key}`);
  let v = value;
  if (LIMITS[key]) {
    if (typeof v !== 'number' || !Number.isFinite(v)) return fail('要是數字');
    const [lo, hi] = LIMITS[key];
    v = Math.round(v);
    if (v < lo) return fail(`最少是 ${lo}`);
    if (v > hi) return fail(`最多是 ${hi}`);
  } else if (key === 'game.goal' && v !== 'exit' && v !== 'boss') return fail('通關條件只可以是「到出口」或「打倒魔王」');
  else if (key === 'game.predict' && typeof v !== 'boolean') return fail('只可以開或關');
  const old = getPath(T().config, key);
  if (old === v) return ok();
  pushUndo();
  setPath(T().config, key, v);
  emit({ op: 'set', key, from: old, value: v, source });
  return ok();
}

// ---------- checks before playing / publishing ----------

export function validate() {
  const t = T();
  const issues = [];
  const n = floorCount(t);
  if (!findInTower(t.levels, 'P')) issues.push('沒有起點');
  if (t.config.game.goal === 'exit' && !findInTower(t.levels, 'X')) issues.push('通關條件是「到出口」：要放一個出口');
  if (t.config.game.goal === 'boss' && !findInTower(t.levels, 'M')) issues.push('通關條件是「打倒魔王」：要放一個魔王');
  for (let f = 1; f <= n; f++) {
    const rows = t.levels[f];
    if (findAll(rows, '>').length && (f === n || !findAll(t.levels[f + 1], '<').length)) {
      issues.push(f === n ? `第 ${f} 層有上樓梯，但上面沒有樓層：加一層，或移走上樓梯` : `第 ${f} 層有上樓梯：第 ${f + 1} 層要有下樓梯`);
    }
    if (f > 1 && findAll(rows, '<').length && !findAll(t.levels[f - 1], '>').length) issues.push(`第 ${f} 層有下樓梯：第 ${f - 1} 層要有上樓梯`);
  }
  return issues;
}

/**
 * Notes that do NOT block play (validate() issues do): the goal cannot be reached even if every door is opened and
 * every monster beaten (a wall or a stair is missing). The student may still play and find out (owner, 2026-12-06).
 */
export function warnings() {
  const t = T();
  if (validate().length) return [];
  const target = t.config.game.goal === 'boss' ? 'M' : 'X';
  if (canReach(t.levels, target)) return [];
  const at = findInTower(t.levels, target);
  return [`即使打開所有門、打倒所有怪物，也走不到${target === 'M' ? '魔王' : '出口'}（${at.floor}F）：檢查牆和樓梯。仍然可以試玩。`];
}
