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

export const MAX_RULES = 12;
export const MAX_CONDS = 4;
export const MAX_EFFECTS = 4;

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

export const OPS = [
  ['>=', '≥'],
  ['<=', '≤'],
  ['==', '='],
];
export const MATCH = { all: '和', any: '或' };
// Player looks for the 'look' effect (sprites: src/textures.js PLAYER_LOOKS). Original designs only.
export const LOOKS = [['base', '原本樣子'], ['gold', '金色戰甲'], ['red', '紅色疾風'], ['shadow', '紫色暗影']];
export const COUNTERS = [['score', '分數'], ['energy', '能量']];
// Player height in tiles ("以一格為單位"): 1 = the normal size (0.75 × 1 tile), 2 and 3 scale the sprite and body.
export const PLAYER_SIZES = [[1, '1 格高'], [2, '2 格高'], [3, '3 格高']];

const ENEMY = [['F', '飛行怪'], ['W', '地面怪']];
const ENEMY_ALL = [['all', '所有小怪'], ['F', '飛行怪'], ['W', '地面怪']];
const ENEMY_ANY = [['any', '任何小怪'], ['F', '飛行怪'], ['W', '地面怪']];
const KEYS = [['jump', '跳躍鍵'], ['attack', '攻擊鍵'], ['down', '↓ 或 S'], ['q', 'Q'], ['k', 'K']];
const LEVELS = range(1, 5).map((n) => [n, `${n} 級`]);
const ATTACKS = [['stomp', '踩頭'], ['melee', '近戰'], ['shoot', '射擊'], ['none', '不攻擊']];
const HURT_BY = [['any', '任何原因'], ['spikes', '尖刺'], ['F', '飛行怪'], ['W', '地面怪']];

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
const col = (def, extra = {}) => ({ key: 'col', kind: 'number', min: 1, max: 79, default: def, prefix: '第', suffix: '格', ...extra });

export const CONDITIONS = [
  // ---- moments: 發生的一刻 ----
  { id: 'start', kind: 'moment', label: '遊戲開始', text: () => '遊戲開始' },
  { id: 'treasure', kind: 'moment', label: '收集到寶物', text: () => '收集到寶物' },
  { id: 'key', kind: 'moment', label: '取得 KEY', text: () => '取得 KEY' },
  { id: 'heart', kind: 'moment', label: '拾起補血包', text: () => '拾起補血包' },
  { id: 'checkpoint', kind: 'moment', label: '到達檢查點', text: () => '到達檢查點' },
  { id: 'jump', kind: 'moment', label: '主角起跳', text: () => '主角起跳' },
  { id: 'press', kind: 'moment', label: '按下按鍵', params: [sel('key', KEYS, 'q')], text: (p) => (p.key === 'jump' || p.key === 'attack' ? `按下${L(KEYS, p.key)}` : `按下 ${L(KEYS, p.key)} 鍵`) },
  { id: 'hurt', kind: 'moment', label: '主角受傷', params: [sel('by', HURT_BY, 'any')], text: (p) => (p.by === 'any' ? '主角受傷' : `主角被${L(HURT_BY, p.by)}弄傷`) },
  { id: 'defeat', kind: 'moment', label: '擊倒小怪', params: [sel('what', ENEMY_ANY, 'any')], text: (p) => `擊倒${L(ENEMY_ANY, p.what)}` },
  { id: 'death', kind: 'moment', label: '主角死亡', text: () => '主角死亡' },
  { id: 'respawn', kind: 'moment', label: '主角重生', text: () => '主角重生' },
  { id: 'reach', kind: 'moment', label: '主角走到第 N 格', params: [col(20)], text: (p) => `主角走到第 ${p.col} 格` },
  { id: 'every', kind: 'moment', label: '每隔 N 秒', params: [sel('seconds', [1, 2, 3, 5, 10, 15, 20, 30], 10, { suffix: '秒' })], text: (p) => `每隔 ${p.seconds} 秒` },
  // ---- states: 現在的狀態 ----
  { id: 'treasures', kind: 'state', label: '寶物數', params: [op, val(range(0, 8), 4)], text: (p) => `寶物數 ${O(p.op)} ${p.value}` },
  { id: 'hp', kind: 'state', label: '主角血量', params: [op, val(range(1, 5), 1)], text: (p) => `主角血量 ${O(p.op)} ${p.value}` },
  { id: 'lives', kind: 'state', label: '剩餘命數', params: [op, val(range(0, 5), 1)], text: (p) => `剩餘命數 ${O(p.op)} ${p.value}` },
  { id: 'deaths', kind: 'state', label: '死亡次數', params: [op, val(range(0, 10), 3)], text: (p) => `死亡次數 ${O(p.op)} ${p.value}` },
  { id: 'time', kind: 'state', label: '時間', params: [op, val([10, 20, 30, 45, 60, 90, 120, 180], 60, '秒')], text: (p) => `時間 ${O(p.op)} ${p.value} 秒` },
  { id: 'hasKey', kind: 'state', label: 'KEY', params: [sel('has', [['yes', '已取得'], ['no', '未取得']], 'yes')], text: (p) => (p.has === 'yes' ? '已取得 KEY' : '未取得 KEY') },
  { id: 'counter', kind: 'state', label: '分數／能量', params: [sel('name', COUNTERS, 'energy'), op, val(range(0, 20), 3)], text: (p) => `${L(COUNTERS, p.name)} ${O(p.op)} ${p.value}` },
  { id: 'look', kind: 'state', label: '主角樣子', params: [sel('look', LOOKS, 'gold')], text: (p) => `主角是${L(LOOKS, p.look)}` },
  { id: 'size', kind: 'state', label: '主角大小', params: [op, val([1, 2, 3], 2, '格高')], text: (p) => `主角大小 ${O(p.op)} ${p.value} 格高` },
  {
    id: 'where',
    kind: 'state',
    label: '主角位置',
    params: [col(40), sel('side', [['right', '或以右'], ['left', '以左']], 'right')],
    text: (p) => `主角在第 ${p.col} 格${p.side === 'right' ? '或以右' : '以左'}`,
  },
  { id: 'ground', kind: 'state', label: '主角在地上／空中', params: [sel('on', [['ground', '在地上'], ['air', '在空中']], 'air')], text: (p) => (p.on === 'ground' ? '主角在地上' : '主角在空中') },
  { id: 'enemies', kind: 'state', label: '場上小怪數目', params: [sel('who', ENEMY_ALL, 'all'), op, val(range(0, 10), 0)], text: (p) => `場上${L(ENEMY_ALL, p.who)}數目 ${O(p.op)} ${p.value}` },
];

const SPAWN_WHERE = [['player', '主角附近'], ['door', '出口門附近'], ['col', '第 N 格']];
const TELEPORT_TO = [['start', '起點'], ['checkpoint', '最近的檢查點'], ['col', '第 N 格']];
const ESPEED = [['slow', '慢'], ['normal', '正常'], ['fast', '快']];
const ESIZE = [[1, '原本大小'], [2, '2 倍大'], [3, '3 倍大']];
const HP_AMOUNT = [['+1', '+1'], ['-1', '−1'], ['full', '回滿']];
const HOW = [['add', '加'], ['sub', '減'], ['set', '變成']];

export const EFFECTS = [
  // ---- 主角 ----
  { id: 'look', group: '主角', label: '主角變身（換樣子）', params: [sel('look', LOOKS, 'gold')], text: (p) => (p.look === 'base' ? '主角變回原本樣子' : `主角變成${L(LOOKS, p.look)}`) },
  { id: 'size', group: '主角', label: '主角變大／變細', params: [sel('size', PLAYER_SIZES, 2)], text: (p) => `主角變成 ${p.size} 格高` },
  { id: 'pspeed', group: '主角', label: '主角移動速度', params: [sel('level', LEVELS, 5)], text: (p) => `主角移動速度變成 ${p.level} 級` },
  { id: 'pjump', group: '主角', label: '主角跳躍力', params: [sel('level', LEVELS, 5)], text: (p) => `主角跳躍力變成 ${p.level} 級` },
  { id: 'pattack', group: '主角', label: '主角攻擊方式', params: [sel('attack', ATTACKS, 'shoot')], text: (p) => `主角攻擊方式變成${L(ATTACKS, p.attack)}` },
  { id: 'bounce', group: '主角', label: '主角彈起', params: [sel('power', [['low', '低'], ['mid', '中'], ['high', '高']], 'mid')], text: (p) => `主角彈起（${L([['low', '低'], ['mid', '中'], ['high', '高']], p.power)}）` },
  { id: 'star', group: '主角', label: '主角無敵', params: [sel('seconds', [3, 5, 10], 5, { suffix: '秒' })], text: (p) => `主角無敵 ${p.seconds} 秒（碰到小怪會打倒牠）` },
  { id: 'hp', group: '主角', label: '主角血量', params: [sel('amount', HP_AMOUNT, '+1')], text: (p) => (p.amount === 'full' ? '主角回滿血' : p.amount === '-1' ? '主角扣 1 血' : '主角補 1 血') },
  { id: 'life', group: '主角', label: '主角加 1 條命', text: () => '主角加 1 條命' },
  {
    id: 'teleport',
    group: '主角',
    label: '主角傳送',
    params: [sel('to', TELEPORT_TO, 'start'), col(40, { showIf: (p) => p.to === 'col' })],
    text: (p) => `主角傳送到${p.to === 'col' ? `第 ${p.col} 格` : L(TELEPORT_TO, p.to)}`,
  },
  { id: 'reset', group: '主角', label: '主角回復原狀', text: () => '主角回復原狀（樣子、大小、速度、跳躍、攻擊）' },
  { id: 'kill', group: '主角', label: '主角死亡', text: () => '主角死亡' },
  // ---- 小怪 ----
  {
    id: 'spawn',
    group: '小怪',
    label: '生成小怪',
    params: [sel('what', ENEMY, 'F'), sel('count', [1, 2, 3], 1, { suffix: '隻' }), sel('where', SPAWN_WHERE, 'player'), col(40, { showIf: (p) => p.where === 'col' })],
    text: (p) => `在${p.where === 'col' ? `第 ${p.col} 格` : L(SPAWN_WHERE, p.where)}生成 ${p.count} 隻${L(ENEMY, p.what)}`,
  },
  { id: 'espeed', group: '小怪', label: '小怪速度', params: [sel('who', ENEMY_ALL, 'all'), sel('level', ESPEED, 'fast')], text: (p) => `${L(ENEMY_ALL, p.who)}變成${L(ESPEED, p.level)}速` },
  { id: 'esize', group: '小怪', label: '小怪大小', params: [sel('who', ENEMY_ALL, 'all'), sel('size', ESIZE, 2)], text: (p) => (p.size === 1 ? `${L(ENEMY_ALL, p.who)}變回原本大小` : `${L(ENEMY_ALL, p.who)}變成 ${p.size} 倍大`) },
  { id: 'freeze', group: '小怪', label: '所有小怪停住', params: [sel('seconds', [2, 3, 5], 3, { suffix: '秒' })], text: (p) => `所有小怪停住 ${p.seconds} 秒` },
  { id: 'eclear', group: '小怪', label: '移走小怪', params: [sel('who', ENEMY_ALL, 'all')], text: (p) => `移走場上的${L(ENEMY_ALL, p.who)}` },
  // ---- 畫面 ----
  { id: 'hint', group: '畫面', label: '顯示提示', params: [{ key: 'text', kind: 'text', maxLength: 20, default: '上層還有寶物' }], text: (p) => `顯示提示「${p.text}」` },
  { id: 'glow', group: '畫面', label: '剩下的寶物發光', params: [sel('seconds', [3, 5, 10], 5, { suffix: '秒' })], text: (p) => `剩下的寶物發光 ${p.seconds} 秒` },
  { id: 'shake', group: '畫面', label: '畫面震動', params: [sel('power', [['light', '輕'], ['strong', '強']], 'light')], text: (p) => `畫面${p.power === 'strong' ? '強烈' : '輕輕'}震動` },
  // ---- 分數／能量 ----
  {
    id: 'counter',
    group: '分數／能量',
    label: '改變分數／能量',
    params: [sel('name', COUNTERS, 'energy'), sel('how', HOW, 'add'), val(range(0, 10), 1)],
    text: (p) => `${L(COUNTERS, p.name)}${p.how === 'set' ? `變成 ${p.value}` : `${L(HOW, p.how)} ${p.value}`}`,
  },
];

export const COND_GROUPS = [
  { label: '發生的一刻', kind: 'moment' },
  { label: '現在的狀態', kind: 'state' },
];
export const EFFECT_GROUPS = ['主角', '小怪', '畫面', '分數／能量'];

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
    if: [condFor('treasure'), condFor('treasures')],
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
    if (!paramOk(p, item[p.key])) return `「${def.label}」的設定不正確`;
  }
  return null;
}

/** Returns null when valid, otherwise a student-facing reason. */
export function validateRule(r) {
  if (!r || typeof r !== 'object') return '規則格式不正確';
  if (typeof r.once !== 'boolean' || typeof r.enabled !== 'boolean' || !MATCH[r.match]) return '規則格式不正確';
  if (!Array.isArray(r.if) || r.if.length < 1 || r.if.length > MAX_CONDS) return `每張規則卡要有 1 至 ${MAX_CONDS} 個條件`;
  if (!Array.isArray(r.then) || r.then.length < 1 || r.then.length > MAX_EFFECTS) return `每張規則卡要有 1 至 ${MAX_EFFECTS} 個效果`;
  for (const c of r.if) {
    const err = itemError(COND[c && c.id], c, '未知的條件');
    if (err) return err;
  }
  for (const e of r.then) {
    const err = itemError(EFFECT[e && e.id], e, '未知的效果');
    if (err) return err;
  }
  return null;
}

export const condText = (c) => (COND[c.id] ? COND[c.id].text(c) : String(c.id));
export const effectText = (e) => (EFFECT[e.id] ? EFFECT[e.id].text(e) : String(e.id));

/** Plain-language sentence, e.g. 「如果收集到寶物，而且寶物數 ≥ 4，就主角變成 2 格高，同時主角變成金色戰甲（只觸發一次）」. */
export function ruleToText(r) {
  const rr = migrateRule(r);
  const conds = rr.if.map(condText).join(rr.match === 'any' ? '，或者' : '，而且');
  const effects = rr.then.map(effectText).join('，同時');
  return `如果${conds}，就${effects}${rr.once ? '（只觸發一次）' : '（每次都觸發）'}`;
}

/** A warning shown under a card when it can (almost) never fire; null when fine. */
export function ruleWarning(r) {
  if (r.match === 'all' && r.if.filter(isMoment).length >= 2) {
    return '兩件「一刻」的事很少在同一刻發生：試試把「和」改成「或」，或者把其中一個改成「現在的狀態」。';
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
