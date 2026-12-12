// Design operations: the ONLY way to change the student's design (map + mechanics).
//
// Why a separate layer (decision T-015):
//   * the editor UI, a future block/node rule system and a future MCP server (AI editing the level in natural
//     language) all call the same validated operations;
//   * every change is logged with its `source` ('student' | 'ai' | ...) so the course can show students what an AI
//     changed and let them accept or reject it (AILit: Manage AI);
//   * undo lives here, so it survives scene restarts.
//
// All functions return { ok: true } or { ok: false, reason } (reason is student-facing Traditional Chinese).

import { state, saveDesignSoon } from '../state.js';
import { DEFAULT_CONFIG, getPath, setPath } from '../config.js';
import { SKELETON, setCell, countChar, findChar } from '../levels.js';
import { ROW_UI } from '../ui/bubbles.js';
import { MAX_RULES, MAX_CONDS, MAX_EFFECTS, defaultRule, validateRule, ruleToText, condFor, effectFor, cleanRule } from '../rules/vocab.js';
import { t } from '../i18n.js';

export const MAX_TREASURES = 8;
export const TILE_CHARS = new Set(['#', '=', '^']); // can replace each other
export const OBJECT_CHARS = new Set(['T', 'C', 'H', 'F', 'W', 'R', 'B', 'Y']); // need an empty cell (R B Y: 反應物, D-046)
export const NAMES = { '#': t('地面'), '=': t('平台'), '^': t('尖刺'), T: t('寶物'), C: t('檢查點'), H: t('補血'), F: t('飛行怪'), W: t('地面怪'), P: t('起點'), D: t('出口門'), R: t('紅色反應物'), B: t('藍色反應物'), Y: t('黃色反應物'), '.': t('空格') };

const listeners = new Set();
const undoStack = [];
const opLog = [];

const rows = () => state.design.levels[1];
const ok = () => ({ ok: true });
const fail = (reason) => ({ ok: false, reason });

/** Subscribe to design changes. Returns an unsubscribe function. */
export function onChange(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function emit(op) {
  const entry = { ...op, at: new Date().toISOString() };
  opLog.push(entry);
  if (opLog.length > 500) opLog.shift();
  saveDesignSoon();
  for (const cb of listeners) cb(entry);
}

function snapshot() {
  return JSON.stringify({ config: state.design.config, levels: state.design.levels, rules: state.design.rules || [] });
}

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
  state.design.config = o.config;
  state.design.levels = o.levels;
  state.design.rules = o.rules || [];
  emit({ op: 'undo', source, group: entry.group });
  return ok();
}

export function getLog() {
  return [...opLog];
}

// ---------- map ----------

function inBounds(col, row) {
  const r = rows();
  return row >= 0 && row < r.length && col >= 0 && col < r[0].length;
}

/** Cells that belong to the start or the exit door (the door is 2 tiles tall). */
function isProtected(col, row) {
  const r = rows();
  const below = r[row + 1] ? r[row + 1][col] : '.';
  return SKELETON.has(r[row][col]) || below === 'D';
}

export function canPlace(ch, col, row) {
  if (!inBounds(col, row)) return fail(t('在關卡範圍以外'));
  if (isProtected(col, row)) return fail(t('起點和出口門是固定要求：只可以拖曳移動'));
  const cur = rows()[row][col];
  if (TILE_CHARS.has(ch)) {
    if (cur !== '.' && !TILE_CHARS.has(cur)) return fail(t('那裏已經有{0}', NAMES[cur]));
  } else if (OBJECT_CHARS.has(ch)) {
    if (cur !== '.') return fail(t('那裏已經有{0}', NAMES[cur]));
    if (ch === 'T' && countChar(rows(), 'T') >= MAX_TREASURES) return fail(t('寶物已有 8 個：先移走或刪走一個'));
  } else {
    return fail(t('不能放這種物件'));
  }
  return ok();
}

/** Place one tile/object (one undo step). */
export function place(ch, col, row, source = 'student') {
  const v = canPlace(ch, col, row);
  if (!v.ok) return v;
  if (rows()[row][col] === ch) return ok();
  pushUndo();
  setCell(rows(), col, row, ch);
  emit({ op: 'place', ch, col, row, source });
  return ok();
}

/** Start a brush stroke: several paint() calls become ONE undo step. */
export function beginStroke() {
  pushUndo();
}

/** Paint during a brush stroke (no undo push). ch '.' erases (never the start / door). */
export function paint(ch, col, row, source = 'student') {
  if (!inBounds(col, row)) return fail(t('在關卡範圍以外'));
  if (ch === '.') {
    if (isProtected(col, row)) return fail(t('起點和出口門不可以刪除'));
    if (rows()[row][col] === '.') return ok();
    setCell(rows(), col, row, '.');
    emit({ op: 'erase', col, row, source });
    return ok();
  }
  const v = canPlace(ch, col, row);
  if (!v.ok) return v;
  if (rows()[row][col] === ch) return ok();
  setCell(rows(), col, row, ch);
  emit({ op: 'place', ch, col, row, source });
  return ok();
}

export function remove(col, row, source = 'student') {
  if (!inBounds(col, row)) return fail(t('在關卡範圍以外'));
  const cur = rows()[row][col];
  if (SKELETON.has(cur)) return fail(t('起點和出口門是固定要求，不可以刪除'));
  if (cur === '.') return ok();
  pushUndo();
  setCell(rows(), col, row, '.');
  emit({ op: 'remove', ch: cur, col, row, source });
  return ok();
}

export function move(from, to, source = 'student') {
  if (!inBounds(from.col, from.row) || !inBounds(to.col, to.row)) return fail(t('在關卡範圍以外'));
  const r = rows();
  const ch = r[from.row][from.col];
  if (ch === '.') return fail(t('那裏沒有東西'));
  if (from.col === to.col && from.row === to.row) return ok();
  if (r[to.row][to.col] !== '.') return fail(t('那裏已經有東西，放不下'));
  if (ch === 'D' && (to.row === 0 || r[to.row - 1][to.col] !== '.')) return fail(t('出口門上面要有空位'));
  if (ch !== 'D' && r[to.row + 1] && r[to.row + 1][to.col] === 'D') return fail(t('那裏是出口門的位置'));
  pushUndo();
  setCell(r, from.col, from.row, '.');
  setCell(r, to.col, to.row, ch);
  emit({ op: 'move', ch, from, to, source });
  return ok();
}

// ---------- mechanics ----------

/** Allowed values for a variable, taken from the student-facing controls (ROW_UI). */
export function allowedValues(key) {
  const ui = ROW_UI[key];
  if (!ui) return null;
  if (ui.options) return ui.options.map((o) => o[0]);
  if (ui.values) return ui.values;
  return null;
}

export function setVariable(key, value, source = 'student') {
  if (getPath(DEFAULT_CONFIG, key) === undefined) return fail(t('沒有這個設定：{0}', key));
  const allowed = allowedValues(key);
  if (allowed && !allowed.includes(value)) return fail(t('「{0}」不可以設為 {1}', ROW_UI[key].label, value));
  if (getPath(state.design.config, key) === value) return ok();
  pushUndo();
  const old = getPath(state.design.config, key);
  setPath(state.design.config, key, value);
  emit({ op: 'set', key, from: old, value, source });
  return ok();
}

// ---------- rule cards (advanced, D-030 / v2 D-031) ----------
// A rule = 如果 [conditions] (和 / 或) 就 [effects]. Every function validates the whole rule before saving it.

const rules = () => (state.design.rules ??= []);

export function listRules() {
  return JSON.parse(JSON.stringify(rules()));
}

export function addRule(source = 'student') {
  if (rules().length >= MAX_RULES) return fail(t('最多 {0} 張規則卡', MAX_RULES));
  pushUndo();
  const r = defaultRule();
  rules().push(r);
  emit({ op: 'rule_add', id: r.id, source });
  return { ok: true, id: r.id };
}

/**
 * Add a whole rule card in one step (G-Bot「幫我改」): spec = { match, once, enabled, if: [{ id, ...params }], then: [...] }.
 * Missing parameters take their defaults; the card is validated like any other.
 */
export function createRule(spec, source = 'student') {
  if (rules().length >= MAX_RULES) return fail(t('最多 {0} 張規則卡', MAX_RULES));
  const s = spec && typeof spec === 'object' ? spec : {};
  const items = (list, make) => (Array.isArray(list) ? list : []).map((x) => (x && typeof x === 'object' ? { ...make(x.id), ...x } : { id: x }));
  const conds = items(s.if, condFor);
  const r = cleanRule({
    id: defaultRule().id,
    enabled: s.enabled !== false,
    once: typeof s.once === 'boolean' ? s.once : !conds.some((c) => REPEATING.has(c.id)),
    match: s.match === 'any' ? 'any' : 'all',
    if: conds,
    then: items(s.then, effectFor),
  });
  const err = validateRule(r);
  if (err) return fail(err);
  pushUndo();
  rules().push(r);
  emit({ op: 'rule_add', id: r.id, source });
  return { ok: true, id: r.id };
}

/** Clone a rule, let mutate() change it (it may return a reason to refuse), validate, then save as one undo step. */
function changeRule(id, mutate, detail, source) {
  const r = rules().find((x) => x.id === id);
  if (!r) return fail(t('找不到這張規則卡'));
  const next = JSON.parse(JSON.stringify(r));
  const refused = mutate(next);
  if (refused) return fail(refused);
  const clean = cleanRule(next);
  const err = validateRule(clean);
  if (err) return fail(err);
  pushUndo();
  for (const k of Object.keys(r)) delete r[k];
  Object.assign(r, clean);
  emit({ op: 'rule_update', id, ...detail, source });
  return ok();
}

/** patch may contain enabled, once, match ('all' = 和 | 'any' = 或). */
export function updateRule(id, patch, source = 'student') {
  return changeRule(
    id,
    (r) => {
      if (typeof patch.enabled === 'boolean') r.enabled = patch.enabled;
      if (typeof patch.once === 'boolean') r.once = patch.once;
      if (patch.match) r.match = patch.match;
    },
    { patch },
    source,
  );
}

// Moments that repeat (a timer, a key) almost always want 「每次」, so choosing one switches the card to 每次.
const REPEATING = new Set(['every', 'press']);

/** list: 'if' (conditions) | 'then' (effects). patch: { id } switches the item (default parameters), other keys change parameters. */
function setItem(list, id, index, patch, source) {
  const make = list === 'if' ? condFor : effectFor;
  return changeRule(
    id,
    (r) => {
      const cur = r[list][index];
      if (!cur) return t('找不到這一項');
      const base = patch.id && patch.id !== cur.id ? make(patch.id) : cur;
      r[list][index] = { ...base, ...patch, id: patch.id || cur.id };
      if (list === 'if' && patch.id && REPEATING.has(patch.id)) r.once = false;
      return null;
    },
    { list, index, patch },
    source,
  );
}

function addItem(list, id, itemId, source) {
  const make = list === 'if' ? condFor : effectFor;
  const max = list === 'if' ? MAX_CONDS : MAX_EFFECTS;
  return changeRule(
    id,
    (r) => {
      if (r[list].length >= max) return list === 'if' ? t('每張規則卡最多 {0} 個條件', max) : t('每張規則卡最多 {0} 個效果', max);
      r[list].push(make(itemId));
      return null;
    },
    { list, add: itemId },
    source,
  );
}

function removeItem(list, id, index, source) {
  return changeRule(
    id,
    (r) => {
      if (r[list].length <= 1) return list === 'if' ? t('最少要有 1 個條件') : t('最少要有 1 個效果');
      r[list].splice(index, 1);
      return null;
    },
    { list, remove: index },
    source,
  );
}

export const addCondition = (id, condId = 'treasures', source = 'student') => addItem('if', id, condId, source);
export const setCondition = (id, index, patch, source = 'student') => setItem('if', id, index, patch, source);
export const removeCondition = (id, index, source = 'student') => removeItem('if', id, index, source);
export const addEffect = (id, effectId = 'shake', source = 'student') => addItem('then', id, effectId, source);
export const setEffect = (id, index, patch, source = 'student') => setItem('then', id, index, patch, source);
export const removeEffect = (id, index, source = 'student') => removeItem('then', id, index, source);

export function removeRule(id, source = 'student') {
  const i = rules().findIndex((x) => x.id === id);
  if (i < 0) return fail(t('找不到這張規則卡'));
  pushUndo();
  rules().splice(i, 1);
  emit({ op: 'rule_remove', id, source });
  return ok();
}

// ---------- queries ----------

export function validate() {
  const r = rows();
  const issues = [];
  const n = countChar(r, 'T');
  if (n !== MAX_TREASURES) issues.push(t('寶物要剛好 8 個（現在 {0} 個）', n));
  if (!findChar(r, 'P')) issues.push(t('沒有起點'));
  if (!findChar(r, 'D')) issues.push(t('沒有出口門'));
  return issues;
}

function optionLabel(key, value) {
  const ui = ROW_UI[key];
  if (ui && ui.options) {
    const o = ui.options.find((x) => x[0] === value);
    if (o) return o[2] || o[1];
  }
  return String(value);
}

/** Plain-language summary of the design (for G-Bot context, the design record and a future MCP `describe_design`). */
export function describe() {
  const c = state.design.config;
  const r = rows();
  const p = c.player;
  const lives = p.lives === -1 ? t('無限') : p.lives;
  const enemy = (k, ch, name) => {
    const e = c[k];
    return t('{0}（{1} 隻）：{2}；攻擊 {3}；速度 {4}；血量 {5}；隨機 {6}%', name, countChar(r, ch), optionLabel(`${k}.movement`, e.movement), optionLabel(`${k}.attack`, e.attack), e.speed, e.hp, e.randomness);
  };
  const start = findChar(r, 'P');
  const door = findChar(r, 'D');
  return [
    t('主角：血量 {0}；命數 {1}；重生 {2}；受傷後無敵 {3} 秒；死後寶物 {4}；攻擊 {5}（攻擊力 {6}）', p.maxHp, lives, optionLabel('player.respawn', p.respawn), p.iframes, optionLabel('player.treasureOnDeath', p.treasureOnDeath), optionLabel('player.attack', p.attack), p.attackPower),
    enemy('flying', 'F', t('飛行怪')),
    enemy('walking', 'W', t('地面怪')),
    t('地圖：寶物 {0} 個；尖刺 {1} 格；檢查點 {2} 個；補血 {3} 個；起點在第 {4} 格；出口門在第 {5} 格', countChar(r, 'T'), countChar(r, '^'), countChar(r, 'C'), countChar(r, 'H'), start ? start.col : '?', door ? door.col : '?'),
    t('反應物：紅 {0} 個；藍 {1} 個；黃 {2} 個', countChar(r, 'R'), countChar(r, 'B'), countChar(r, 'Y')),
    ...rules().map((x, i) => t('規則 {0}{1}：{2}', i + 1, x.enabled ? '' : t('（停用）'), ruleToText(x))),
  ].join('\n');
}
