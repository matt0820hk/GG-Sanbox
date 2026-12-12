// Hidden teacher / research panel (left side). Students never see it.
// Open with ?teacher in the URL or Ctrl+Shift+T. Holds data export and housekeeping only —
// all design changes happen inside the game (EditScene).

import { defaultDesign, saveDesign } from '../config.js';
import { state, saveUi, editorKey } from '../state.js';
import { exportSessions, clearSessions, loadSessions } from '../telemetry.js';
import { CAUSE_LABELS } from '../scenes/EndScene.js';
import { fmtTime } from '../scenes/PlayScene.js';
import { h } from './overlay.js';
import { platformMode, exportPlatform, renameNickname, account, isTeacher, NICK_MAX, getAppSetting, setAppSetting } from '../platform/store.js';
import { loadAiLog, refreshAiSettings } from '../ai/client.js';
import { t } from '../i18n.js';

function download(data, name) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${name}-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

/**
 * 作品平台 (D-032, D-033, D-034). Local: nothing to set. Cloud: the signed-in account's nickname and role; a teacher
 * account can export everything and rename a nickname (their works, playtests, likes and comments follow).
 * Returns { el, update } — update() after sign-in.
 */
function platformSection() {
  const el = h('section', { class: 'summary' });
  const update = () => {
    const msg = h('p', { class: 'panel-sub' });
    if (platformMode() === 'local') {
      el.replaceChildren(
        h('h3', {}, t('作品平台：本機示範（未設定雲端）')),
        h('p', { class: 'panel-sub' }, t('作品只存在這部電腦。設定 Supabase 後，所有登入的人共用一個平台（docs/PLATFORM_SETUP.md）。')),
      );
      return;
    }
    const a = account();
    const teacher = isTeacher();
    const oldName = h('input', { type: 'text', maxlength: NICK_MAX, placeholder: t('現在的暱稱') });
    const newName = h('input', { type: 'text', maxlength: NICK_MAX, placeholder: t('新暱稱') });
    const rename = async () => {
      msg.textContent = t('改名中…');
      try {
        const n = await renameNickname(oldName.value, newName.value);
        msg.textContent = t('已改為「{0}」。他的作品、試玩、讚好和留言都已跟着改。', n);
        oldName.value = '';
        newName.value = '';
      } catch (e) {
        msg.textContent = e.message;
      }
    };
    el.replaceChildren(
      h('h3', {}, t('作品平台：雲端（Google 登入）')),
      h('p', { class: 'panel-sub' }, a && a.nickname ? t('這個帳戶：{0}・{1}', a.nickname, a.role === 'teacher' ? t('老師') : t('學生')) : t('未登入')),
      h('p', { class: 'panel-sub' }, t('學生第一次登入時自己取暱稱；所有登入的人共用一個平台。老師帳戶：在 Supabase 把 profiles.role 設為 teacher（docs/PLATFORM_SETUP.md）。')),
      teacher ? h('div', { class: 'ids' }, h('label', {}, t('改暱稱（例如學生用了真名）'), oldName), h('label', {}, '→', newName)) : null,
      teacher
        ? h(
            'div',
            { class: 'actions' },
            h('button', { onclick: rename }, t('改暱稱')),
            h('button', { onclick: async () => { msg.textContent = t('匯出中…'); try { download(await exportPlatform(), 'ggedu-platform'); msg.textContent = t('已匯出'); } catch { msg.textContent = t('未能連接作品平台'); } } }, t('匯出全部平台數據（JSON）')),
          )
        : null,
      msg,
    );
  };
  update();
  return { el, update };
}

/**
 * G-Bot (D-038): the switch for 「幫我改」 and the conversation export (research data). Cloud: the switch is for every
 * student and only a teacher account can change it; all conversations are in 「匯出全部平台數據」.
 */
function aiSection() {
  const msg = h('p', { class: 'panel-sub' });
  const box = h('input', { type: 'checkbox' });
  const scaffold = h(
    'select',
    { class: 'pill-select', 'aria-label': t('「幫我改」改完之後，要驗證的假設：') },
    h('option', { value: 'demo' }, t('示範（第一星期）：G-Bot 寫出')),
    h('option', { value: 'fade' }, t('撤架（第二星期）：學生自己想')),
  );
  const note = h('p', { class: 'panel-sub' });
  const el = h(
    'section',
    { class: 'summary' },
    h('h3', {}, t('G-Bot（AI 助手）')),
    note,
    h('label', { class: 'switch' }, box, t('允許學生用「幫我改」（G-Bot 直接改遊戲）')),
    // 課程 v2 §5: week 1 示範, week 2 撤架.
    h('label', { class: 'pick' }, t('「幫我改」改完之後，要驗證的假設：'), scaffold),
    h('div', { class: 'actions' }, h('button', { onclick: () => download(loadAiLog(), 'ggedu-ai') }, t('匯出這部電腦的 G-Bot 對話（JSON）'))),
    msg,
  );
  scaffold.addEventListener('change', async () => {
    const v = scaffold.value;
    msg.textContent = t('儲存中…');
    try {
      await setAppSetting('ai_scaffold', v);
      await refreshAiSettings();
      msg.textContent = v === 'fade' ? t('撤架：G-Bot 改完會反問學生，這個改動假設了玩家會怎樣。') : t('示範：G-Bot 改完會寫出要驗證的假設。');
    } catch {
      scaffold.value = v === 'fade' ? 'demo' : 'fade';
      msg.textContent = t('未能儲存');
    }
  });
  box.addEventListener('change', async () => {
    const on = box.checked;
    msg.textContent = t('儲存中…');
    try {
      await setAppSetting('ai_build', on);
      await refreshAiSettings();
      msg.textContent = on ? t('學生可以用「幫我改」。') : t('已關閉「幫我改」：學生只可以用「問我」。');
    } catch {
      box.checked = !on;
      msg.textContent = t('未能儲存');
    }
  });
  const update = async () => {
    const cloud = platformMode() === 'cloud';
    note.textContent = cloud
      ? t('開關對所有學生生效，只有老師帳戶可以改。每次對話都會記錄作研究數據；全部學生的對話在「匯出全部平台數據」裏面。')
      : t('本機示範：開關只影響這部電腦。每次對話都會記錄在這部電腦，可以匯出。');
    box.disabled = cloud && !isTeacher();
    scaffold.disabled = box.disabled;
    box.checked = (await getAppSetting('ai_build', true)) !== false;
    scaffold.value = (await getAppSetting('ai_scaffold', 'demo')) === 'fade' ? 'fade' : 'demo';
  };
  update();
  return { el, update };
}

export function buildTeacherPanel(root, game) {
  const summary = h('section', { class: 'summary' }, h('h3', {}, t('最近一次試玩')), h('p', { class: 'panel-sub' }, t('未有紀錄')));
  const info = h('p', { class: 'version' });
  const designer = h('input', { type: 'text', maxlength: 12, value: state.design.designerId || '' });

  const platform = platformSection();
  const ai = aiSection();
  const refresh = () => {
    const sessions = loadSessions();
    const peer = sessions.filter((s) => s.mode === 'peer').length;
    info.textContent = t('2D 平台 v{0}・魔塔 v{1}　已儲存試玩 {2} 次（同學試玩 {3} 次）', state.design.version, state.tower.version, sessions.length, peer);
    designer.value = state.design.designerId || '';
    designer.disabled = platformMode() === 'cloud'; // cloud: the nickname belongs to the signed-in account
    platform.update();
    ai.update();
  };
  game.events.on('signed-in', refresh);

  root.replaceChildren(
    h('h1', { class: 'panel-title' }, t('教師／研究模式')),
    h('p', { class: 'panel-sub' }, t('GGEdu v{0}・學生看不到這個面板（Ctrl+Shift+T 開關）', '0.14')),
    h(
      'div',
      { class: 'ids' },
      h('label', {}, t('設計者暱稱'), designer),
    ),
    h(
      'div',
      { class: 'actions' },
      h('button', { onclick: () => { state.design.designerId = designer.value.trim(); saveDesign(state.design); refresh(); } }, t('儲存設計者暱稱')),
      h('button', { class: 'primary', onclick: () => exportSessions(state.design, state.tower) }, t('匯出試玩數據（JSON）')),
      h('button', { onclick: () => { if (confirm(t('確定清除這部電腦上所有試玩數據？此動作不能復原。（建議先匯出）'))) { clearSessions(); refresh(); } } }, t('清除這部電腦上的試玩數據')),
      h('button', {
        onclick: () => {
          if (!confirm(t('把 2D 平台的設計重設為預設（包括地圖）？魔塔不受影響。此動作不能復原。'))) return;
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
      }, t('重設 2D 平台設計為預設')),
    ),
    info,
    platform.el,
    ai.el,
    summary,
  );

  game.events.on('run-ended', (session) => {
    const s = session.summary;
    if (session.gameMode === 'tower') {
      const hero = s.hero ? t('HP {0}・攻 {1}・防 {2}', s.hero.hp, s.hero.atk, s.hero.def) : '—';
      summary.replaceChildren(
        h('h3', {}, t('最近一次試玩（魔塔 v{0}・{1}）', session.designVersion, session.mode === 'peer' ? t('同學試玩') : t('自己試'))),
        h(
          'dl',
          {},
          h('dt', {}, t('結果')), h('dd', {}, { clear: t('通關'), restart: t('中途重來'), quit: t('中途離開') }[s.outcome] || s.outcome),
          h('dt', {}, t('試玩者')), h('dd', {}, session.testerId || '—'),
          h('dt', {}, t('總時間')), h('dd', {}, fmtTime(s.totalTime)),
          h('dt', {}, t('最高')), h('dd', {}, t('第 {0} 層', s.topFloor)),
          h('dt', {}, t('戰鬥')), h('dd', {}, t('{0} 次（打不過 {1} 次）', s.fights, s.refused)),
          h('dt', {}, t('開門')), h('dd', {}, t('{0} 道', s.doors)),
          h('dt', {}, t('最後')), h('dd', {}, hero),
        ),
      );
      refresh();
      return;
    }
    const outcome = { clear: t('通關'), gameover: 'Game Over', restart: t('中途重來'), quit: t('中途離開') }[s.outcome] || s.outcome;
    const causes = Object.entries(s.deathCauses).map(([c, n]) => `${CAUSE_LABELS[c] || c} ×${n}`).join(t('、')) || '—';
    summary.replaceChildren(
      h('h3', {}, t('最近一次試玩（v{0}・{1}）', session.designVersion, session.mode === 'peer' ? t('同學試玩') : t('自己試'))),
      h(
        'dl',
        {},
        h('dt', {}, t('結果')), h('dd', {}, outcome),
        h('dt', {}, t('試玩者')), h('dd', {}, session.testerId || '—'),
        h('dt', {}, t('總時間')), h('dd', {}, fmtTime(s.totalTime)),
        h('dt', {}, t('死亡')), h('dd', {}, t('{0} 次', s.deaths)),
        h('dt', {}, t('死因')), h('dd', {}, causes),
        h('dt', {}, t('寶物')), h('dd', {}, `${s.maxTreasures}/8`),
      ),
    );
    refresh();
  });

  refresh();
}
