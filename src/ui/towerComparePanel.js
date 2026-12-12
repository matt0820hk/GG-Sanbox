// 魔塔 version comparison panel (D-035; same layout and rules as the platform panel, src/ui/comparePanel.js):
// pick two tower versions and see what changed (warning when more than one thing changed — 「每次只改一項」) and each
// version's playtest data and floor maps (all runs' routes, stops, monsters the hero could not beat; changes outlined).

import { h } from './overlay.js';
import { mountPanel } from './shell.js';
import { icon } from './icons.js';
import { loadSessions } from '../telemetry.js';
import { versionGroups } from '../compare.js';
import { diffTowers, towerStats, towerFinished } from '../tower/compare.js';
import { normalizeTowerConfig } from '../tower/design.js';
import { createTowerCanvas, drawTower, towerRunData } from '../tower/towerMap.js';
import { STOP_SECONDS } from '../route.js';
import { fmtTime } from '../scenes/PlayScene.js';
import { t } from '../i18n.js';
import { predictionView } from './predict.js';

const COLOR_A = '#b48cff';
const COLOR_B = '#4fd1c5';
const r1 = (x) => Math.round(x * 10) / 10;
const fmt1 = (x) => (x == null ? '—' : String(r1(x)));

function delta(a, b, unit, norm) {
  if (a == null || b == null) return null;
  const d = r1(norm(b) - norm(a));
  const text = d === 0 ? '±0' : `${d > 0 ? '+' : '−'}${Math.abs(d)}`;
  return h('span', { class: 'cmp-d' }, t('（{0}{1}）', text, unit));
}

function statsBlock(st, base, notes, onNotes) {
  if (!st.runs) return h('div', { class: 'cmp-stats empty muted' }, t('這個版本在目前的篩選下未有試玩。'));
  const d = (key, unit, norm = r1) => (base && base.runs ? delta(base[key], st[key], unit, norm) : null);
  const rows = [
    [t('通關'), t('{0}/{1} 次', st.clears, st.runs), null],
    [t('平均時間'), st.time == null ? '—' : fmtTime(st.time), d('time', t(' 秒'), Math.floor)],
    [t('平均最高'), t('{0} 層', fmt1(st.topFloor)), d('topFloor', t(' 層'))],
    [t('平均戰鬥'), t('{0} 次', fmt1(st.fights)), d('fights', '')],
    [t('平均打不過'), t('{0} 次', fmt1(st.refused)), d('refused', '')],
    [t('平均停留'), t('{0} 處', fmt1(st.stops)), d('stops', '')],
    [t('通關時 HP'), st.endHp == null ? '—' : String(Math.round(st.endHp)), d('endHp', '', Math.round)],
    [t('最常打不過'), st.topRefused ? `${st.topRefused[0]} ×${st.topRefused[1]}` : '—', null],
    [t('玩起來覺得'), st.feel.n ? t('太難 {0}・剛好 {1}・太易 {2}', st.feel.hard, st.feel.ok, st.feel.easy) : '—', null], // D-044
  ];
  if (notes.length) rows.push([t('同學留言'), h('button', { class: 'pill-toggle', onclick: () => onNotes(notes) }, t('看 {0} 則', notes.length)), null]);
  return h('div', { class: 'cmp-stats' }, rows.map(([k, v, dd]) => [h('span', { class: 'k' }, k), h('span', {}, typeof v === 'string' ? h('b', {}, v) : v, dd)]));
}

/** extraSessions: playtests from the cloud; comments: 作品平台 comments on this student's 魔塔 ([{ version, authorId, saw, suggest }]). */
export function createTowerComparePanel({ owner, designerId, onClose, extraSessions = [], comments = [] }) {
  const seen = new Set();
  const all = [...loadSessions(), ...extraSessions]
    .filter((s) => s && !seen.has(s.id) && seen.add(s.id))
    // older tower sessions (before monster kinds) in today's format, so one version's runs group together
    .map((s) => (s.gameMode === 'tower' && s.config ? { ...s, config: normalizeTowerConfig(s.config) } : s));
  const groups = versionGroups(all, designerId, { gameMode: 'tower', counts: towerFinished });
  const byVersion = new Map(groups.map((g) => [g.version, g]));
  let b = groups.length ? groups[groups.length - 1].version : null;
  let a = groups.length > 1 ? groups[groups.length - 2].version : null;
  const hasPeer = (v) => v != null && byVersion.get(v).sessions.some((s) => s.mode === 'peer');
  let filter = hasPeer(a) && hasPeer(b) ? 'peer' : 'all';

  const el = h('div', { class: 'compare-panel', role: 'dialog', 'aria-label': t('魔塔版本比較') });
  const versionSelect = (value, onChange, label) => {
    const s = h(
      'select',
      { class: 'pill-select', 'aria-label': label },
      groups.map((g) => h('option', { value: String(g.version), selected: g.version === value }, t('第 {0} 版（{1} 次）', g.version, g.sessions.length))),
    );
    s.addEventListener('change', () => onChange(Number(s.value)));
    return s;
  };
  const pillToggle = (on, label, onClick) => h('button', { class: `pill-toggle${on ? ' on' : ''}`, 'aria-pressed': String(on), onclick: onClick }, label);
  const filtered = (g) => g.sessions.filter((s) => filter === 'all' || s.mode === 'peer');

  const notesFor = (version, st) => [
    ...st.feedback.map((f) => ({ author: f.tester, saw: f.text, suggest: '' })),
    ...comments.filter((c) => c.version === version).map((c) => ({ author: c.authorId, saw: c.saw, suggest: c.suggest })),
  ];
  const showNotes = (title, list) => {
    const old = el.querySelector('.cmp-fb');
    if (old) old.remove();
    const box = h(
      'div',
      { class: 'cmp-fb', role: 'dialog', 'aria-label': t('{0}：同學留言', title) },
      h('div', { class: 'b-head' }, h('strong', {}, t('{0}：同學留言', title)), h('button', { class: 'b-close', 'aria-label': t('關閉'), html: icon('x', 16), onclick: () => box.remove() })),
      h(
        'ul',
        {},
        list.map((n) => h('li', {}, h('b', {}, t('{0}：', n.author)), n.saw ? [h('span', { class: 'muted' }, t('我玩到 ')), n.saw, ' '] : null, n.suggest ? [h('span', { class: 'muted' }, t('我建議 ')), n.suggest] : null)),
      ),
    );
    el.appendChild(box);
  };

  const versionBlock = (g, color, title, changedCells, base) => {
    const sessions = filtered(g);
    const st = towerStats(sessions);
    const levels = g.design.levels;
    const n = Object.keys(levels).length;
    const opts = n <= 5 ? { scale: 9, perRow: 5, gap: 6 } : { scale: 5, perRow: 10, gap: 5 };
    const canvas = createTowerCanvas(levels, opts, 'cmp-map');
    drawTower(canvas, {
      levels,
      config: g.design.config,
      ...opts,
      runs: sessions.map((s) => ({ ...towerRunData(s), color })),
      highlight: changedCells,
      lineWidth: 1.5,
      lineAlpha: sessions.length > 3 ? 0.45 : 0.75,
    });
    const clears = sessions.filter((s) => s.outcome === 'clear').length;
    const who = filter === 'peer' ? t('同學試玩 {0} 次', st.runs) : t('試玩 {0} 次（同學 {1} 次）', st.runs, st.peerRuns);
    const el2 = h(
      'div',
      { class: 'cmp-version' },
      h(
        'div',
        {},
        h('div', { class: 'cmp-vlabel' }, h('span', { class: 'cmp-swatch', style: { background: color } }), h('b', {}, title), h('span', { class: 'muted' }, t('{0}・中途離開 {1} 次', who, st.runs - clears))),
        predictionView('tower', g.version), // D-044: what the designer predicted, and whether it matched
        canvas,
      ),
      statsBlock(st, base, notesFor(g.version, st), (list) => showNotes(title, list)),
    );
    return { el: el2, st };
  };

  const render = () => {
    const head = h(
      'div',
      { class: 'cmp-head' },
      h('strong', {}, t('魔塔版本比較')),
      groups.length > 1 ? [versionSelect(a, (v) => ((a = v), render()), t('較早的版本')), h('span', { class: 'muted' }, '→'), versionSelect(b, (v) => ((b = v), render()), t('較新的版本'))] : null,
      h('span', { class: 'spacer' }),
      groups.length > 1
        ? [pillToggle(filter === 'all', t('全部試玩'), () => ((filter = 'all'), render())), pillToggle(filter === 'peer', t('只計同學試玩'), () => ((filter = 'peer'), render()))]
        : null,
      h('button', { class: 'b-close', 'aria-label': t('關閉版本比較'), html: icon('x', 16), onclick: onClose }),
    );
    if (groups.length < 2) {
      el.replaceChildren(
        head,
        h(
          'div',
          { class: 'cmp-empty' },
          h('p', {}, h('b', {}, t('要有兩個版本的試玩，才可以比較。'))),
          h('ol', {}, h('li', {}, t('試玩現在的魔塔，玩到通關（同學試玩中途結束也計算）。')), h('li', {}, t('回到設計，只改一項。')), h('li', {}, t('再試玩：魔塔版本會自動 +1。')), h('li', {}, t('回來這裏比較兩個版本。'))),
          h('p', { class: 'muted' }, groups.length ? t('現在只有第 {0} 版有試玩記錄（{1} 次）。', groups[0].version, groups[0].sessions.length) : t('現在未有完成的試玩記錄。')),
          groups.length ? predictionView('tower', groups[0].version) : null, // D-044
        ),
      );
      return;
    }
    const gA = byVersion.get(a);
    const gB = byVersion.get(b);
    const changes = diffTowers(gA.design, gB.design);
    const cells = changes.flatMap((c) => c.cells);
    const n = changes.length;
    const changeBox = h(
      'div',
      { class: 'cmp-changes' },
      h('h3', {}, a === b ? t('同一個版本') : n ? t('第 {0} 版 → 第 {1} 版：改了 {2} 項', a, b, n) : t('第 {0} 版 → 第 {1} 版：設計一樣', a, b)),
      n ? h('ul', {}, changes.map((c) => h('li', {}, c.text))) : null,
      n > 1 ? h('p', { class: 'cmp-warn' }, t('改了 {0} 項：數據有分別，也很難分辨是哪一項造成的。下次試試每次只改一項。', n)) : null,
    );
    const A = versionBlock(gA, COLOR_A, t('第 {0} 版', a), cells, null);
    const B = versionBlock(gB, COLOR_B, t('第 {0} 版', b), cells, A.st);
    const few = Math.min(A.st.runs, B.st.runs) < 2;
    el.replaceChildren(
      head,
      changeBox,
      A.el,
      B.el,
      h(
        'div',
        { class: 'cmp-foot' },
        h('span', { class: 'lg cmp-hl' }), t('改動的位置'),
        h('span', { class: 'lg lg-stop' }), t('停留 {0} 秒以上', STOP_SECONDS),
        h('span', { class: 'lg tw-lg-x' }, '×'), t('打不過'),
        h('span', { class: 'lg lg-spot' }), t('玩家點的地方'),
        h('span', { class: 'muted cmp-note' }, few ? t('試玩次數少（少於 2 次），數據只作參考。') : t('括號內是較新版本與較早版本的差距。')),
      ),
    );
  };

  const onKey = (e) => e.key === 'Escape' && onClose();
  document.addEventListener('keydown', onKey);
  mountPanel(el, owner, onClose, 'cover'); // over the stage (desktop, tablet) or a bottom sheet (phone)
  render();
  return {
    el,
    close: () => {
      document.removeEventListener('keydown', onKey);
      el.remove();
    },
  };
}
