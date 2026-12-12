// The two app tabs (分頁) at the top-left: 設計室 (the editor of the current mode) and 作品平台 (PlatformScene, D-032).
// 設計室 also has the mode switch 2D 平台｜魔塔 (D-035): each mode keeps its own design.
// langSwitch(): the interface language 中文｜EN (src/i18n.js), under the game next to the controls line (main.js).

import { h } from './overlay.js';
import { icon } from './icons.js';
import { switchTab, switchGameMode, currentGameMode, onSaveStatus, currentSaveStatus } from '../state.js';
import { t, LANGS, currentLang, setLang } from '../i18n.js';

export function appTabs(game, active) {
  const tab = (key, ic, label) =>
    h(
      'button',
      {
        class: `app-tab${active === key ? ' on' : ''}`,
        role: 'tab',
        'aria-selected': String(active === key),
        onclick: () => active !== key && switchTab(game, key),
      },
      h('span', { html: icon(ic, 15) }),
      label,
    );
  return h('div', { class: 'app-tabs', role: 'tablist', 'aria-label': 'GGEdu' }, h('span', { class: 'brand-dot' }), tab('Edit', 'pencil', t('設計室')), tab('Platform', 'layout-grid', t('作品平台')));
}

/** The main action of a screen (UI v2, D-042): accent fill, cut corner, condensed type. At most one per screen. */
export function goButton(label, onclick, ic, attrs = {}) {
  return h(
    'button',
    { class: 'go', onclick, ...attrs },
    h('b', {}, h('span', {}, ic ? h('span', { class: 'go-ico', html: icon(ic, 20) }) : null, label)),
  );
}

/** 中文｜EN. Switching saves the designs and reloads the page, so main.js turns it off while a game is being played. */
export function langSwitch() {
  const cur = currentLang();
  return h(
    'div',
    { class: 'lang-switch', role: 'group', 'aria-label': 'Language / 語言', title: 'Language / 語言' },
    Object.entries(LANGS).map(([code, label]) =>
      h('button', { class: `lang-btn${cur === code ? ' on' : ''}`, 'aria-pressed': String(cur === code), lang: code === 'en' ? 'en' : 'zh-Hant', onclick: () => setLang(code) }, label),
    ),
  );
}

/** 設計室: 2D 平台｜魔塔. */
export function modeSwitch(game) {
  const cur = currentGameMode();
  const btn = (mode, ic, label, title) =>
    h(
      'button',
      { class: `mode-btn${cur === mode ? ' on' : ''}`, 'aria-pressed': String(cur === mode), title, onclick: () => switchGameMode(game, mode) },
      h('span', { html: icon(ic, 15) }),
      label,
    );
  return h(
    'div',
    { class: 'mode-switch', role: 'group', 'aria-label': t('遊戲類型') },
    btn('platform', 'run', t('2D 平台'), t('橫向平台遊戲：集齊寶物，到出口門')),
    btn('tower', 'building-castle', t('魔塔'), t('俯視迷宮：勇者的 HP、攻擊力、防禦力，三色門和鑰匙')),
  );
}

/**
 * 「已儲存」 (UI v2 §7): the designs are saved automatically after every change; this shows whether the last change
 * is saved. Stops listening once it is taken off the page.
 */
export function saveState() {
  const el = h('span', { class: 'save-state', role: 'status' });
  const show = (v) => {
    el.dataset.state = v;
    el.textContent = v === 'saving' ? t('儲存中…') : v === 'failed' ? t('未能儲存（瀏覽器的儲存空間已滿或已關閉）') : t('已儲存');
  };
  show(currentSaveStatus());
  const stop = onSaveStatus((v) => (el.isConnected ? show(v) : stop()));
  return el;
}

/**
 * The readouts on the game frame (UI v2 §4, §7): left = what is shown (e.g. `LV 01・80 × 17 格`), right = the cell
 * under the pointer (`x 28・y 12`, the same column numbers as the rule cards' 「第 N 格」). Returns { el, left, cell }.
 */
export function gameReadout() {
  const left = h('span', { class: 'gr-left' });
  const right = h('span', { class: 'gr-right' });
  const el = h('div', { class: 'game-read', 'aria-hidden': 'true' }, left, right);
  return {
    el,
    left: (text) => (left.textContent = text),
    cell: (c) => (right.textContent = c ? `x ${c.col}${t('・')}y ${c.row}` : ''),
  };
}
