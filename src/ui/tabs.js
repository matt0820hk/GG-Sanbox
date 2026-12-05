// The two app tabs (分頁) at the top-left: 設計室 (the editor of the current mode) and 作品平台 (PlatformScene, D-032).
// 設計室 also has the mode switch 2D 平台｜魔塔 (D-035): each mode keeps its own design.

import { h } from './overlay.js';
import { icon } from './icons.js';
import { switchTab, switchGameMode, currentGameMode } from '../state.js';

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
  return h('div', { class: 'app-tabs', role: 'tablist', 'aria-label': 'GGEdu' }, h('span', { class: 'brand-dot' }), tab('Edit', 'pencil', '設計室'), tab('Platform', 'layout-grid', '作品平台'));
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
    { class: 'mode-switch', role: 'group', 'aria-label': '遊戲類型' },
    btn('platform', 'run', '2D 平台', '橫向平台遊戲：集齊寶物，到出口門'),
    btn('tower', 'building-castle', '魔塔', '俯視迷宮：勇者的 HP、攻擊力、防禦力，三色門和鑰匙'),
  );
}
