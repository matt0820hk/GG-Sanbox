// Version comparison (v0.8): what changed between two design versions, and their playtest data side by side.
// Supports the course rule "每次只改一項" (course v2 §4, §6): the student sees how many things changed and
// whether the playtest evidence moved. Pure functions over stored sessions — no DOM, no scene.
//
// A design version's design is taken from its sessions (each session stores config + levels + rules).
// Versions only exist once played (state.startPlay bumps the version when a changed design is played).

import { DEFAULT_CONFIG, designSnapshot } from './config.js';
import { ROW_UI } from './ui/bubbles.js';
import { NAMES } from './design/ops.js';
import { ruleToText, migrateRule } from './rules/vocab.js';
import { t } from './i18n.js';

const WHO = { player: t('主角'), flying: t('飛行怪'), walking: t('地面怪') };
const OBJECT_CHARS = ['P', 'D', 'T', 'C', 'H', 'F', 'W', 'R', 'B', 'Y'];
const TILE_CHARS = new Set(['#', '=', '^']);
export const FINISHED = new Set(['clear', 'gameover']);

export const designOf = (s) => ({ config: s.config, levels: s.levels, rules: (s.rules || []).map(migrateRule) }); // v1 rule cards → v2

/**
 * Group one designer's sessions by design version.
 * Returns [{ version, design, sessions }] sorted by version; sessions = finished runs only (clear / gameover).
 * If a version number was reused (teacher reset the design), only sessions with the latest design of that number count.
 * gameMode: which game's sessions; counts(s): which runs count (魔塔: src/tower/compare.js towerFinished).
 */
export function versionGroups(allSessions, designerId, { gameMode = 'platform', counts = (s) => FINISHED.has(s.outcome) } = {}) {
  const byVersion = new Map();
  for (const s of allSessions) {
    if (designerId && s.designerId !== designerId) continue;
    if ((s.gameMode || 'platform') !== gameMode) continue; // 2D 平台 and 魔塔 have separate version numbers (D-035)
    if (!counts(s) || !s.summary) continue;
    if (!byVersion.has(s.designVersion)) byVersion.set(s.designVersion, []);
    byVersion.get(s.designVersion).push(s);
  }
  const groups = [];
  for (const [version, list] of byVersion) {
    const latest = list[list.length - 1];
    const snap = designSnapshot(designOf(latest));
    groups.push({ version, design: designOf(latest), sessions: list.filter((s) => designSnapshot(designOf(s)) === snap) });
  }
  return groups.sort((a, b) => a.version - b.version);
}

// ---------- what changed ----------

function valueText(key, v) {
  const ui = ROW_UI[key];
  if (!ui) return String(v);
  if (ui.options) {
    const o = ui.options.find((x) => x[0] === v);
    return o ? o[2] : String(v);
  }
  if (ui.kind === 'steps') {
    const i = ui.values.indexOf(v);
    return i >= 0 ? t('{0} 級', i + 1) : String(v);
  }
  return String(v);
}

function configChanges(a, b) {
  const out = [];
  for (const [group, vars] of Object.entries(DEFAULT_CONFIG)) {
    for (const k of Object.keys(vars)) {
      const key = `${group}.${k}`;
      const va = a[group] && a[group][k];
      const vb = b[group] && b[group][k];
      if (JSON.stringify(va) === JSON.stringify(vb)) continue;
      const ui = ROW_UI[key];
      const scale = ui && ui.kind === 'steps' ? t('（1 級＝{0}，{1} 級＝{2}）', ui.low, ui.values.length, ui.high) : '';
      out.push({ kind: 'set', key, text: t('{0}{1}：{2} → {3}{4}', WHO[group], ui ? ui.label : k, valueText(key, va), valueText(key, vb), scale), cells: [] });
    }
  }
  return out;
}

const at = (p) => t('第 {0} 格', p.col);
function heightText(from, to) {
  const d = from.row - to.row;
  if (!d) return '';
  return d > 0 ? t('，高了 {0} 格', d) : t('，低了 {0} 格', -d);
}

function mapChanges(rowsA, rowsB) {
  const removed = {};
  const added = {};
  const tile = {}; // tile char -> { plus, minus, cells }
  const H = Math.min(rowsA.length, rowsB.length);
  for (let row = 0; row < H; row++) {
    const W = Math.min(rowsA[row].length, rowsB[row].length);
    for (let col = 0; col < W; col++) {
      const a = rowsA[row][col];
      const b = rowsB[row][col];
      if (a === b) continue;
      const cell = { col, row };
      if (OBJECT_CHARS.includes(a)) (removed[a] ??= []).push(cell);
      if (OBJECT_CHARS.includes(b)) (added[b] ??= []).push(cell);
      // A tile change belongs to the new tile type, or to the old one if it was removed.
      const owner = TILE_CHARS.has(b) ? b : TILE_CHARS.has(a) ? a : null;
      if (owner) {
        const t = (tile[owner] ??= { plus: 0, minus: 0, cells: [], was: {} });
        if (b === owner) t.plus += 1;
        else t.minus += 1;
        if (b === owner && TILE_CHARS.has(a)) t.was[a] = (t.was[a] || 0) + 1; // e.g. ground turned into spikes
        t.cells.push(cell);
      }
    }
  }
  const out = [];
  for (const ch of OBJECT_CHARS) {
    const rem = [...(removed[ch] || [])];
    const add = [...(added[ch] || [])];
    // Pair removals with the nearest additions = moves.
    while (rem.length && add.length) {
      let best = null;
      for (let i = 0; i < rem.length; i++) {
        for (let j = 0; j < add.length; j++) {
          const d = Math.abs(rem[i].col - add[j].col) + Math.abs(rem[i].row - add[j].row);
          if (!best || d < best.d) best = { i, j, d };
        }
      }
      const from = rem.splice(best.i, 1)[0];
      const to = add.splice(best.j, 1)[0];
      out.push({ kind: 'move', ch, text: t('{0}：{1} → {2}{3}', NAMES[ch], at(from), at(to), heightText(from, to)), cells: [from, to] });
    }
    for (const p of add) out.push({ kind: 'add', ch, text: t('加了{0}：{1}', NAMES[ch], at(p)), cells: [p] });
    for (const p of rem) out.push({ kind: 'remove', ch, text: t('移走{0}：{1}', NAMES[ch], at(p)), cells: [p] });
  }
  for (const [ch, tl] of Object.entries(tile)) {
    const cols = tl.cells.map((c) => c.col);
    const c1 = Math.min(...cols);
    const c2 = Math.max(...cols);
    const was = Object.entries(tl.was).map(([w, k]) => t('其中 {0} 格原本是{1}', k, NAMES[w]));
    const parts = [tl.plus ? t('多了 {0} 格', tl.plus) : null, tl.minus ? t('少了 {0} 格', tl.minus) : null, ...was].filter(Boolean).join(t('、'));
    out.push({ kind: 'tiles', ch, text: t('{0}：{1}（{2}）', NAMES[ch], parts, c1 === c2 ? t('第 {0} 格', c1) : t('第 {0}–{1} 格', c1, c2)), cells: tl.cells });
  }
  return out;
}

function ruleChanges(ra, rb) {
  const out = [];
  const A = new Map(ra.map((r) => [r.id, r]));
  const B = new Map(rb.map((r) => [r.id, r]));
  for (const r of rb) {
    const old = A.get(r.id);
    if (!old) out.push({ kind: 'rule', text: t('加了規則卡{0}：{1}', r.enabled ? '' : t('（停用中）'), ruleToText(r)), cells: [] });
    else if (JSON.stringify(old) !== JSON.stringify(r)) {
      const onlyToggle = JSON.stringify({ ...old, enabled: r.enabled }) === JSON.stringify(r);
      out.push({ kind: 'rule', text: onlyToggle ? t('{0}規則卡：{1}', r.enabled ? t('啟用') : t('停用'), ruleToText(r)) : t('改了規則卡，現在是：{0}', ruleToText(r)), cells: [] });
    }
  }
  for (const r of ra) if (!B.has(r.id)) out.push({ kind: 'rule', text: t('刪了規則卡：{0}', ruleToText(r)), cells: [] });
  return out;
}

/**
 * Changes from design a to design b. Each change = one "項" in the course's sense:
 * one variable, one object moved / added / removed, all edits of one tile type, or one rule card.
 * Returns [{ kind, text, cells: [{col,row}] }].
 */
export function diffDesigns(a, b) {
  return [
    ...configChanges(a.config, b.config),
    ...mapChanges(a.levels[1], b.levels[1]),
    ...ruleChanges(a.rules || [], b.rules || []),
  ];
}

// ---------- playtest data ----------

/** 「玩起來覺得」 answers of these runs (D-044): { hard, ok, easy, n }. */
export function feelCounts(sessions) {
  const c = { hard: 0, ok: 0, easy: 0, n: 0 };
  for (const s of sessions) {
    if (!['hard', 'ok', 'easy'].includes(s.feel)) continue;
    c[s.feel] += 1;
    c.n += 1;
  }
  return c;
}

const mean = (xs) => (xs.length ? xs.reduce((p, x) => p + x, 0) / xs.length : null);

/** Aggregate finished sessions of one version. Route fields are averaged over sessions that have them (v0.7+). */
export function versionStats(sessions) {
  const causes = {};
  for (const s of sessions) for (const [c, n] of Object.entries(s.summary.deathCauses || {})) causes[c] = (causes[c] || 0) + n;
  const top = Object.entries(causes).sort((x, y) => y[1] - x[1])[0] || null;
  const withRoute = sessions.filter((s) => s.summary.furthestCol != null);
  return {
    runs: sessions.length,
    peerRuns: sessions.filter((s) => s.mode === 'peer').length,
    clears: sessions.filter((s) => s.outcome === 'clear').length,
    deaths: mean(sessions.map((s) => s.summary.deaths)),
    time: mean(sessions.map((s) => s.summary.totalTime)),
    treasures: mean(sessions.map((s) => s.summary.maxTreasures)),
    furthest: mean(withRoute.map((s) => s.summary.furthestCol)),
    stops: mean(withRoute.map((s) => s.summary.stops)),
    topCause: top, // [cause, count] | null
    feel: feelCounts(sessions), // D-044
    feedback: sessions.filter((s) => s.feedback).map((s) => ({ tester: s.testerId, text: s.feedback })), // 作品平台 (v0.10)
  };
}
