// 魔塔 version comparison (D-035), same idea as src/compare.js (v0.8): what changed between two tower versions
// (each change = one 「項」: one number, one object moved / added / removed, the walls of one floor, a floor added /
// removed) and each version's playtest data. Pure functions — no DOM.

import { DEFAULT_TOWER_CONFIG, NAMES, OBJECT_CHARS } from './design.js';
import { TOWER_ROW_UI } from './ui.js';

const WHO = { hero: '勇者', jelly: '果凍怪', bat: '蝙蝠', golem: '石像兵', boss: '魔王', item: '', game: '' };
const KIND_NAME = { jelly: '果凍怪', bat: '蝙蝠', golem: '石像兵', boss: '魔王' };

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

function configChanges(a, b) {
  const out = [];
  for (const [group, vars] of Object.entries(DEFAULT_TOWER_CONFIG)) {
    for (const k of Object.keys(vars)) {
      const key = `${group}.${k}`;
      const va = a[group] && a[group][k];
      const vb = b[group] && b[group][k];
      if (JSON.stringify(va) === JSON.stringify(vb)) continue;
      const ui = TOWER_ROW_UI[key];
      out.push({ kind: 'set', key, text: `${WHO[group]}${ui ? ui.label : k}：${valueText(key, va)} → ${valueText(key, vb)}`, cells: [] });
    }
  }
  return out;
}

const at = (p) => `${p.floor}F（${p.col}, ${p.row}）`;

function mapChanges(la, lb) {
  const out = [];
  const na = Object.keys(la).length;
  const nb = Object.keys(lb).length;
  if (nb > na) out.push({ kind: 'floor', text: `加了 ${nb - na} 層（現在 ${nb} 層）`, cells: [] });
  if (nb < na) out.push({ kind: 'floor', text: `少了 ${na - nb} 層（現在 ${nb} 層）`, cells: [] });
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
      const parts = [plus ? `多了 ${plus} 格` : null, minus ? `少了 ${minus} 格` : null].filter(Boolean).join('、');
      out.push({ kind: 'tiles', text: `${f}F 的牆：${parts}`, cells: wallCells });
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
      out.push({ kind: 'move', ch, text: `${NAMES[ch]}：${at(from)} → ${at(to)}`, cells: [from, to] });
    }
    for (const p of add) out.push({ kind: 'add', ch, text: `加了${NAMES[ch]}：${at(p)}`, cells: [p] });
    for (const p of rem) out.push({ kind: 'remove', ch, text: `移走${NAMES[ch]}：${at(p)}`, cells: [p] });
  }
  return out;
}

/** Changes from tower a to tower b: [{ kind, text, cells: [{ floor, col, row }] }]. */
export function diffTowers(a, b) {
  return [...configChanges(a.config, b.config), ...mapChanges(a.levels, b.levels)];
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
    topRefused: top ? [KIND_NAME[top[0]] || top[0], top[1]] : null,
    feedback: sessions.filter((s) => s.feedback).map((s) => ({ tester: s.testerId, text: s.feedback })),
  };
}
