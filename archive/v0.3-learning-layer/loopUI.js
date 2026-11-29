// Five-step loop UI: the stepper in the top bar and the cards for each step.
// Cards are short on purpose (taps more than typing) — students with passive habits give up on long forms.

import { h, addToOverlay } from './overlay.js';
import { icon } from './icons.js';
import { STEPS, STEP_LABELS, stepIndex, isAccurate, roundsOf, journal } from '../learning/journal.js';
import { MISSIONS } from '../missions.js';
import { CAUSE_LABELS } from '../scenes/EndScene.js';

export const GOALS = ['緊張刺激', '有挑戰', '探索發現', '爽快', '驚喜', '輕鬆'];
const CONFIDENCE = [['sure', '好肯定'], ['half', '一半半'], ['guess', '估下']];
const AI_USE = [['used', '有用，照用了'], ['adapted', '改了才用'], ['notUseful', '沒有用'], ['notAsked', '沒有問']];
const STEP_HELP = {
  think: '先想：未問 AI 之前，定下目標體驗、寫下自己的想法和預測。',
  ask: '再問：用 AI 夥伴的卡，要選擇、要質疑、問原因、看例子。',
  check: '要驗：請同學試玩，比較你的預測和真實結果。',
  decide: '我定：根據結果，自己決定保留還是再改，並寫下原因。',
  reflect: '回看：看看你估得準不準、AI 幫了甚麼、你學到甚麼。',
};

// ---------- small form components ----------

function chips(options, { max = 1, selected = [] } = {}) {
  const sel = new Set(selected);
  const wrap = h('div', { class: 'chips' });
  const render = () =>
    wrap.replaceChildren(
      ...options.map(([v, label]) =>
        h(
          'button',
          {
            class: `chip${sel.has(v) ? ' on' : ''}`,
            'aria-pressed': String(sel.has(v)),
            onclick: () => {
              if (sel.has(v)) sel.delete(v);
              else {
                if (max === 1) sel.clear();
                if (sel.size >= max) return;
                sel.add(v);
              }
              render();
            },
          },
          label,
        ),
      ),
    );
  render();
  return { el: wrap, get: () => [...sel] };
}

function scale(label, low, high, value) {
  let v = value ?? null;
  const row = h('div', { class: 'scale' });
  const render = () =>
    row.replaceChildren(
      h('span', { class: 'scale-end' }, low),
      ...[1, 2, 3, 4, 5].map((n) => h('button', { class: `scale-n${v === n ? ' on' : ''}`, 'aria-label': `${label} ${n}`, onclick: () => { v = n; render(); } }, String(n))),
      h('span', { class: 'scale-end' }, high),
    );
  render();
  return { el: h('div', { class: 'field-row' }, h('span', { class: 'field-label' }, label), row), get: () => v };
}

function counter(label, value = 2, min = 0, max = 20) {
  let v = value;
  const num = h('span', { class: 'count-n' }, String(v));
  const set = (n) => { v = Math.max(min, Math.min(max, n)); num.textContent = v >= max ? `${max}+` : String(v); };
  set(v);
  const el = h(
    'div',
    { class: 'field-row' },
    h('span', { class: 'field-label' }, label),
    h('div', { class: 'counter' }, h('button', { class: 'btn small', 'aria-label': '減少', onclick: () => set(v - 1) }, '−'), num, h('button', { class: 'btn small', 'aria-label': '增加', onclick: () => set(v + 1) }, '+')),
  );
  return { el, get: () => v };
}

function text(label, placeholder, value = '', maxlength = 80) {
  const input = h('input', { type: 'text', maxlength, placeholder, value, 'aria-label': label });
  return { el: h('label', { class: 'field-col' }, h('span', { class: 'field-label' }, label), input), get: () => input.value.trim(), input };
}

function section(title, ...children) {
  return h('div', { class: 'card-section' }, h('div', { class: 'card-section-title' }, title), ...children);
}

function card({ owner, title, sub, children, actions, wide }) {
  const err = h('p', { class: 'modal-error', role: 'alert' });
  const box = h(
    'div',
    { class: 'modal-backdrop' },
    h('div', { class: `modal card${wide ? ' wide' : ''}`, role: 'dialog', 'aria-label': title }, h('h2', {}, title), sub ? h('p', { class: 'modal-body' }, sub) : null, ...children, err, h('div', { class: 'modal-actions' }, actions)),
  );
  addToOverlay(box, owner);
  const first = box.querySelector('input');
  if (first) setTimeout(() => first.focus(), 30);
  return { box, close: () => box.remove(), error: (t) => (err.textContent = t) };
}

// ---------- stepper ----------

export function buildStepper(round, onClick) {
  const cur = round ? stepIndex(round.step) : -1;
  return h(
    'div',
    { class: 'stepper', role: 'list', 'aria-label': '五步循環' },
    STEPS.map((s, i) =>
      h(
        'button',
        { class: `step${i < cur ? ' done' : ''}${i === cur ? ' current' : ''}`, role: 'listitem', title: STEP_HELP[s], 'aria-current': i === cur ? 'step' : null, onclick: () => onClick(s) },
        h('span', { class: 'step-n', html: i < cur ? icon('check', 12) : String(i + 1) }),
        STEP_LABELS[s],
      ),
    ),
  );
}

export function stepHelp(step) {
  return STEP_HELP[step];
}

// ---------- 先想 Think ----------

function predictionFields(mission, initial = {}) {
  const deathsLabel = mission.focusLevel === 2 ? '在 Boss 房會死幾多次？' : '在第 1 關會死幾多次？';
  const deaths = counter(deathsLabel, initial.deaths ?? 2);
  const tension = scale('會有多緊張？', '不緊張', '非常緊張', initial.tension);
  const frustration = scale('會有多挫敗？', '不挫敗', '非常挫敗', initial.frustration);
  const conf = chips(CONFIDENCE, { selected: initial.confidence ? [initial.confidence] : [] });
  const els = [deaths.el, tension.el, frustration.el, h('div', { class: 'field-row' }, h('span', { class: 'field-label' }, '你有多肯定？'), conf.el)];
  const get = () => ({ deaths: deaths.get(), tension: tension.get(), frustration: frustration.get(), confidence: conf.get()[0] || null });
  return { els, get };
}

export function thinkCard({ owner, mission, onDone }) {
  const goals = chips(GOALS.map((g) => [g, g]), { max: 2 });
  const idea = text('我的初步想法', mission.idea);
  const pred = predictionFields(mission);
  const c = card({
    owner,
    title: `先想・${mission.name}`,
    sub: `目標：${mission.goal}　問 AI 之前，先寫下你自己的想法和預測。`,
    children: [
      section('1. 你想玩家有甚麼感受？（揀 1 至 2 個）', goals.el),
      section('2. 你打算怎樣做？', idea.el),
      section('3. 預測：第一次玩的人……', ...pred.els),
    ],
    actions: [h('button', { class: 'btn primary', onclick: () => submit() }, '完成「先想」', h('span', { html: icon('arrow-right', 16) }))],
  });
  function submit() {
    const p = pred.get();
    if (!goals.get().length) return c.error('請揀最少 1 個你想玩家有的感受');
    if (idea.get().length < 4) return c.error('請寫下你的初步想法（一句就可以）');
    if (!p.tension || !p.frustration) return c.error('請預測緊張和挫敗的程度');
    if (!p.confidence) return c.error('請揀你有多肯定');
    c.close();
    onDone({ goals: goals.get(), idea: idea.get(), prediction: { deaths: p.deaths, tension: p.tension, frustration: p.frustration }, confidence: p.confidence, at: new Date().toISOString() });
  }
  return c;
}

/** Read-only view of a finished Think step. */
export function thinkRecordCard({ owner, mission, think }) {
  const c = card({
    owner,
    title: `先想（已完成）・${mission.name}`,
    children: [
      h('dl', { class: 'record' }, h('dt', {}, '目標體驗'), h('dd', {}, think.goals.join('、')), h('dt', {}, '我的想法'), h('dd', {}, think.idea), h('dt', {}, '預測死亡'), h('dd', {}, `${think.prediction.deaths} 次`), h('dt', {}, '預測緊張／挫敗'), h('dd', {}, `${think.prediction.tension}／${think.prediction.frustration}`)),
    ],
    actions: [h('button', { class: 'btn primary', onclick: () => c.close() }, '關閉')],
  });
  return c;
}

// ---------- 要驗 Check: before / after a peer playtest ----------

export function peerPredictCard({ owner, mission, initial, designerId, onStart }) {
  const tester = text('試玩同學的編號', '例如 S07', '', 12);
  const pred = predictionFields(mission, initial);
  const c = card({
    owner,
    title: '同學試玩：最後預測',
    sub: '同學坐過來之前，你可以根據剛才和 AI 的討論、自己試玩的經驗，更新預測。試玩時不要提示他怎樣玩。',
    children: [tester.el, section('第一次玩的同學……', ...pred.els)],
    actions: [
      h('button', { class: 'btn', onclick: () => c.close() }, '取消'),
      h('button', { class: 'btn primary', onclick: () => submit() }, '開始試玩'),
    ],
  });
  function submit() {
    const id = tester.get();
    const p = pred.get();
    if (!id) return c.error('請先輸入試玩同學的編號');
    if (id === designerId) return c.error('試玩者要是另一位同學（編號不可以和設計者相同）');
    if (!p.tension || !p.frustration || !p.confidence) return c.error('請完成所有預測');
    c.close();
    onStart(id, { deaths: p.deaths, tension: p.tension, frustration: p.frustration }, p.confidence);
  }
  return c;
}

export function ratingCard({ owner, testerId, onDone }) {
  const tension = scale('有多緊張？', '不緊張', '非常緊張');
  const frustration = scale('有多挫敗？', '不挫敗', '非常挫敗');
  const fun = scale('有多好玩？', '不好玩', '非常好玩');
  const comment = text('一句意見（可以不填）', '例如：第二隻飛行怪太快');
  const c = card({
    owner,
    title: `試玩同學 ${testerId}：你的感受`,
    sub: '這部份由試玩的同學填寫。設計者請先不要看。',
    children: [tension.el, frustration.el, fun.el, comment.el],
    actions: [h('button', { class: 'btn primary', onclick: () => submit() }, '交回設計者')],
  });
  function submit() {
    if (!tension.get() || !frustration.get() || !fun.get()) return c.error('請完成三題評分');
    c.close();
    onDone({ tension: tension.get(), frustration: frustration.get(), fun: fun.get(), comment: comment.get() });
  }
  return c;
}

const OUTCOME = { clear: '通關', gameover: 'Game Over', quit: '中途離開', restart: '中途重來' };

export function resultCard({ owner, check, mission, onNext }) {
  const p = check.prediction;
  const a = check.actual;
  const mark = (ok) => (ok == null ? '—' : ok ? '估得準' : '有落差');
  const row = (label, pv, av, ok) => h('tr', {}, h('th', {}, label), h('td', {}, pv ?? '—'), h('td', {}, av ?? '—'), h('td', { class: ok == null ? '' : ok ? 'ok' : 'miss' }, mark(ok)));
  const where = mission.focusLevel === 2 ? 'Boss 房' : '第 1 關';
  const c = card({
    owner,
    title: '要驗：你的預測 vs 真實結果',
    sub: `試玩同學 ${check.testerId}・設計版本 v${check.designVersion}・結果：${OUTCOME[a.outcome] || a.outcome}${a.reachedFocus === false ? `（未到${where}）` : ''}`,
    wide: true,
    children: [
      h(
        'table',
        { class: 'result' },
        h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, '你估'), h('th', {}, '真實'), h('th', {}, ''))),
        h(
          'tbody',
          {},
          row(`${where}死亡次數`, p.deaths, a.deaths, check.calibration.deaths),
          row('緊張感（1–5）', p.tension, a.tension, check.calibration.tension),
          row('挫敗感（1–5）', p.frustration, a.frustration, check.calibration.frustration),
          row('好玩程度（1–5）', '—', a.fun, null),
        ),
      ),
      a.topCause ? h('p', { class: 'modal-body' }, `最多死在：${CAUSE_LABELS[a.topCause] || a.topCause}`) : null,
      a.comment ? h('p', { class: 'modal-body' }, `同學意見：「${a.comment}」`) : null,
    ],
    actions: [h('button', { class: 'btn primary', onclick: () => { c.close(); onNext(); } }, '下一步：我定', h('span', { html: icon('arrow-right', 16) }))],
  });
  return c;
}

// ---------- 我定 Decide ----------

export function decideCard({ owner, onDone }) {
  const choice = chips([['keep', '保留這個設計'], ['change', '再改一次']]);
  const reason = text('因為……', '例如：同學死了 6 次，比我估的多很多，尖刺太密');
  const ai = chips(AI_USE);
  const c = card({
    owner,
    title: '我定',
    sub: '看完試玩結果，由你自己決定。',
    children: [section('你決定：', choice.el), reason.el, section('AI 夥伴的意見對你有沒有用？', ai.el)],
    actions: [h('button', { class: 'btn primary', onclick: () => submit() }, '確定')],
  });
  function submit() {
    if (!choice.get()[0]) return c.error('請揀保留或再改');
    if (reason.get().length < 4) return c.error('請寫下原因（一句就可以）');
    if (!ai.get()[0]) return c.error('請揀 AI 夥伴的意見有沒有用');
    c.close();
    onDone({ choice: choice.get()[0], reason: reason.get(), aiUse: ai.get()[0], at: new Date().toISOString() });
  }
  return c;
}

// ---------- 回看 Reflect ----------

function askSummary(round) {
  const n = (k) => round.asks.filter((a) => a.kind === k).length;
  return `你問了 AI 夥伴 ${round.asks.length} 次（要選擇 ${n('options')}、質疑 ${n('critique')}、問原因 ${n('why')}、看例子 ${n('example')}），回應了 ${round.replies.length} 個問題。`;
}

export function reflectCard({ owner, round, onDone }) {
  const checks = round.checks.map((ch) =>
    h('li', {}, `第 ${ch.iteration} 次試玩：死亡 你估 ${ch.prediction.deaths}／真實 ${ch.actual.deaths}（${ch.calibration.deaths ? '準' : '有落差'}）；緊張 ${ch.prediction.tension}／${ch.actual.tension}；挫敗 ${ch.prediction.frustration}／${ch.actual.frustration}`),
  );
  const aiLabels = Object.fromEntries(AI_USE);
  const decisions = round.decisions.map((d) => h('li', {}, `${d.choice === 'keep' ? '保留' : '再改'}：${d.reason}（AI 意見：${aiLabels[d.aiUse]}）`));
  const surprise = text('最出乎你意料的是……', '例如：同學根本沒有發現檢查點');
  const next = text('下次設計之前，我會先……', '例如：先估玩家會在哪裏卡住');
  const c = card({
    owner,
    title: '回看',
    wide: true,
    children: [
      section('你的預測準不準？', h('ul', { class: 'record-list' }, checks.length ? checks : h('li', {}, '未有同學試玩'))),
      section('你和 AI 夥伴', h('p', { class: 'modal-body' }, askSummary(round)), h('ul', { class: 'record-list' }, decisions)),
      surprise.el,
      next.el,
    ],
    actions: [h('button', { class: 'btn primary', onclick: () => submit() }, '完成任務')],
  });
  function submit() {
    if (surprise.get().length < 2 || next.get().length < 2) return c.error('請完成兩句反思');
    c.close();
    onDone({ surprise: surprise.get(), next: next.get(), at: new Date().toISOString() });
  }
  return c;
}

// ---------- design journal (the "metacognition mirror") ----------

export function journalCard({ owner }) {
  const items = [];
  let total = 0;
  let accurate = 0;
  let feelTotal = 0;
  let feelAccurate = 0;
  for (const m of MISSIONS.filter((x) => x.id !== 0)) {
    for (const r of roundsOf(m.id)) {
      for (const ch of r.checks) {
        total += 1;
        if (ch.calibration.deaths) accurate += 1;
        for (const k of ['tension', 'frustration']) {
          feelTotal += 1;
          if (ch.calibration[k]) feelAccurate += 1;
        }
      }
      items.push(
        h(
          'div',
          { class: 'journal-item' },
          h('div', { class: 'journal-head' }, h('strong', {}, m.name), h('span', {}, r.step === 'done' ? '已完成' : `進行中：${STEP_LABELS[r.step]}`)),
          r.think ? h('p', {}, `目標：${r.think.goals.join('、')}　想法：${r.think.idea}`) : h('p', {}, '未完成「先想」'),
          ...r.checks.map((ch) => h('p', { class: 'muted' }, `試玩 ${ch.iteration}（${ch.testerId}）：死亡 估 ${ch.prediction.deaths}／真 ${ch.actual.deaths}　緊張 估 ${ch.prediction.tension}／真 ${ch.actual.tension}`)),
          r.reflect ? h('p', {}, `反思：${r.reflect.surprise}；下次會先${r.reflect.next}`) : null,
        ),
      );
    }
  }
  const mirror = total
    ? `你的預測準確度：死亡次數 ${accurate}/${total} 次估得準；玩家感受 ${feelAccurate}/${feelTotal} 次估得準。`
    : '未有同學試玩的記錄。每次試玩前先預測，這裏會顯示你估得有多準。';
  const c = card({
    owner,
    title: '設計日誌',
    sub: mirror,
    wide: true,
    children: [h('div', { class: 'journal' }, items.length ? items : h('p', { class: 'modal-body' }, '未有記錄。'))],
    actions: [h('button', { class: 'btn primary', onclick: () => c.close() }, '關閉')],
  });
  return c;
}

export { isAccurate, journal };
