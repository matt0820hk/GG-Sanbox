// 魔塔 version comparison (D-035), same idea as src/compare.js (v0.8): what changed between two tower versions
// (each change = one 「項」: one number, one object moved / added / removed, the walls of one floor, a floor added /
// removed) and each version's playtest data. Pure functions — no DOM.

import { DEFAULT_TOWER_CONFIG, OBJECT_CHARS, LOOK_NAME, colorName, monsterChars, monsterOf, monsterName, nameOf, kindName, normalizeTowerConfig } from './design.js';
import { TOWER_ROW_UI } from './ui.js';
import { t } from '../i18n.js';
import { feelCounts } from '../compare.js';

const WHO = { hero: t('勇者'), item: '', game: '' };

/** Tower runs that count as evidence: cleared, or a classmate stopped playing (stuck / gave up). */
export const towerFinished = (s) => s.outcome === 'clear' || (s.mode === 'peer' && s.outcome === 'quit');

function valueText(key, v) {
  const ui = TOWER_ROW_UI[key];
  if (ui && ui.options) {
    const o = ui.options.find((x) => x[0] === v);
    return o ? o[2] : String(v);
  }
  return String(v);
}

const STAT = { hp: 'HP', atk: t('攻擊力'), def: t('防禦力') };
const colorText = (hex) => colorName(hex) || hex;

/** Monster kinds added / deleted / changed (name, look, colour, numbers): one 項 each. */
function monsterChanges(a, b) {
  const out = [];
  const chars = [...new Set([...monsterChars(a), ...monsterChars(b)])];
  for (const ch of chars) {
    const ma = monsterOf(a, ch);
    const mb = monsterOf(b, ch);
    const nb = mb && monsterName(b, ch);
    if (!ma) {
      out.push({ kind: 'set', key: `monsters.${ch}`, text: t('新怪物：{0}（HP {1}・攻 {2}・防 {3}）', nb, mb.hp, mb.atk, mb.def), cells: [] });
      continue;
    }
    const na = monsterName(a, ch);
    if (!mb) {
      out.push({ kind: 'set', key: `monsters.${ch}`, text: t('刪除了怪物：{0}', na), cells: [] });
      continue;
    }
    // a default name ('') follows the colour and look: only a name the student typed counts as a rename
    if ((ma.name || '') !== (mb.name || '')) out.push({ kind: 'set', key: `monsters.${ch}.name`, text: t('怪物改名：{0} → {1}', na, nb), cells: [] });
    if (ma.look !== mb.look) out.push({ kind: 'set', key: `monsters.${ch}.look`, text: t('{0}造型：{1} → {2}', nb, LOOK_NAME[ma.look], LOOK_NAME[mb.look]), cells: [] });
    if (ma.color !== mb.color) out.push({ kind: 'set', key: `monsters.${ch}.color`, text: t('{0}顏色：{1} → {2}', nb, colorText(ma.color), colorText(mb.color)), cells: [] });
    for (const k of ['hp', 'atk', 'def']) if (ma[k] !== mb[k]) out.push({ kind: 'set', key: `monsters.${ch}.${k}`, text: t('{0}{1}：{2} → {3}', nb, STAT[k], ma[k], mb[k]), cells: [] });
  }
  return out;
}

function configChanges(rawA, rawB) {
  const a = normalizeTowerConfig(rawA);
  const b = normalizeTowerConfig(rawB);
  const out = [];
  for (const [group, vars] of Object.entries(DEFAULT_TOWER_CONFIG)) {
    if (group === 'monsters') {
      out.push(...monsterChanges(a, b));
      continue;
    }
    for (const k of Object.keys(vars)) {
      const key = `${group}.${k}`;
      const va = a[group] && a[group][k];
      const vb = b[group] && b[group][k];
      if (JSON.stringify(va) === JSON.stringify(vb)) continue;
      const ui = TOWER_ROW_UI[key];
      out.push({ kind: 'set', key, text: t('{0}{1}：{2} → {3}', WHO[group], ui ? ui.label : k, valueText(key, va), valueText(key, vb)), cells: [] });
    }
  }
  return out;
}

const at = (p) => t('{0}F（{1}, {2}）', p.floor, p.col, p.row);

function mapChanges(la, lb, cfgA, cfgB) {
  const name = (ch) => (monsterOf(cfgB, ch) ? nameOf(cfgB, ch) : nameOf(cfgA, ch));
  const out = [];
  const na = Object.keys(la).length;
  const nb = Object.keys(lb).length;
  if (nb > na) out.push({ kind: 'floor', text: t('加了 {0} 層（現在 {1} 層）', nb - na, nb), cells: [] });
  if (nb < na) out.push({ kind: 'floor', text: t('少了 {0} 層（現在 {1} 層）', na - nb, nb), cells: [] });
  const removed = {};
  const added = {};
  for (let f = 1; f <= Math.min(na, nb); f++) {
    let plus = 0;
    let minus = 0;
    const wallCells = [];
    for (let r = 0; r < la[f].length; r++) {
      for (let c = 0; c < la[f][r].length; c++) {
        const x = la[f][r][c];
        const y = lb[f][r][c];
        if (x === y) continue;
        const cell = { floor: f, col: c, row: r };
        if (OBJECT_CHARS.has(x)) (removed[x] ??= []).push(cell);
        if (OBJECT_CHARS.has(y)) (added[y] ??= []).push(cell);
        if (x === '#' || y === '#') {
          if (y === '#') plus += 1;
          else minus += 1;
          wallCells.push(cell);
        }
      }
    }
    if (plus || minus) {
      const parts = [plus ? t('多了 {0} 格', plus) : null, minus ? t('少了 {0} 格', minus) : null].filter(Boolean).join(t('、'));
      out.push({ kind: 'tiles', text: t('{0}F 的牆：{1}', f, parts), cells: wallCells });
    }
  }
  for (const ch of OBJECT_CHARS) {
    const rem = [...(removed[ch] || [])];
    const add = [...(added[ch] || [])];
    while (rem.length && add.length) {
      let best = null;
      for (let i = 0; i < rem.length; i++) {
        for (let j = 0; j < add.length; j++) {
          const d = Math.abs(rem[i].col - add[j].col) + Math.abs(rem[i].row - add[j].row) + 20 * Math.abs(rem[i].floor - add[j].floor);
          if (!best || d < best.d) best = { i, j, d };
        }
      }
      const from = rem.splice(best.i, 1)[0];
      const to = add.splice(best.j, 1)[0];
      out.push({ kind: 'move', ch, text: t('{0}：{1} → {2}', name(ch), at(from), at(to)), cells: [from, to] });
    }
    for (const p of add) out.push({ kind: 'add', ch, text: t('加了{0}：{1}', name(ch), at(p)), cells: [p] });
    for (const p of rem) out.push({ kind: 'remove', ch, text: t('移走{0}：{1}', name(ch), at(p)), cells: [p] });
  }
  return out;
}

/** Changes from tower a to tower b: [{ kind, text, cells: [{ floor, col, row }] }]. */
export function diffTowers(a, b) {
  return [...configChanges(a.config, b.config), ...mapChanges(a.levels, b.levels, normalizeTowerConfig(a.config), normalizeTowerConfig(b.config))];
}

const mean = (xs) => (xs.length ? xs.reduce((p, x) => p + x, 0) / xs.length : null);

/** Aggregate the counted runs of one version. */
export function towerStats(sessions) {
  const refused = {};
  for (const s of sessions) for (const [k, n] of Object.entries(s.summary.refusedBy || {})) refused[k] = (refused[k] || 0) + n;
  const top = Object.entries(refused).sort((x, y) => y[1] - x[1])[0] || null;
  const clears = sessions.filter((s) => s.outcome === 'clear');
  return {
    runs: sessions.length,
    peerRuns: sessions.filter((s) => s.mode === 'peer').length,
    clears: clears.length,
    time: mean(sessions.map((s) => s.summary.totalTime)),
    topFloor: mean(sessions.map((s) => s.summary.topFloor || 1)),
    fights: mean(sessions.map((s) => s.summary.fights || 0)),
    refused: mean(sessions.map((s) => s.summary.refused || 0)),
    stops: mean(sessions.map((s) => s.summary.stops || 0)),
    endHp: mean(clears.filter((s) => s.summary.hero).map((s) => s.summary.hero.hp)),
    feel: feelCounts(sessions), // D-044
    topRefused: top ? [kindName(normalizeTowerConfig((sessions.find((s) => (s.summary.refusedBy || {})[top[0]]) || sessions[0]).config), top[0]), top[1]] : null,
    feedback: sessions.filter((s) => s.feedback).map((s) => ({ tester: s.testerId, text: s.feedback })),
  };
}
