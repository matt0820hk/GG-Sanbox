// Version comparison panel (v0.8, course v2 §12): pick two design versions and see
//   1. what changed between them (and a warning when more than one thing changed — "每次只改一項");
//   2. each version's playtest data and map (all runs' routes, stops, deaths; changed cells outlined).
// The panel covers the editor while open. Data: finished runs stored in this browser for the current designer.

import { h, addToOverlay } from './overlay.js';
import { icon } from './icons.js';
import { loadSessions } from '../telemetry.js';
import { versionGroups, diffDesigns, versionStats } from '../compare.js';
import { createMapCanvas, drawMap, runData } from './mapCanvas.js';
import { STOP_SECONDS } from '../route.js';
import { CAUSE_LABELS } from '../scenes/EndScene.js';
import { fmtTime } from '../scenes/PlayScene.js';

const SCALE = 8; // 80 × 17 tiles → 640 × 136
const COLOR_A = '#b48cff';
const COLOR_B = '#4fd1c5';

// Values are rounded the same way for display and for the difference, so the numbers always add up.
const r1 = (x) => Math.round(x * 10) / 10;
const fmt1 = (x) => (x == null ? '—' : String(r1(x)));

function delta(a, b, unit, norm) {
  if (a == null || b == null) return null;
  const d = r1(norm(b) - norm(a));
  const text = d === 0 ? '±0' : `${d > 0 ? '+' : '−'}${Math.abs(d)}`;
  return h('span', { class: 'cmp-d' }, `（${text}${unit}）`);
}

function statsBlock(st, base, notes, onNotes) {
  if (!st.runs) return h('div', { class: 'cmp-stats empty muted' }, '這個版本在目前的篩選下未有試玩。');
  const d = (key, unit, norm = r1) => (base && base.runs ? delta(base[key], st[key], unit, norm) : null);
  const rows = [
    ['通關', `${st.clears}/${st.runs} 次`, null],
    ['平均死亡', `${fmt1(st.deaths)} 次`, d('deaths', '')],
    ['平均時間', st.time == null ? '—' : fmtTime(st.time), d('time', ' 秒', Math.floor)], // fmtTime shows whole seconds
    ['平均最遠', st.furthest == null ? '—' : `第 ${Math.round(st.furthest)} 格`, d('furthest', ' 格', Math.round)],
    [`平均停留`, st.stops == null ? '—' : `${fmt1(st.stops)} 處`, d('stops', '')],
    ['平均寶物', `${fmt1(st.treasures)}/8`, d('treasures', '')],
    ['最常死因', st.topCause ? `${CAUSE_LABELS[st.topCause[0]] || st.topCause[0]} ×${st.topCause[1]}` : '—', null],
  ];
  if (notes.length) {
    rows.push(['同學留言', h('button', { class: 'pill-toggle', onclick: () => onNotes(notes) }, `看 ${notes.length} 則`), null]);
  }
  return h('div', { class: 'cmp-stats' }, rows.map(([k, v, dd]) => [h('span', { class: 'k' }, k), h('span', {}, typeof v === 'string' ? h('b', {}, v) : v, dd)]));
}

/**
 * extraSessions: playtests from the cloud (any computer). comments: 作品平台 comments on this designer's work
 * ([{ version, authorId, saw, suggest }], src/platform/store.js listComments) — shown per version as 「同學留言」.
 */
export function createComparePanel({ owner, designerId, onClose, extraSessions = [], comments = [] }) {
  // This browser's sessions + classmates' 作品平台 playtests fetched from the cloud (same session id = same run).
  const seen = new Set();
  const all = [...loadSessions(), ...extraSessions].filter((s) => s && !seen.has(s.id) && seen.add(s.id));
  const groups = versionGroups(all, designerId);
  const byVersion = new Map(groups.map((g) => [g.version, g]));
  let b = groups.length ? groups[groups.length - 1].version : null;
  let a = groups.length > 1 ? groups[groups.length - 2].version : null;
  const hasPeer = (v) => v != null && byVersion.get(v).sessions.some((s) => s.mode === 'peer');
  let filter = hasPeer(a) && hasPeer(b) ? 'peer' : 'all'; // formal (peer) playtests are the better evidence

  const el = h('div', { class: 'compare-panel', role: 'dialog', 'aria-label': '版本比較' });

  const versionSelect = (value, onChange, label) => {
    const s = h(
      'select',
      { class: 'pill-select', 'aria-label': label },
      groups.map((g) => h('option', { value: String(g.version), selected: g.version === value }, `第 ${g.version} 版（${g.sessions.length} 次）`)),
    );
    s.addEventListener('change', () => onChange(Number(s.value)));
    return s;
  };
  const pillToggle = (on, label, onClick) => h('button', { class: `pill-toggle${on ? ' on' : ''}`, 'aria-pressed': String(on), onclick: onClick }, label);

  const filtered = (g) => g.sessions.filter((s) => filter === 'all' || s.mode === 'peer');

  /** One version: label, map of all its runs, stats (with differences from `base`). Returns { el, st }. */
  const versionBlock = (g, color, title, changedCells, base) => {
    const sessions = filtered(g);
    const st = versionStats(sessions);
    const rows = g.design.levels[1];
    const canvas = createMapCanvas(rows, SCALE, 'cmp-map');
    drawMap(canvas, {
      rows,
      scale: SCALE,
      runs: sessions.map((s) => ({ ...runData(s), color })),
      highlight: changedCells,
      lineWidth: 1.5,
      lineAlpha: sessions.length > 3 ? 0.45 : 0.75,
    });
    const who = filter === 'peer' ? `同學試玩 ${st.runs} 次` : `試玩 ${st.runs} 次（同學 ${st.peerRuns} 次）`;
    const el = h(
      'div',
      { class: 'cmp-version' },
      h(
        'div',
        {},
        h('div', { class: 'cmp-vlabel' }, h('span', { class: 'cmp-swatch', style: { background: color } }), h('b', {}, title), h('span', { class: 'muted' }, who)),
        canvas,
      ),
      statsBlock(st, base, notesFor(g.version, st), (list) => showNotes(title, list)),
    );
    return { el, st };
  };

  // v0.10 one-sentence feedback (stored with the session) + v0.11 comments (我玩到… / 我建議…) for one version.
  const notesFor = (version, st) => [
    ...st.feedback.map((f) => ({ author: f.tester, saw: f.text, suggest: '' })),
    ...comments.filter((c) => c.version === version).map((c) => ({ author: c.authorId, saw: c.saw, suggest: c.suggest })),
  ];

  /** Pop-up list of classmates' comments on one version. */
  const showNotes = (title, list) => {
    const old = el.querySelector('.cmp-fb');
    if (old) old.remove();
    const box = h(
      'div',
      { class: 'cmp-fb', role: 'dialog', 'aria-label': `${title}：同學留言` },
      h('div', { class: 'b-head' }, h('strong', {}, `${title}：同學留言`), h('button', { class: 'b-close', 'aria-label': '關閉', html: icon('x', 16), onclick: () => box.remove() })),
      h(
        'ul',
        {},
        list.map((n) =>
          h(
            'li',
            {},
            h('b', {}, `${n.author}：`),
            n.saw ? [h('span', { class: 'muted' }, '我玩到 '), n.saw, ' '] : null,
            n.suggest ? [h('span', { class: 'muted' }, '我建議 '), n.suggest] : null,
          ),
        ),
      ),
    );
    el.appendChild(box);
  };

  const render = () => {
    const head = h(
      'div',
      { class: 'cmp-head' },
      h('strong', {}, '版本比較'),
      groups.length > 1 ? [versionSelect(a, (v) => ((a = v), render()), '較早的版本'), h('span', { class: 'muted' }, '→'), versionSelect(b, (v) => ((b = v), render()), '較新的版本')] : null,
      h('span', { class: 'spacer' }),
      groups.length > 1
        ? [pillToggle(filter === 'all', '全部試玩', () => ((filter = 'all'), render())), pillToggle(filter === 'peer', '只計同學試玩', () => ((filter = 'peer'), render()))]
        : null,
      h('button', { class: 'b-close', 'aria-label': '關閉版本比較', html: icon('x', 16), onclick: onClose }),
    );

    if (groups.length < 2) {
      el.replaceChildren(
        head,
        h(
          'div',
          { class: 'cmp-empty' },
          h('p', {}, h('b', {}, '要有兩個版本的試玩，才可以比較。')),
          h('ol', {}, h('li', {}, '試玩現在的設計（自己試或同學試玩），玩到通關或 GAME OVER。'), h('li', {}, '回到設計，只改一項。'), h('li', {}, '再試玩：設計版本會自動 +1。'), h('li', {}, '回來這裏比較兩個版本。')),
          h('p', { class: 'muted' }, groups.length ? `現在只有第 ${groups[0].version} 版有試玩記錄（${groups[0].sessions.length} 次）。` : '現在未有完成的試玩記錄。'),
        ),
      );
      return;
    }

    const gA = byVersion.get(a);
    const gB = byVersion.get(b);
    const changes = diffDesigns(gA.design, gB.design);
    const cells = changes.flatMap((c) => c.cells);
    const n = changes.length;
    const changeBox = h(
      'div',
      { class: 'cmp-changes' },
      h('h3', {}, a === b ? '同一個版本' : n ? `第 ${a} 版 → 第 ${b} 版：改了 ${n} 項` : `第 ${a} 版 → 第 ${b} 版：設計一樣`),
      n ? h('ul', {}, changes.map((c) => h('li', {}, c.text))) : null,
      n > 1 ? h('p', { class: 'cmp-warn' }, `改了 ${n} 項：數據有分別，也很難分辨是哪一項造成的。下次試試每次只改一項。`) : null,
    );

    const A = versionBlock(gA, COLOR_A, `第 ${a} 版`, cells, null);
    const B = versionBlock(gB, COLOR_B, `第 ${b} 版`, cells, A.st);
    const few = Math.min(A.st.runs, B.st.runs) < 2;

    el.replaceChildren(
      head,
      changeBox,
      A.el,
      B.el,
      h(
        'div',
        { class: 'cmp-foot' },
        h('span', { class: 'lg cmp-hl' }), '改動的位置',
        h('span', { class: 'lg lg-stop' }), `停留 ${STOP_SECONDS} 秒以上`,
        h('span', { class: 'lg lg-death' }), '死亡',
        h('span', { class: 'muted cmp-note' }, few ? '試玩次數少（少於 2 次），數據只作參考。' : '括號內是較新版本與較早版本的差距。'),
      ),
    );
  };

  const onKey = (e) => e.key === 'Escape' && onClose();
  document.addEventListener('keydown', onKey);
  addToOverlay(el, owner);
  render();
  return {
    el,
    close: () => {
      document.removeEventListener('keydown', onKey);
      el.remove();
    },
  };
}
