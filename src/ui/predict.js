// Predictions (D-044, A): before a design version is first played, the designer writes one sentence: what they
// expect players to do or feel. Later (版本比較, or before the next version) they mark whether the playtests matched
// it: 一樣 / 部分一樣 / 不一樣. The loop is: predict → playtest → check → change one thing → predict again.
//
// Stored per version in the design (2D 平台 state.design, 魔塔 state.tower):
//   design.predictions = { [version]: { text, source: 'student' | 'ai' | 'ai-edited', at, skipped?, verdict?, verdictAt? } }
// It is not part of the design snapshot (config.js designSnapshot), so writing one never changes the version number.
// Every run of the designer's own game copies the whole map into the session (state.js newRun → session.predictions):
// the cloud export has the sessions but not the drafts (docs/DESIGN_SPEC.md §5).

import { state, saveDesignSoon, saveTowerSoon } from '../state.js';
import { designSnapshot } from '../config.js';
import { loadSessions } from '../telemetry.js';
import { turnsOf } from '../ai/client.js';
import { h } from './overlay.js';
import { mount } from './shell.js';
import { icon } from './icons.js';
import { t } from '../i18n.js';
import { PREDICTION_MAX } from '../predictions.js';

const VERDICTS = [
  ['yes', () => t('一樣')],
  ['partly', () => t('部分一樣')],
  ['no', () => t('不一樣')],
];

const designOf = (gm) => (gm === 'tower' ? state.tower : state.design);
const saveSoon = (gm) => (gm === 'tower' ? saveTowerSoon() : saveDesignSoon());
const now = () => new Date().toISOString();

export const predictionsOf = (gm) => designOf(gm).predictions || {};

/** The version the next playtest will have (state.js commitVersion: +1 if the design changed since it was last played). */
export function nextVersion(gm) {
  const d = designOf(gm);
  return d.lastPlayed && d.lastPlayed !== designSnapshot(d) ? d.version + 1 : d.version;
}

/** This designer's runs of their own game (not 作品平台 plays of other people's work). */
const ownRuns = (gm) =>
  loadSessions().filter((s) => (s.gameMode || 'platform') === gm && s.designerId === state.design.designerId && !s.platformEntry);

/** Ask once per version, before its first playtest (written or skipped = not again). */
export function needsPrediction(gm) {
  const v = nextVersion(gm);
  return !predictionsOf(gm)[v] && !ownRuns(gm).some((s) => s.designVersion === v);
}

function setPrediction(gm, v, entry) {
  const d = designOf(gm);
  d.predictions = { ...(d.predictions || {}), [v]: entry };
  saveSoon(gm);
}

/** verdict: 'yes' | 'partly' | 'no' | null (take it back). */
export function setVerdict(gm, v, verdict) {
  const d = designOf(gm);
  const p = (d.predictions || {})[v];
  if (!p || !p.text) return;
  const e = { ...p };
  delete e.verdict;
  delete e.verdictAt;
  if (verdict) Object.assign(e, { verdict, verdictAt: now() });
  d.predictions = { ...d.predictions, [v]: e };
  saveSoon(gm);
}

// G-Bot's 「幫我改」 replies end with this line in 示範 mode (D-039; src/ai/panel.js replyView)
const ASSUME_RE = /^\s*(【要驗證[的嘅]假設】|\[Assumption to test\])\s*[:：]?\s*/;

/** The newest assumption G-Bot wrote since this game was last played (offered as the prediction), or ''. */
function aiAssumption(gm) {
  const runs = ownRuns(gm);
  const since = runs.length ? runs[runs.length - 1].startedAt || '' : '';
  const turns = turnsOf(gm).filter((x) => x.mode === 'build' && !x.undone && x.reply && (x.at || '') > since);
  for (let i = turns.length - 1; i >= 0; i--) {
    const line = turns[i].reply.split('\n').find((l) => ASSUME_RE.test(l));
    if (line) return line.replace(ASSUME_RE, '').trim().slice(0, PREDICTION_MAX);
  }
  return '';
}

/** 一樣 / 部分一樣 / 不一樣 buttons for one version's prediction. */
function verdictButtons(gm, v) {
  const cur = () => (predictionsOf(gm)[v] || {}).verdict || null;
  const btns = VERDICTS.map(([value, label]) =>
    h('button', { class: 'pill-toggle', type: 'button', 'data-v': value, onclick: () => (setVerdict(gm, v, cur() === value ? null : value), paint()) }, label()),
  );
  const paint = () => {
    for (const b of btns) {
      const on = b.dataset.v === cur();
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    }
  };
  paint();
  return h('span', { class: 'pred-verdict', role: 'group', 'aria-label': t('結果和預測一樣嗎？') }, h('span', { class: 'muted' }, t('結果和預測：')), btns);
}

/** One version's prediction (版本比較): the sentence, whether it came from G-Bot, and the verdict buttons. */
export function predictionView(gm, v) {
  const p = predictionsOf(gm)[v];
  if (!p || !p.text) return h('div', { class: 'pred-view none' }, t('第 {0} 版沒有寫預測', v));
  return h(
    'div',
    { class: 'pred-view' },
    h('span', { class: 'pred-k' }, t('預測')),
    h('span', { class: 'pred-q' }, p.text, p.source !== 'student' ? h('span', { class: 'ai-tag', title: t('來自 G-Bot 的假設') }, 'AI') : null),
    verdictButtons(gm, v),
  );
}

/**
 * Before a playtest (自己試 / 同學試玩): if this version has no prediction yet, ask for one; then run `then`.
 * The previous version's prediction can be checked here first, if it has not been.
 */
export function askPrediction({ gameMode: gm, owner, then }) {
  if (!needsPrediction(gm)) return then();
  const v = nextVersion(gm);
  const preds = predictionsOf(gm);
  const prevV = Object.keys(preds)
    .map(Number)
    .filter((k) => k < v && preds[k].text && !preds[k].verdict)
    .sort((a, b) => b - a)[0];
  const ai = aiAssumption(gm);
  let source = 'student';
  const text = h('textarea', {
    class: 'pred-text',
    rows: 3,
    maxlength: PREDICTION_MAX,
    placeholder: gm === 'tower' ? t('例如：大部分人會在 2F 打不過石像兵，要回頭找藍寶石') : t('例如：大部分人會在第 22 格的尖刺死，因為跳不夠高'),
    'aria-label': t('你的預測'),
  });
  text.addEventListener('input', () => {
    if (source === 'ai') source = 'ai-edited';
  });
  const close = () => {
    document.removeEventListener('keydown', onKey);
    box.remove();
  };
  const go = (skip) => {
    const s = skip ? '' : text.value.trim();
    setPrediction(gm, v, s ? { text: s, source, at: now() } : { text: '', source: 'student', at: now(), skipped: true });
    close();
    then();
  };
  const onKey = (e) => e.key === 'Escape' && close();
  document.addEventListener('keydown', onKey);
  const box = h(
    'div',
    { class: 'modal-backdrop' },
    h(
      'div',
      { class: 'modal pred-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('試玩第 {0} 版之前', v) },
      h('div', { class: 'pred-head' }, h('h2', {}, t('試玩第 {0} 版之前', v)), h('button', { class: 'b-close', 'aria-label': t('取消'), html: icon('x', 16), onclick: close })),
      prevV
        ? h(
            'div',
            { class: 'pred-prev' },
            h('p', {}, h('b', {}, t('第 {0} 版你預測：', prevV)), preds[prevV].text),
            verdictButtons(gm, prevV),
          )
        : null,
      h('p', { class: 'modal-body' }, t('你預計玩家會怎樣？寫一句你想驗證的預測，試玩後在「比較」對照數據。')),
      ai
        ? h(
            'button',
            { class: 'pred-ai', type: 'button', onclick: () => ((text.value = ai), (source = 'ai'), text.focus()) },
            h('span', { class: 'ai-tag' }, 'AI'),
            h('span', {}, t('用 G-Bot 的假設：{0}', ai)),
          )
        : null,
      text,
      h(
        'div',
        { class: 'modal-actions' },
        h('button', { class: 'btn', type: 'button', onclick: () => go(true) }, t('略過')),
        h('button', { class: 'btn primary', type: 'button', onclick: () => go(false) }, t('開始試玩')),
      ),
    ),
  );
  mount('modal', box, owner);
  // keyboard and mouse: ready to type; touch: no pop-up keyboard before the student has read the box
  if (!document.body.classList.contains('touch')) setTimeout(() => text.focus(), 30);
  return box;
}
