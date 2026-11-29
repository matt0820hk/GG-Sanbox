// The two app tabs (分頁) at the top-left: 設計室 (EditScene) and 作品平台 (PlatformScene, D-032).

import { h } from './overlay.js';
import { icon } from './icons.js';
import { switchTab } from '../state.js';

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
