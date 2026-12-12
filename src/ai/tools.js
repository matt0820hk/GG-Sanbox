// G-Bot (D-038): what the AI sees and what it may do.
//   context(game, mode) — the student's current design as plain text for the model (headings in English: they are for
//                         the model only; names and labels follow the interface language).
//   runTool(game, name, args) — the「幫我改」tools. Every change goes through src/design/ops.js or src/tower/ops.js
//                         with source 'ai', so it is validated like a student's change and logged.
//   snapshot(game) / changesBetween(game, before, after) — the list of changes shown under G-Bot's reply (the same
//                         wording as 「比較版本」) and the cells to highlight on the map.
// The tool definitions the model is given live on the server: supabase/functions/_shared/ggzai.js (same names).

import { state } from '../state.js';
import * as design from '../design/ops.js';
import * as tower from '../tower/ops.js';
import { ROW_UI } from '../ui/bubbles.js';
import { getPath } from '../config.js';
import { countChar, findChar } from '../levels.js';
import { CONDITIONS, EFFECTS, normOptions, ruleToText, MAX_RULES } from '../rules/vocab.js';
import { SIZE, MAX_FLOORS, LOOKS, LOOK_NAME, MONSTER_COLORS, LIMITS, monsterChars, monsterOf, monsterName, floorCount, fight, findInTower } from '../tower/design.js';
import { diffDesigns } from '../compare.js';
import { diffTowers } from '../tower/compare.js';
import { loadSessions } from '../telemetry.js';
import { CAUSE_LABELS } from '../scenes/EndScene.js';
import { t } from '../i18n.js';

const clone = (x) => JSON.parse(JSON.stringify(x));
const WHO = { player: t('主角'), flying: t('飛行怪'), walking: t('地面怪') };

// ---------- the design as text ----------

/** 0,1,2,…,8 → "0–8"; other lists as "a | b | c". */
function valueList(values) {
  const ints = values.every((v) => Number.isInteger(v));
  if (ints && values.length > 3 && values.every((v, i) => i === 0 || v === values[i - 1] + 1)) return `${values[0]}–${values[values.length - 1]}`;
  return values.join(' | ');
}

/** A slider setting ('steps'): the student sees levels 1..n, not the numbers. */
const levelOf = (ui, v) => (ui && ui.kind === 'steps' && ui.values.includes(v) ? `level ${ui.values.indexOf(v) + 1} of ${ui.values.length}` : null);

function settingLine(key, cur) {
  const ui = ROW_UI[key];
  const who = WHO[key.split('.')[0]] || '';
  let allowed;
  if (ui.options) allowed = ui.options.map((o) => `${o[0]}=${o[2] || o[1]}`).join(' | ');
  else if (ui.kind === 'steps') allowed = `${ui.values.map((v, i) => `${v} (level ${i + 1})`).join(' | ')}; level 1 = ${ui.low}, level ${ui.values.length} = ${ui.high}`;
  else allowed = valueList(ui.values);
  const level = levelOf(ui, cur);
  return `- ${key} (${who} · ${ui.label}) = ${cur}${level ? ` (${level})` : ''}; allowed: ${allowed}`;
}

/** Runs of one tile type in each row: "row 15: ground 0–19, 23–44". */
function tileRuns(rows) {
  const out = [];
  const names = { '#': t('地面'), '=': t('平台'), '^': t('尖刺') };
  rows.forEach((line, row) => {
    const runs = {};
    let c = 0;
    while (c < line.length) {
      const ch = line[c];
      if (!names[ch]) {
        c += 1;
        continue;
      }
      let e = c;
      while (e + 1 < line.length && line[e + 1] === ch) e += 1;
      (runs[ch] ??= []).push(c === e ? `${c}` : `${c}–${e}`);
      c = e + 1;
    }
    const parts = Object.entries(runs).map(([ch, r]) => `${names[ch]} ${r.join(', ')}`);
    if (parts.length) out.push(`row ${row}: ${parts.join('; ')}`);
  });
  return out;
}

function objectList(rows) {
  const names = { P: t('起點'), D: t('出口門'), T: t('寶物'), C: t('檢查點'), H: t('補血'), F: t('飛行怪'), W: t('地面怪'), R: t('紅色反應物'), B: t('藍色反應物'), Y: t('黃色反應物') };
  const at = {};
  rows.forEach((line, row) => [...line].forEach((ch, col) => names[ch] && (at[ch] ??= []).push(`(${col},${row})`)));
  return Object.entries(names)
    .filter(([ch]) => at[ch])
    .map(([ch, n]) => `- ${ch} ${n} ×${at[ch].length}: ${at[ch].join(' ')}`);
}

function paramText(p) {
  if (p.kind === 'select') {
    const opts = normOptions(p.options);
    const values = opts.map((o) => o.value);
    const plain = opts.every((o) => String(o.value) === o.label || o.label === `${o.value}`);
    return `${p.key}: ${plain || values.every((v) => Number.isInteger(v)) ? valueList(values) : opts.map((o) => `${o.value}=${o.label}`).join(' | ')}`;
  }
  if (p.kind === 'number') return `${p.key}: ${p.min}–${p.max}`;
  return `${p.key}: text (max ${p.maxLength} characters)`;
}

function vocabLines() {
  const item = (x) => `- ${x.id}: ${x.label}${x.params && x.params.length ? ` [${x.params.map(paramText).join('; ')}]` : ''}`;
  return [
    'Rule-card vocabulary for add_rule (use these ids and parameter values only):',
    'Conditions — moments (something happens):',
    ...CONDITIONS.filter((c) => c.kind === 'moment').map(item),
    'Conditions — states (true while…):',
    ...CONDITIONS.filter((c) => c.kind === 'state').map(item),
    'Effects:',
    ...EFFECTS.map(item),
    `A card: if [1–4 conditions, joined by match "all" (and) or "any" (or)] then [1–4 effects]; once = fire only once. At most ${MAX_RULES} cards.`,
  ];
}

// D-044 / D-045: what the player said they felt, and where they pointed on the map. They did not say why: working
// that out is the student's job (G-Bot's 問我 rule 7 asks for it; agents/gg-zai.md).
const FEEL_EN = { hard: 'too hard', ok: 'just right', easy: 'too easy' };
function feelText(s, where) {
  if (!FEEL_EN[s.feel]) return '';
  const spots = (Array.isArray(s.feelSpots) ? s.feelSpots : []).map(where).join('; ');
  return ` The player said it felt ${FEEL_EN[s.feel]}${spots ? ` and pointed at ${spots} (asked "${{ hard: 'where was it hardest', ok: 'where was it most fun', easy: 'where was it too easy' }[s.feel]}?")` : ''}; they did not say why.`;
}

const lastSession = (game) => {
  const me = state.design.designerId;
  const mine = loadSessions().filter((s) => (s.gameMode === 'tower' ? 'tower' : 'platform') === game && s.designerId === me);
  return { last: mine[mine.length - 1] || null, count: mine.length };
};

function platformPlaytest() {
  const { last, count } = lastSession('platform');
  if (!last) return ['Playtests: none yet.'];
  const s = last.summary;
  const outcome = { clear: t('通關'), gameover: 'Game Over', restart: t('中途重來'), quit: t('中途離開') }[s.outcome] || s.outcome;
  const causes = Object.entries(s.deathCauses || {}).map(([c, n]) => `${CAUSE_LABELS[c] || c} ×${n}`).join(', ') || '—';
  return [
    `Playtests so far: ${count}. Last one: design v${last.designVersion}, ${last.mode === 'peer' ? 'played by a classmate' : 'played by the student'}, result ${outcome}, time ${Math.round(s.totalTime)} s, deaths ${s.deaths} (causes: ${causes}), treasures ${s.maxTreasures}/8${s.furthestCol != null ? `, furthest column ${s.furthestCol}` : ''}${s.stops ? `, stopped to hesitate ${s.stops} times` : ''}.${feelText(last, (p) => `column ${p.col} row ${p.row}`)}`,
  ];
}

function platformContext(mode) {
  const c = state.design.config;
  const rows = state.design.levels[1];
  const rules = design.listRules();
  return [
    'GAME: 2D platformer, one level. Goal: collect all 8 treasures → the KEY appears → reach the exit door.',
    `MAP: ${rows[0].length} columns (0 = left) × ${rows.length} rows (0 = top). Ground is rows 15–16; the player stands on row 14. "=" platforms can be jumped up through. A jump reaches about 3–4 rows up.`,
    'Legend: . empty | # ground | = platform | ^ spikes | P start | D exit door | T treasure | C checkpoint | H heal | F flying enemy | W walking enemy | R / B / Y red / blue / yellow 反應物 (a button: does nothing by itself; rule cards with 「接觸」 react when something touches it; not solid)',
    'Objects (col,row):',
    ...objectList(rows),
    'Tiles by row:',
    ...tileRuns(rows),
    `Counts: treasures ${countChar(rows, 'T')}/8, spikes ${countChar(rows, '^')}, checkpoints ${countChar(rows, 'C')}, heals ${countChar(rows, 'H')}. Start at column ${(findChar(rows, 'P') || {}).col}, door at column ${(findChar(rows, 'D') || {}).col}.`,
    'SETTINGS (one value from "allowed" only; enemy settings apply to every enemy of that type):',
    ...Object.keys(ROW_UI).map((k) => settingLine(k, getPath(c, k))),
    `RULE CARDS (${rules.length}/${MAX_RULES}):`,
    ...(rules.length ? rules.map((r, i) => `${i + 1}. ${r.enabled ? '' : '(off) '}${ruleToText(r)}`) : ['(none)']),
    ...(mode === 'build' ? vocabLines() : []),
    'PLAYTEST DATA:',
    ...platformPlaytest(),
  ].join('\n');
}

function towerPlaytest() {
  const { last, count } = lastSession('tower');
  if (!last) return ['Playtests: none yet.'];
  const s = last.summary;
  const cfg = state.tower.config;
  const outcome = { clear: t('通關'), restart: t('中途重來'), quit: t('中途離開') }[s.outcome] || s.outcome;
  const refused = Object.entries(s.refusedBy || {}).map(([k, n]) => `${monsterOf(cfg, k) ? monsterName(cfg, k) : k} ×${n}`).join(', ');
  return [
    `Playtests so far: ${count}. Last one: design v${last.designVersion}, ${last.mode === 'peer' ? 'played by a classmate' : 'played by the student'}, result ${outcome}, time ${Math.round(s.totalTime)} s, highest floor ${s.topFloor}, fights ${s.fights}, could not win ${s.refused}${refused ? ` (${refused})` : ''}, doors opened ${s.doors}${s.hero ? `, hero at the end HP ${s.hero.hp} ATK ${s.hero.atk} DEF ${s.hero.def}` : ''}.${feelText(last, (p) => `${p.floor}F column ${p.col} row ${p.row}`)}`,
  ];
}

function towerContext() {
  const tw = state.tower;
  const cfg = tw.config;
  const n = floorCount(tw);
  const hero = cfg.hero;
  const lines = [
    `GAME: 魔塔-style tower, seen from above. ${n} floor(s) (max ${MAX_FLOORS}), each ${SIZE}×${SIZE} cells: col 0–${SIZE - 1} (left → right), row 0–${SIZE - 1} (top → bottom). The hero moves one cell at a time.`,
    `Goal: ${cfg.game.goal === 'boss' ? 'defeat the demon lord M' : 'reach the exit X'}. A key opens one door of its colour. Gems and potions raise the hero's stats. Stairs > (up) and < (down) link floors; each floor has at most one of each.`,
    'Fights are automatic when the hero walks into a monster: the hero hits first; hero damage per hit = hero ATK − monster DEF (0 or less: cannot hurt it, so it blocks the way); monster damage per hit = max(0, monster ATK − hero DEF); rounds = ceil(monster HP ÷ hero damage); hero loses (rounds − 1) × monster damage.',
    'SETTINGS:',
    `- hero.hp = ${hero.hp} (${LIMITS['hero.hp'].join('–')}); hero.atk = ${hero.atk} (${LIMITS['hero.atk'].join('–')}); hero.def = ${hero.def} (${LIMITS['hero.def'].join('–')})`,
    `- item.atk = ${cfg.item.atk} (red gem A: ATK +); item.def = ${cfg.item.def} (blue gem D: DEF +); item.hp = ${cfg.item.hp} (potion H: HP +)`,
    `- game.goal = ${cfg.game.goal} (exit=${t('到出口')} | boss=${t('打倒魔王')}); game.predict = ${cfg.game.predict} (true = show each monster's damage on the map)`,
    `MONSTER KINDS (map character: name · look · colour · HP/ATK/DEF · on map · a fight against it now with the hero's starting stats):`,
  ];
  for (const ch of monsterChars(cfg)) {
    const m = monsterOf(cfg, ch);
    const on = Object.values(tw.levels).reduce((k, rows) => k + rows.join('').split(ch).length - 1, 0);
    const f = fight(hero, m);
    const est = !f.canHurt ? 'hero cannot hurt it' : `hero loses ${f.loss} HP${f.win ? '' : ' (hero would lose)'}`;
    lines.push(`- ${ch}${ch === 'M' ? ' (boss, only one in the tower)' : ''}: ${monsterName(cfg, ch)} · ${m.look} · ${m.color} · ${m.hp}/${m.atk}/${m.def} · ${on} · ${est}`);
  }
  lines.push(
    `Looks: ${LOOKS.map((l) => `${l}=${LOOK_NAME[l]}`).join(' | ')}. Preset colours: ${MONSTER_COLORS.map(([hex, name]) => `${hex}=${name}`).join(' | ')} (any #rrggbb works). Monster settings: monsters.<char>.name | look | color | hp | atk | def.`,
    'Legend: # wall | . floor | P start | X exit | > stairs up | < stairs down | y b r keys (yellow, blue, red) | Y B R doors | A red gem | D blue gem | H potion | M demon lord | other letters: the monster kinds above',
  );
  for (let f = 1; f <= n; f++) {
    const rows = tw.levels[f];
    lines.push(`FLOOR ${f}F (columns 0–${SIZE - 1} across, row number at the start):`);
    rows.forEach((line, r) => lines.push(`${String(r).padStart(2, ' ')} ${line}`));
    const things = [];
    rows.forEach((line, r) => [...line].forEach((ch, c) => ch !== '#' && ch !== '.' && things.push(`${ch}(${c},${r})`)));
    lines.push(`  objects: ${things.join(' ') || '(none)'}`);
  }
  const start = findInTower(tw.levels, 'P');
  if (start) lines.push(`Start: ${start.floor}F (${start.col},${start.row}).`);
  const issues = tower.validate();
  const notes = tower.warnings();
  if (issues.length || notes.length) lines.push(`PROBLEMS: ${[...issues, ...notes].join(' / ')}`);
  lines.push('PLAYTEST DATA:', ...towerPlaytest());
  return lines.join('\n');
}

/** The student's design as text for G-Bot. mode: 'ask' | 'build' (build adds the rule-card vocabulary). */
export function context(game, mode) {
  return game === 'tower' ? towerContext() : platformContext(mode);
}

// ---------- 「幫我改」tools ----------

const PLATFORM_KINDS = { ground: '#', platform: '=', spikes: '^', treasure: 'T', checkpoint: 'C', heal: 'H', flying_enemy: 'F', walking_enemy: 'W', red_switch: 'R', blue_switch: 'B', yellow_switch: 'Y' };
const int = (v) => (typeof v === 'number' ? Math.round(v) : typeof v === 'string' && v.trim() !== '' ? Math.round(Number(v)) : NaN);
const bad = (reason) => ({ ok: false, reason });

/** The value as the type the setting uses (the model may send "130" for 130, "true" for true). */
function coerce(value, allowed) {
  if (!allowed) return value;
  const hit = allowed.find((v) => String(v) === String(value));
  return hit === undefined ? value : hit;
}

function runs(n, fn) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(fn(i));
  const failed = out.filter((r) => !r.ok);
  return failed.length ? { ok: failed.length < out.length, done: out.length - failed.length, failed: failed.length, reason: failed[0].reason } : { ok: true, done: out.length };
}

const PLATFORM_TOOLS = {
  place({ kind, col, row, length = 1 }) {
    const ch = PLATFORM_KINDS[kind];
    if (!ch) return bad(`unknown kind: ${kind}`);
    const c = int(col);
    const r = int(row);
    const n = Math.max(1, Math.min(40, int(length) || 1));
    if (Number.isNaN(c) || Number.isNaN(r)) return bad('col and row must be numbers');
    if (n > 1 && !['#', '=', '^'].includes(ch)) return bad('length is only for ground, platform and spikes');
    return runs(n, (i) => design.place(ch, c + i, r, 'ai'));
  },
  erase({ col, row, length = 1 }) {
    const c = int(col);
    const r = int(row);
    if (Number.isNaN(c) || Number.isNaN(r)) return bad('col and row must be numbers');
    return runs(Math.max(1, Math.min(40, int(length) || 1)), (i) => design.remove(c + i, r, 'ai'));
  },
  move({ from_col, from_row, to_col, to_row }) {
    return design.move({ col: int(from_col), row: int(from_row) }, { col: int(to_col), row: int(to_row) }, 'ai');
  },
  set_setting({ key, value }) {
    const from = getPath(state.design.config, key);
    const r = design.setVariable(key, coerce(value, design.allowedValues(key)), 'ai');
    if (!r.ok) return r;
    const to = getPath(state.design.config, key);
    const ui = ROW_UI[key];
    return levelOf(ui, to) ? { ok: true, from: `${from} (${levelOf(ui, from)})`, to: `${to} (${levelOf(ui, to)})` } : { ok: true, from, to };
  },
  add_rule({ match, once, if: conds, then }) {
    return design.createRule({ match, once, if: conds, then }, 'ai');
  },
  remove_rule({ number }) {
    const r = design.listRules()[int(number) - 1];
    return r ? design.removeRule(r.id, 'ai') : bad(`there is no rule card ${number}`);
  },
  set_rule_on({ number, on }) {
    const r = design.listRules()[int(number) - 1];
    return r ? design.updateRule(r.id, { enabled: on === true || on === 'true' }, 'ai') : bad(`there is no rule card ${number}`);
  },
};

const TOWER_TOOLS = {
  place({ what, floor, col, row }) {
    return tower.place(String(what || ''), int(floor), int(col), int(row), 'ai');
  },
  erase({ floor, col, row }) {
    return tower.remove(int(floor), int(col), int(row), 'ai');
  },
  move({ from_floor, from_col, from_row, to_floor, to_col, to_row }) {
    return tower.move({ floor: int(from_floor), col: int(from_col), row: int(from_row) }, { floor: int(to_floor ?? from_floor), col: int(to_col), row: int(to_row) }, 'ai');
  },
  set_setting({ key, value }) {
    let v = value;
    if (key === 'game.predict') v = value === true || value === 'true';
    else if (/(\.hp|\.atk|\.def)$/.test(key) && typeof value === 'string' && value.trim() !== '') v = Number(value);
    const from = getPath(state.tower.config, key);
    const r = tower.setVariable(key, v, 'ai');
    return r.ok ? { ok: true, from, to: getPath(state.tower.config, key) } : r;
  },
  add_monster({ look = 'jelly', name, color, hp, atk, def }) {
    const r = tower.addMonster(look, 'ai');
    if (!r.ok) return r;
    const notes = [];
    for (const [k, v] of Object.entries({ name, color, hp, atk, def })) {
      if (v === undefined || v === null || v === '') continue;
      const s = TOWER_TOOLS.set_setting({ key: `monsters.${r.ch}.${k}`, value: v });
      if (!s.ok) notes.push(`${k}: ${s.reason}`);
    }
    return notes.length ? { ok: true, char: r.ch, not_set: notes } : { ok: true, char: r.ch };
  },
  remove_monster({ char }) {
    return tower.removeMonster(String(char || ''), 'ai');
  },
  add_floor() {
    return tower.addFloor('ai');
  },
  remove_floor({ floor }) {
    return tower.removeFloor(int(floor), 'ai');
  },
};

/** Run one tool call from the model. Returns { ok, … } (sent back to the model as the tool result). */
export function runTool(game, name, args) {
  const tools = game === 'tower' ? TOWER_TOOLS : PLATFORM_TOOLS;
  if (!Object.prototype.hasOwnProperty.call(tools, name)) return bad(`unknown tool: ${name}`);
  try {
    return tools[name](args && typeof args === 'object' ? args : {});
  } catch (err) {
    return bad(String(err && err.message ? err.message : err));
  }
}

/** The design operations of a game (beginGroup / endGroup / lastGroup / undo). */
export const opsOf = (game) => (game === 'tower' ? tower : design);

// ---------- what changed ----------

export function snapshot(game) {
  const d = game === 'tower' ? state.tower : state.design;
  return clone({ config: d.config, levels: d.levels, rules: game === 'tower' ? [] : d.rules || [] });
}

/** [{ text, cells }] in the words of 「比較版本」. Tower cells carry a floor. */
export function changesBetween(game, before, after) {
  return (game === 'tower' ? diffTowers(before, after) : diffDesigns(before, after)).map((c) => ({ text: c.text, cells: c.cells || [] }));
}
