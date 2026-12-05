// Hidden teacher / research panel (left side). Students never see it.
// Open with ?teacher in the URL or Ctrl+Shift+T. Holds data export and housekeeping only —
// all design changes happen inside the game (EditScene).

import { defaultDesign, saveDesign } from '../config.js';
import { state, saveUi, editorKey } from '../state.js';
import { exportSessions, clearSessions, loadSessions } from '../telemetry.js';
import { CAUSE_LABELS } from '../scenes/EndScene.js';
import { fmtTime } from '../scenes/PlayScene.js';
import { h } from './overlay.js';
import { platformMode, exportPlatform, renameNickname, account, isTeacher, NICK_MAX } from '../platform/store.js';

/**
 * 作品平台 (D-032, D-033, D-034). Local: nothing to set. Cloud: the signed-in account's nickname and role; a teacher
 * account can export everything and rename a nickname (their works, playtests, likes and comments follow).
 * Returns { el, update } — update() after sign-in.
 */
function platformSection() {
  const el = h('section', { class: 'summary' });
  const download = (data) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `ggedu-platform-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const update = () => {
    const msg = h('p', { class: 'panel-sub' });
    if (platformMode() === 'local') {
      el.replaceChildren(
        h('h3', {}, '作品平台：本機示範（未設定雲端）'),
        h('p', { class: 'panel-sub' }, '作品只存在這部電腦。設定 Supabase 後，所有登入的人共用一個平台（docs/PLATFORM_SETUP.md）。'),
      );
      return;
    }
    const a = account();
    const teacher = isTeacher();
    const oldName = h('input', { type: 'text', maxlength: NICK_MAX, placeholder: '現在的暱稱' });
    const newName = h('input', { type: 'text', maxlength: NICK_MAX, placeholder: '新暱稱' });
    const rename = async () => {
      msg.textContent = '改名中…';
      try {
        const n = await renameNickname(oldName.value, newName.value);
        msg.textContent = `已改為「${n}」。他的作品、試玩、讚好和留言都已跟着改。`;
        oldName.value = '';
        newName.value = '';
      } catch (e) {
        msg.textContent = e.message;
      }
    };
    el.replaceChildren(
      h('h3', {}, '作品平台：雲端（Google 登入）'),
      h('p', { class: 'panel-sub' }, a && a.nickname ? `這個帳戶：${a.nickname}・${a.role === 'teacher' ? '老師' : '學生'}` : '未登入'),
      h('p', { class: 'panel-sub' }, '學生第一次登入時自己取暱稱；所有登入的人共用一個平台。老師帳戶：在 Supabase 把 profiles.role 設為 teacher（docs/PLATFORM_SETUP.md）。'),
      teacher ? h('div', { class: 'ids' }, h('label', {}, '改暱稱（例如學生用了真名）', oldName), h('label', {}, '→', newName)) : null,
      teacher
        ? h(
            'div',
            { class: 'actions' },
            h('button', { onclick: rename }, '改暱稱'),
            h('button', { onclick: async () => { msg.textContent = '匯出中…'; try { download(await exportPlatform()); msg.textContent = '已匯出'; } catch { msg.textContent = '未能連接作品平台'; } } }, '匯出全部平台數據（JSON）'),
          )
        : null,
      msg,
    );
  };
  update();
  return { el, update };
}

export function buildTeacherPanel(root, game) {
  const summary = h('section', { class: 'summary' }, h('h3', {}, '最近一次試玩'), h('p', { class: 'panel-sub' }, '未有紀錄'));
  const info = h('p', { class: 'version' });
  const designer = h('input', { type: 'text', maxlength: 12, value: state.design.designerId || '' });

  const platform = platformSection();
  const refresh = () => {
    const sessions = loadSessions();
    const peer = sessions.filter((s) => s.mode === 'peer').length;
    info.textContent = `2D 平台 v${state.design.version}・魔塔 v${state.tower.version}　已儲存試玩 ${sessions.length} 次（同學試玩 ${peer} 次）`;
    designer.value = state.design.designerId || '';
    designer.disabled = platformMode() === 'cloud'; // cloud: the nickname belongs to the signed-in account
    platform.update();
  };
  game.events.on('signed-in', refresh);

  root.replaceChildren(
    h('h1', { class: 'panel-title' }, '教師／研究模式'),
    h('p', { class: 'panel-sub' }, 'GGEdu v0.11・學生看不到這個面板（Ctrl+Shift+T 開關）'),
    h(
      'div',
      { class: 'ids' },
      h('label', {}, '設計者暱稱', designer),
    ),
    h(
      'div',
      { class: 'actions' },
      h('button', { onclick: () => { state.design.designerId = designer.value.trim(); saveDesign(state.design); refresh(); } }, '儲存設計者暱稱'),
      h('button', { class: 'primary', onclick: () => exportSessions(state.design, state.tower) }, '匯出試玩數據（JSON）'),
      h('button', { onclick: () => { if (confirm('確定清除這部電腦上所有試玩數據？此動作不能復原。（建議先匯出）')) { clearSessions(); refresh(); } } }, '清除這部電腦上的試玩數據'),
      h('button', {
        onclick: () => {
          if (!confirm('把 2D 平台的設計重設為預設（包括地圖）？魔塔不受影響。此動作不能復原。')) return;
          const keepId = state.design.designerId;
          state.design = defaultDesign();
          state.design.designerId = keepId;
          saveDesign(state.design);
          state.ui = { seen: {} };
          saveUi();
          game.scene.getScenes(true).forEach((s) => s.scene.stop());
          game.scene.start(editorKey());
          refresh();
        },
      }, '重設 2D 平台設計為預設'),
    ),
    info,
    platform.el,
    summary,
  );

  game.events.on('run-ended', (session) => {
    const s = session.summary;
    if (session.gameMode === 'tower') {
      const hero = s.hero ? `HP ${s.hero.hp}・攻 ${s.hero.atk}・防 ${s.hero.def}` : '—';
      summary.replaceChildren(
        h('h3', {}, `最近一次試玩（魔塔 v${session.designVersion}・${session.mode === 'peer' ? '同學試玩' : '自己試'}）`),
        h(
          'dl',
          {},
          h('dt', {}, '結果'), h('dd', {}, { clear: '通關', restart: '中途重來', quit: '中途離開' }[s.outcome] || s.outcome),
          h('dt', {}, '試玩者'), h('dd', {}, session.testerId || '—'),
          h('dt', {}, '總時間'), h('dd', {}, fmtTime(s.totalTime)),
          h('dt', {}, '最高'), h('dd', {}, `第 ${s.topFloor} 層`),
          h('dt', {}, '戰鬥'), h('dd', {}, `${s.fights} 次（打不過 ${s.refused} 次）`),
          h('dt', {}, '開門'), h('dd', {}, `${s.doors} 道`),
          h('dt', {}, '最後'), h('dd', {}, hero),
        ),
      );
      refresh();
      return;
    }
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
