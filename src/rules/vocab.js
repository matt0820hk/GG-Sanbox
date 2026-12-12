// Rule cards v2 (advanced mode, D-031): 如果〔條件…〕（和／或）→ 就〔效果…〕.
// Like Clickteam's event editor: conditions on the left, actions on the right, and both lists can grow.
// This file is the whole vocabulary. To add or change what students can write, edit the lists below —
// the panel UI, validation, plain-language text and the runtime engine (src/rules/engine.js) all read from here.
//
// Two kinds of condition (shown as two groups in the menu, so there is only one keyword, 如果):
//   moment — something that just happened (收集到寶物、主角受傷、按下 Q 鍵…). True only at that instant.
//   state  — something that is true right now (寶物數 ≥ 4、主角是金色戰甲…).
// A rule fires when its conditions BECOME true (at a moment, or when a state turns true) — not every frame.
// 'all' (和) = every condition must hold; 'any' (或) = one is enough. One choice per rule (no mixed brackets):
// a mix such as A 和 (B 或 C) is written as two rules.
//
// Rule data (design.rules, at most MAX_RULES):
//   { id, enabled, once, match: 'all' | 'any', if: [{ id, ...params }], then: [{ id, ...params }] }
// v1 rules (v0.6–v0.8: { when, if, then } with exactly one of each) are converted by migrateRule().

import { t, currentLang } from '../i18n.js';

export const MAX_RULES = 12;
export const MAX_CONDS = 4;
export const MAX_EFFECTS = 4;

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

export const OPS = [
  ['>=', '≥'],
  ['<=', '≤'],
  ['==', '='],
];
export const MATCH = { all: t('和'), any: t('或') };
// Player looks for the 'look' effect (sprites: src/textures.js PLAYER_LOOKS). Original designs only.
export const LOOKS = [['base', t('原本樣子')], ['gold', t('金色戰甲')], ['red', t('紅色疾風')], ['shadow', t('紫色暗影')]];
export const COUNTERS = [['score', t('分數')], ['energy', t('能量')]];
// Player height in tiles ("以一格為單位"): 1 = the normal size (0.75 × 1 tile), 2 and 3 scale the sprite and body.
export const PLAYER_SIZES = [[1, t('1 格高')], [2, t('2 格高')], [3, t('3 格高')]];

const ENEMY = [['F', t('飛行怪')], ['W', t('地面怪')]];
const ENEMY_ALL = [['all', t('所有小怪')], ['F', t('飛行怪')], ['W', t('地面怪')]];
const ENEMY_ANY = [['any', t('任何小怪')], ['F', t('飛行怪')], ['W', t('地面怪')]];
const KEYS = [['jump', t('跳躍鍵')], ['attack', t('攻擊鍵')], ['down', t('↓ 或 S')], ['q', 'Q'], ['k', 'K']];
const LEVELS = range(1, 5).map((n) => [n, t('{0} 級', n)]);
const ATTACKS = [['stomp', t('踩頭')], ['melee', t('近戰')], ['shoot', t('射擊')], ['none', t('不攻擊')]];
const HURT_BY = [['any', t('任何原因')], ['spikes', t('尖刺')], ['F', t('飛行怪')], ['W', t('地面怪')]];
// 「接觸」 (D-046): one thing touches another. Only things that move can do the touching (a treasure never moves onto
// anything); what is touched can be any object on the map, including the 反應物 (R / B / Y) and the hero.
export const TOUCH_WHO = [['player', t('主角')], ['enemy', t('任何小怪')], ['F', t('飛行怪')], ['W', t('地面怪')]];
export const TOUCH_WHAT = [
  ['R', t('紅色反應物')],
  ['B', t('藍色反應物')],
  ['Y', t('黃色反應物')],
  ['T', t('寶物')],
  ['H', t('補血包')],
  ['C', t('檢查點')],
  ['^', t('尖刺')],
  ['D', t('出口門')],
  ['player', t('主角')],
  ['enemy', t('任何小怪')],
  ['F', t('飛行怪')],
  ['W', t('地面怪')],
];

/** Options may be plain values or [value, label] pairs. */
export function normOptions(options) {
  return options.map((o) => (Array.isArray(o) ? { value: o[0], label: o[1] } : { value: o, label: String(o) }));
}
const L = (options, v) => (normOptions(options).find((o) => o.value === v) || { label: String(v) }).label;
const O = (op) => L(OPS, op);

// Parameter helpers. kind: 'select' (options) | 'number' (min..max) | 'text' (maxLength).
const sel = (key, options, def, extra = {}) => ({ key, kind: 'select', options, default: def, ...extra });
const op = sel('op', OPS, '>=');
const val = (values, def, suffix) => sel('value', values, def, suffix ? { suffix } : {});
const col = (def, extra = {}) => ({ key: 'col', kind: 'number', min: 1, max: 79, default: def, prefix: t('第'), suffix: t('格'), ...extra });

export const CONDITIONS = [
  // ---- moments: 發生的一刻 ----
  { id: 'start', kind: 'moment', label: t('遊戲開始'), text: () => t('遊戲開始') },
  {
    id: 'touch',
    kind: 'moment',
    label: t('接觸（碰到）'),
    params: [sel('who', TOUCH_WHO, 'player'), sel('what', TOUCH_WHAT, 'R', { prefix: t('碰到') })],
    text: (p) => t('{0}接觸{1}', L(TOUCH_WHO, p.who), L(TOUCH_WHAT, p.what)),
  },
  { id: 'treasure', kind: 'moment', label: t('收集到寶物'), text: () => t('收集到寶物') },
  { id: 'key', kind: 'moment', label: t('取得 KEY'), text: () => t('取得 KEY') },
  { id: 'heart', kind: 'moment', label: t('拾起補血包'), text: () => t('拾起補血包') },
  { id: 'checkpoint', kind: 'moment', label: t('到達檢查點'), text: () => t('到達檢查點') },
  { id: 'jump', kind: 'moment', label: t('主角起跳'), text: () => t('主角起跳') },
  { id: 'press', kind: 'moment', label: t('按下按鍵'), params: [sel('key', KEYS, 'q')], text: (p) => (p.key === 'jump' || p.key === 'attack' ? t('按下{0}', L(KEYS, p.key)) : t('按下 {0} 鍵', L(KEYS, p.key))) },
  { id: 'hurt', kind: 'moment', label: t('主角受傷'), params: [sel('by', HURT_BY, 'any')], text: (p) => (p.by === 'any' ? t('主角受傷') : t('主角被{0}弄傷', L(HURT_BY, p.by))) },
  { id: 'defeat', kind: 'moment', label: t('擊倒小怪'), params: [sel('what', ENEMY_ANY, 'any')], text: (p) => t('擊倒{0}', L(ENEMY_ANY, p.what)) },
  { id: 'death', kind: 'moment', label: t('主角死亡'), text: () => t('主角死亡') },
  { id: 'respawn', kind: 'moment', label: t('主角重生'), text: () => t('主角重生') },
  { id: 'reach', kind: 'moment', label: t('主角走到第 N 格'), params: [col(20)], text: (p) => t('主角走到第 {0} 格', p.col) },
  { id: 'every', kind: 'moment', label: t('每隔 N 秒'), params: [sel('seconds', [1, 2, 3, 5, 10, 15, 20, 30], 10, { suffix: t('秒') })], text: (p) => t('每隔 {0} 秒', p.seconds) },
  // ---- states: 現在的狀態 ----
  { id: 'treasures', kind: 'state', label: t('寶物數'), params: [op, val(range(0, 8), 4)], text: (p) => t('寶物數 {0} {1}', O(p.op), p.value) },
  { id: 'hp', kind: 'state', label: t('主角血量'), params: [op, val(range(1, 5), 1)], text: (p) => t('主角血量 {0} {1}', O(p.op), p.value) },
  { id: 'lives', kind: 'state', label: t('剩餘命數'), params: [op, val(range(0, 5), 1)], text: (p) => t('剩餘命數 {0} {1}', O(p.op), p.value) },
  { id: 'deaths', kind: 'state', label: t('死亡次數'), params: [op, val(range(0, 10), 3)], text: (p) => t('死亡次數 {0} {1}', O(p.op), p.value) },
  { id: 'time', kind: 'state', label: t('時間'), params: [op, val([10, 20, 30, 45, 60, 90, 120, 180], 60, t('秒'))], text: (p) => t('時間 {0} {1} 秒', O(p.op), p.value) },
  { id: 'hasKey', kind: 'state', label: 'KEY', params: [sel('has', [['yes', t('已取得')], ['no', t('未取得')]], 'yes')], text: (p) => (p.has === 'yes' ? t('已取得 KEY') : t('未取得 KEY')) },
  { id: 'counter', kind: 'state', label: t('分數／能量'), params: [sel('name', COUNTERS, 'energy'), op, val(range(0, 20), 3)], text: (p) => `${L(COUNTERS, p.name)} ${O(p.op)} ${p.value}` },
  { id: 'look', kind: 'state', label: t('主角樣子'), params: [sel('look', LOOKS, 'gold')], text: (p) => t('主角是{0}', L(LOOKS, p.look)) },
  { id: 'size', kind: 'state', label: t('主角大小'), params: [op, val([1, 2, 3], 2, t('格高'))], text: (p) => t('主角大小 {0} {1} 格高', O(p.op), p.value) },
  {
    id: 'where',
    kind: 'state',
    label: t('主角位置'),
    params: [col(40), sel('side', [['right', t('或以右')], ['left', t('以左')]], 'right')],
    text: (p) => t('主角在第 {0} 格{1}', p.col, p.side === 'right' ? t('或以右') : t('以左')),
  },
  { id: 'ground', kind: 'state', label: t('主角在地上／空中'), params: [sel('on', [['ground', t('在地上')], ['air', t('在空中')]], 'air')], text: (p) => (p.on === 'ground' ? t('主角在地上') : t('主角在空中')) },
  { id: 'enemies', kind: 'state', label: t('場上小怪數目'), params: [sel('who', ENEMY_ALL, 'all'), op, val(range(0, 10), 0)], text: (p) => t('場上{0}數目 {1} {2}', L(ENEMY_ALL, p.who), O(p.op), p.value) },
];

const SPAWN_WHERE = [['player', t('主角附近')], ['door', t('出口門附近')], ['col', t('第 N 格')]];
const TELEPORT_TO = [['start', t('起點')], ['checkpoint', t('最近的檢查點')], ['col', t('第 N 格')]];
const ESPEED = [['slow', t('慢')], ['normal', t('正常')], ['fast', t('快')]];
const ESIZE = [[1, t('原本大小')], [2, t('2 倍大')], [3, t('3 倍大')]];
const HP_AMOUNT = [['+1', '+1'], ['-1', '−1'], ['full', t('回滿')]];
const HOW = [['add', t('加')], ['sub', t('減')], ['set', t('變成')]];

export const EFFECTS = [
  // ---- 主角 ----
  { id: 'look', group: t('主角'), label: t('主角變身（換樣子）'), params: [sel('look', LOOKS, 'gold')], text: (p) => (p.look === 'base' ? t('主角變回原本樣子') : t('主角變成{0}', L(LOOKS, p.look))) },
  { id: 'size', group: t('主角'), label: t('主角變大／變細'), params: [sel('size', PLAYER_SIZES, 2)], text: (p) => t('主角變成 {0} 格高', p.size) },
  { id: 'pspeed', group: t('主角'), label: t('主角移動速度'), params: [sel('level', LEVELS, 5)], text: (p) => t('主角移動速度變成 {0} 級', p.level) },
  { id: 'pjump', group: t('主角'), label: t('主角跳躍力'), params: [sel('level', LEVELS, 5)], text: (p) => t('主角跳躍力變成 {0} 級', p.level) },
  { id: 'pattack', group: t('主角'), label: t('主角攻擊方式'), params: [sel('attack', ATTACKS, 'shoot')], text: (p) => t('主角攻擊方式變成{0}', L(ATTACKS, p.attack)) },
  { id: 'bounce', group: t('主角'), label: t('主角彈起'), params: [sel('power', [['low', t('低')], ['mid', t('中')], ['high', t('高')]], 'mid')], text: (p) => t('主角彈起（{0}）', L([['low', t('低')], ['mid', t('中')], ['high', t('高')]], p.power)) },
  { id: 'star', group: t('主角'), label: t('主角無敵'), params: [sel('seconds', [3, 5, 10], 5, { suffix: t('秒') })], text: (p) => t('主角無敵 {0} 秒（碰到小怪會打倒牠）', p.seconds) },
  { id: 'hp', group: t('主角'), label: t('主角血量'), params: [sel('amount', HP_AMOUNT, '+1')], text: (p) => (p.amount === 'full' ? t('主角回滿血') : p.amount === '-1' ? t('主角扣 1 血') : t('主角補 1 血')) },
  { id: 'life', group: t('主角'), label: t('主角加 1 條命'), text: () => t('主角加 1 條命') },
  {
    id: 'teleport',
    group: t('主角'),
    label: t('主角傳送'),
    params: [sel('to', TELEPORT_TO, 'start'), col(40, { showIf: (p) => p.to === 'col' })],
    text: (p) => t('主角傳送到{0}', p.to === 'col' ? t('第 {0} 格', p.col) : L(TELEPORT_TO, p.to)),
  },
  { id: 'reset', group: t('主角'), label: t('主角回復原狀'), text: () => t('主角回復原狀（樣子、大小、速度、跳躍、攻擊）') },
  { id: 'kill', group: t('主角'), label: t('主角死亡'), text: () => t('主角死亡') },
  // ---- 小怪 ----
  {
    id: 'spawn',
    group: t('小怪'),
    label: t('生成小怪'),
    params: [sel('what', ENEMY, 'F'), sel('count', [1, 2, 3], 1, { suffix: t('隻') }), sel('where', SPAWN_WHERE, 'player'), col(40, { showIf: (p) => p.where === 'col' })],
    text: (p) => t('在{0}生成 {1} 隻{2}', p.where === 'col' ? t('第 {0} 格', p.col) : L(SPAWN_WHERE, p.where), p.count, L(ENEMY, p.what)),
  },
  { id: 'espeed', group: t('小怪'), label: t('小怪速度'), params: [sel('who', ENEMY_ALL, 'all'), sel('level', ESPEED, 'fast')], text: (p) => t('{0}變成{1}速', L(ENEMY_ALL, p.who), L(ESPEED, p.level)) },
  { id: 'esize', group: t('小怪'), label: t('小怪大小'), params: [sel('who', ENEMY_ALL, 'all'), sel('size', ESIZE, 2)], text: (p) => (p.size === 1 ? t('{0}變回原本大小', L(ENEMY_ALL, p.who)) : t('{0}變成 {1} 倍大', L(ENEMY_ALL, p.who), p.size)) },
  { id: 'freeze', group: t('小怪'), label: t('所有小怪停住'), params: [sel('seconds', [2, 3, 5], 3, { suffix: t('秒') })], text: (p) => t('所有小怪停住 {0} 秒', p.seconds) },
  { id: 'eclear', group: t('小怪'), label: t('移走小怪'), params: [sel('who', ENEMY_ALL, 'all')], text: (p) => t('移走場上的{0}', L(ENEMY_ALL, p.who)) },
  // ---- 畫面 ----
  { id: 'hint', group: t('畫面'), label: t('顯示提示'), params: [{ key: 'text', kind: 'text', maxLength: 40, default: t('上層還有寶物') }], text: (p) => t('顯示提示「{0}」', p.text) },
  { id: 'glow', group: t('畫面'), label: t('剩下的寶物發光'), params: [sel('seconds', [3, 5, 10], 5, { suffix: t('秒') })], text: (p) => t('剩下的寶物發光 {0} 秒', p.seconds) },
  { id: 'shake', group: t('畫面'), label: t('畫面震動'), params: [sel('power', [['light', t('輕')], ['strong', t('強')]], 'light')], text: (p) => t('畫面{0}震動', p.power === 'strong' ? t('強烈') : t('輕輕')) },
  // ---- 分數／能量 ----
  {
    id: 'counter',
    group: t('分數／能量'),
    label: t('改變分數／能量'),
    params: [sel('name', COUNTERS, 'energy'), sel('how', HOW, 'add'), val(range(0, 10), 1)],
    text: (p) => `${L(COUNTERS, p.name)}${p.how === 'set' ? t('變成 {0}', p.value) : `${L(HOW, p.how)} ${p.value}`}`,
  },
];

export const COND_GROUPS = [
  { label: t('發生的一刻'), kind: 'moment' },
  { label: t('現在的狀態'), kind: 'state' },
];
export const EFFECT_GROUPS = [t('主角'), t('小怪'), t('畫面'), t('分數／能量')];

const byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]));
export const COND = byId(CONDITIONS);
export const EFFECT = byId(EFFECTS);

export const isMoment = (c) => !!COND[c.id] && COND[c.id].kind === 'moment';

function itemFor(def, id) {
  const item = { id };
  if (def) for (const p of def.params || []) item[p.key] = p.default;
  return item;
}
/** A condition / effect with default parameters. */
export const condFor = (id) => itemFor(COND[id], id);
export const effectFor = (id) => itemFor(EFFECT[id], id);

export function defaultRule() {
  return {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    enabled: true,
    once: true,
    match: 'all',
    if: [condFor('treasure')], // one condition: 「和／或」 shows only after 「＋ 加條件」 (owner 2026-12-12, D-046)
    then: [effectFor('hint')],
  };
}

/** Keep only the fields that each condition / effect actually uses (drops junk from callers). */
function cleanItem(def, item) {
  const out = { id: item && item.id };
  if (def) for (const p of def.params || []) if (item[p.key] !== undefined) out[p.key] = item[p.key];
  return out;
}

export function cleanRule(r) {
  return {
    id: r.id,
    enabled: r.enabled,
    once: r.once,
    match: r.match,
    if: (Array.isArray(r.if) ? r.if : []).map((c) => cleanItem(COND[c && c.id], c || {})),
    then: (Array.isArray(r.then) ? r.then : []).map((e) => cleanItem(EFFECT[e && e.id], e || {})),
  };
}

function paramOk(p, v) {
  if (p.kind === 'select') return normOptions(p.options).some((o) => o.value === v);
  if (p.kind === 'number') return Number.isInteger(v) && v >= p.min && v <= p.max;
  if (p.kind === 'text') return typeof v === 'string' && v.trim().length > 0 && v.length <= p.maxLength;
  return false;
}

function itemError(def, item, unknown) {
  if (!def) return unknown;
  for (const p of def.params || []) {
    if (p.showIf && !p.showIf(item)) continue;
    if (!paramOk(p, item[p.key])) return t('「{0}」的設定不正確', def.label);
  }
  return null;
}

/** Returns null when valid, otherwise a student-facing reason. */
export function validateRule(r) {
  if (!r || typeof r !== 'object') return t('規則格式不正確');
  if (typeof r.once !== 'boolean' || typeof r.enabled !== 'boolean' || !MATCH[r.match]) return t('規則格式不正確');
  if (!Array.isArray(r.if) || r.if.length < 1 || r.if.length > MAX_CONDS) return t('每張規則卡要有 1 至 {0} 個條件', MAX_CONDS);
  if (!Array.isArray(r.then) || r.then.length < 1 || r.then.length > MAX_EFFECTS) return t('每張規則卡要有 1 至 {0} 個效果', MAX_EFFECTS);
  for (const c of r.if) {
    const err = itemError(COND[c && c.id], c, t('未知的條件'));
    if (err) return err;
  }
  for (const e of r.then) {
    const err = itemError(EFFECT[e && e.id], e, t('未知的效果'));
    if (err) return err;
  }
  return null;
}

export const condText = (c) => (COND[c.id] ? COND[c.id].text(c) : String(c.id));
export const effectText = (e) => (EFFECT[e.id] ? EFFECT[e.id].text(e) : String(e.id));

/** Plain-language sentence, e.g. 「如果收集到寶物，而且寶物數 ≥ 4，就主角變成 2 格高，同時主角變成金色戰甲（只觸發一次）」. */
// English: the parts sit inside one sentence, so "Collects a treasure" → "collects a treasure" (not "KEY", "HP").
const inSentence = (s) => (currentLang() === 'en' && /^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

export function ruleToText(r) {
  const rr = migrateRule(r);
  const conds = rr.if.map((c) => inSentence(condText(c))).join(rr.match === 'any' ? t('，或者') : t('，而且'));
  const effects = rr.then.map((e) => inSentence(effectText(e))).join(t('，同時'));
  return t('如果{0}，就{1}{2}', conds, effects, rr.once ? t('（只觸發一次）') : t('（每次都觸發）'));
}

/** A warning shown under a card when it can (almost) never fire; null when fine. */
export function ruleWarning(r) {
  if (r.match === 'all' && r.if.filter(isMoment).length >= 2) {
    return t('兩件「一刻」的事很少在同一刻發生：試試把「和」改成「或」，或者把其中一個改成「現在的狀態」。');
  }
  return null;
}

// ---------- v1 → v2 (v0.6–v0.8 saves and playtest sessions) ----------

const V1_EVENT = { start: 'start', treasure: 'treasure', key: 'key', hurt: 'hurt', death: 'death', respawn: 'respawn', defeat: 'defeat', checkpoint: 'checkpoint', reach: 'reach', every: 'every' };

/** Convert a v1 rule ({ when, if, then } objects) to v2; v2 rules are returned unchanged. */
export function migrateRule(r) {
  if (!r || typeof r !== 'object' || !r.when) return r;
  const w = r.when;
  const first = condFor(V1_EVENT[w.event] || w.event);
  if (w.event === 'reach') first.col = w.col;
  if (w.event === 'every') first.seconds = w.seconds;
  const conds = [first];
  const c = r.if || {};
  if (['treasures', 'lives', 'hp', 'deaths', 'time'].includes(c.cond)) conds.push({ id: c.cond, op: c.op, value: c.value });
  else if (c.cond === 'hasKey' || c.cond === 'noKey') conds.push({ id: 'hasKey', has: c.cond === 'hasKey' ? 'yes' : 'no' });
  const t = r.then || {};
  let eff;
  if (t.action === 'heal') eff = { id: 'hp', amount: t.amount === 'full' ? 'full' : '+1' };
  else if (t.action === 'speed') eff = { id: 'espeed', who: t.what, level: t.level };
  else {
    eff = { ...t, id: t.action };
    delete eff.action;
  }
  return { id: r.id, enabled: r.enabled !== false, once: r.once !== false, match: 'all', if: conds, then: [eff] };
}
