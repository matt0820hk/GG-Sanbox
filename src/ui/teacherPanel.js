// Hidden teacher / research panel (left side). Students never see it.
// Open with ?teacher in the URL or Ctrl+Shift+T. Holds data export and housekeeping only —
// all design changes happen inside the game (EditScene).

import { defaultDesign, saveDesign } from '../config.js';
import { state, saveUi } from '../state.js';
import { exportSessions, clearSessions, loadSessions } from '../telemetry.js';
import { CAUSE_LABELS } from '../scenes/EndScene.js';
import { fmtTime } from '../scenes/PlayScene.js';
import { h } from './overlay.js';
import { platformMode, classCode, setClassCode, exportClass } from '../platform/store.js';

/** 作品平台 (D-032): mode, class code (the students' link is ?class=CODE), class export (cloud). */
function platformSection() {
  const cloud = platformMode() === 'cloud';
  const code = h('input', { type: 'text', maxlength: 20, value: classCode() });
  const msg = h('p', { class: 'panel-sub' });
  const download = (data) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `ggedu-platform-${classCode()}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return h(
    'section',
    { class: 'summary' },
    h('h3', {}, `作品平台：${cloud ? '雲端' : '本機示範（未設定雲端）'}`),
    h('div', { class: 'ids' }, h('label', {}, '班別代碼（英文字母、數字、-）', code)),
    h(
      'div',
      { class: 'actions' },
      h('button', { onclick: () => { msg.textContent = setClassCode(code.value.trim()) ? `已設定：學生連結加上 ?class=${classCode()}` : '代碼只可用英文字母、數字和 -（最多 20 個）'; } }, '儲存班別代碼'),
      cloud
        ? h('button', { onclick: async () => { msg.textContent = '匯出中…'; try { download(await exportClass()); msg.textContent = '已匯出'; } catch { msg.textContent = '未能連接作品平台'; } } }, '匯出全班平台數據（JSON）')
        : null,
    ),
    msg,
  );
}

export function buildTeacherPanel(root, game) {
  const summary = h('section', { class: 'summary' }, h('h3', {}, '最近一次試玩'), h('p', { class: 'panel-sub' }, '未有紀錄'));
  const info = h('p', { class: 'version' });
  const designer = h('input', { type: 'text', maxlength: 12, value: state.design.designerId || '' });

  const refresh = () => {
    const sessions = loadSessions();
    const peer = sessions.filter((s) => s.mode === 'peer').length;
    info.textContent = `設計版本 v${state.design.version}　已儲存試玩 ${sessions.length} 次（同學試玩 ${peer} 次）`;
    designer.value = state.design.designerId || '';
  };

  root.replaceChildren(
    h('h1', { class: 'panel-title' }, '教師／研究模式'),
    h('p', { class: 'panel-sub' }, 'GGEdu v0.10・學生看不到這個面板（Ctrl+Shift+T 開關）'),
    h(
      'div',
      { class: 'ids' },
      h('label', {}, '設計者編號', designer),
    ),
    h(
      'div',
      { class: 'actions' },
      h('button', { onclick: () => { state.design.designerId = designer.value.trim(); saveDesign(state.design); refresh(); } }, '儲存設計者編號'),
      h('button', { class: 'primary', onclick: () => exportSessions(state.design) }, '匯出試玩數據（JSON）'),
      h('button', { onclick: () => { if (confirm('確定清除這部電腦上所有試玩數據？此動作不能復原。（建議先匯出）')) { clearSessions(); refresh(); } } }, '清除這部電腦上的試玩數據'),
      h('button', {
        onclick: () => {
          if (!confirm('把設計重設為預設（包括地圖）？此動作不能復原。')) return;
          const keepId = state.design.designerId;
          state.design = defaultDesign();
          state.design.designerId = keepId;
          saveDesign(state.design);
          state.ui = { seen: {} };
          saveUi();
          game.scene.getScenes(true).forEach((s) => s.scene.stop());
          game.scene.start('Edit');
          refresh();
        },
      }, '重設設計為預設'),
    ),
    info,
    platformSection(),
    summary,
  );

  game.events.on('run-ended', (session) => {
    const s = session.summary;
    const outcome = { clear: '通關', gameover: 'Game Over', restart: '中途重來', quit: '中途離開' }[s.outcome] || s.outcome;
    const causes = Object.entries(s.deathCauses).map(([c, n]) => `${CAUSE_LABELS[c] || c} ×${n}`).join('、') || '—';
    summary.replaceChildren(
      h('h3', {}, `最近一次試玩（v${session.designVersion}・${session.mode === 'peer' ? '同學試玩' : '自己試'}）`),
      h(
        'dl',
        {},
        h('dt', {}, '結果'), h('dd', {}, outcome),
        h('dt', {}, '試玩者'), h('dd', {}, session.testerId || '—'),
        h('dt', {}, '總時間'), h('dd', {}, fmtTime(s.totalTime)),
        h('dt', {}, '死亡'), h('dd', {}, `${s.deaths} 次`),
        h('dt', {}, '死因'), h('dd', {}, causes),
        h('dt', {}, '寶物'), h('dd', {}, `${s.maxTreasures}/8`),
      ),
    );
    refresh();
  });

  refresh();
}
