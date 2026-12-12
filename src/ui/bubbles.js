// Settings "bubbles": click an object in the editor and a small card of icon options pops up next to it.
// ROW_UI is the student-facing definition of every variable (label, control type, options).
// Keys must match DEFAULT_CONFIG in src/config.js.
//
// Row kinds:
//   choice  — one of several options [value, icon, label]
//   steps   — a row of dots from `low` to `high`; values[] are the real config values
//   hearts  — clickable hearts 1..n
//   multi   — toggle buttons, between 1 and `max` selected
//   number  — − / + buttons around the value; steps = [small, big] (魔塔 HP / ATK / DEF, D-035)
//   text    — a short text box (魔塔 monster name); applied on Enter or when leaving the box; placeholder(cfg)
//   pick    — like choice, with pictures: options(cfg) = [value, imageSrc, label] (魔塔 monster look)
//   color   — colour swatches options = [hex, name], plus a colour picker for any colour (魔塔 monster colour)

import { getPath } from '../config.js';
import { h } from './overlay.js';
import { icon } from './icons.js';
import { t } from '../i18n.js';

export const ROW_UI = {
  // ---- player: survival (mission 1) ----
  'player.maxHp': { label: t('血量'), kind: 'hearts', values: [1, 2, 3, 4, 5], hint: (v) => (v === 1 ? t('一擊即死') : '') },
  'player.lives': { label: t('命數'), kind: 'choice', options: [[1, 'user', '1'], [3, 'user', '3'], [5, 'user', '5'], [-1, 'user', t('無限')]] },
  'player.respawn': { label: t('重生'), kind: 'choice', options: [['start', 'home', t('起點')], ['checkpoint', 'flag', t('檢查點')], ['inplace', 'map-pin', t('原地')]] },
  'player.iframes': { label: t('受傷後無敵'), kind: 'choice', options: [[0, 'shield', t('0 秒')], [1, 'shield', t('1 秒')], [2, 'shield', t('2 秒')]] },
  'player.treasureOnDeath': { label: t('死後寶物'), kind: 'choice', options: [['keep', 'diamond', t('保留')], ['drop', 'arrow-back-up', t('掉回原位')]] },
  // ---- player: attack (mission 2) ----
  'player.attack': { label: t('攻擊'), kind: 'choice', options: [['stomp', 'shoe', t('踩頭')], ['melee', 'sword', t('近戰')], ['shoot', 'target-arrow', t('射擊')], ['none', 'ban', t('不攻擊')]], hint: (v) => (v === 'none' ? t('只能閃避：小怪全部變成障礙') : '') },
  'player.attackPower': { label: t('攻擊力'), kind: 'steps', values: [1, 2, 3], low: t('弱'), high: t('強') },
  'player.shootCooldown': { label: t('射擊間隔'), kind: 'steps', values: [1.2, 0.8, 0.5, 0.3, 0.2], low: t('慢'), high: t('快'), showIf: (c) => c.player.attack === 'shoot' },
  // ---- player: movement feel (free design only) ----
  'player.moveSpeed': { label: t('移動速度'), kind: 'steps', values: [140, 170, 200, 240, 280], low: t('慢'), high: t('快') },
  'player.jumpPower': { label: t('跳躍力'), kind: 'steps', values: [440, 480, 520, 580, 640], low: t('低'), high: t('高') },
  // ---- flying enemy (mission 2) ----
  'flying.movement': { label: t('移動'), kind: 'choice', options: [['patrol', 'arrows-horizontal', t('巡邏')], ['wave', 'wave-sine', t('波浪')], ['chase', 'target', t('追蹤')]] },
  'flying.attack': { label: t('攻擊'), kind: 'choice', options: [['contact', 'bolt', t('碰撞')], ['shoot', 'point', t('子彈')]] },
  'flying.speed': { label: t('速度'), kind: 'steps', values: [40, 70, 100, 130, 160], low: t('慢'), high: t('快') },
  'flying.hp': { label: t('血量'), kind: 'hearts', values: [1, 2, 3] },
  'flying.randomness': { label: t('隨機'), kind: 'steps', values: [0, 25, 50, 75, 100], low: t('固定'), high: t('亂'), lead: 'dice' },
  // ---- walking enemy (mission 2) ----
  'walking.movement': { label: t('移動'), kind: 'choice', options: [['patrol', 'arrows-horizontal', t('巡邏')], ['charge', 'run', t('見人就衝')], ['jump', 'arrow-up', t('會跳')]] },
  'walking.attack': { label: t('攻擊'), kind: 'choice', options: [['contact', 'bolt', t('碰撞')], ['shoot', 'point', t('子彈')]] },
  'walking.speed': { label: t('速度'), kind: 'steps', values: [40, 70, 100, 130, 160], low: t('慢'), high: t('快') },
  'walking.hp': { label: t('血量'), kind: 'hearts', values: [1, 2, 3] },
  'walking.randomness': { label: t('隨機'), kind: 'steps', values: [0, 25, 50, 75, 100], low: t('固定'), high: t('亂'), lead: 'dice' },
};

// Bubbles group rows into pill tabs so no tab shows more than ~5 rows (passive learners give up on long forms).
// Movement feel (moveSpeed / jumpPower) is intentionally not offered: it stays at the default.
export const BUBBLES = {
  player: {
    title: t('主角'),
    sub: '',
    tabs: [
      { name: t('生存'), rows: ['player.maxHp', 'player.lives', 'player.respawn', 'player.iframes', 'player.treasureOnDeath'] },
      { name: t('攻擊'), rows: ['player.attack', 'player.attackPower', 'player.shootCooldown'] },
    ],
  },
  flying: { title: t('飛行怪'), sub: t('改動會套用到全部飛行怪'), tabs: [{ name: '', rows: ['flying.movement', 'flying.attack', 'flying.speed', 'flying.hp', 'flying.randomness'] }] },
  walking: { title: t('地面怪'), sub: t('改動會套用到全部地面怪'), tabs: [{ name: '', rows: ['walking.movement', 'walking.attack', 'walking.speed', 'walking.hp', 'walking.randomness'] }] },
};

function nearestIndex(values, v) {
  let best = 0;
  for (let i = 1; i < values.length; i++) if (Math.abs(values[i] - v) < Math.abs(values[best] - v)) best = i;
  return best;
}

function renderRow(key, cfg, onChange, flashHint, rowUi = ROW_UI) {
  const ui = typeof rowUi === 'function' ? rowUi(key) : rowUi[key];
  if (!ui || (ui.showIf && !ui.showIf(cfg))) return null;
  const value = getPath(cfg, key);
  const hint = h('span', { class: 'b-hint' }, ui.hint ? ui.hint(value) : '');
  let ctrl;
  if (ui.kind === 'choice') {
    ctrl = h(
      'div',
      { class: 'b-choices' },
      ui.options.map(([v, ic, text]) =>
        h('button', { class: `b-choice${v === value ? ' on' : ''}`, 'aria-pressed': String(v === value), onclick: () => onChange(key, v) }, h('span', { class: 'b-ico', html: icon(ic, 15) }), text),
      ),
    );
  } else if (ui.kind === 'steps') {
    const idx = nearestIndex(ui.values, value);
    ctrl = h(
      'div',
      { class: 'b-steps' },
      ui.lead ? h('span', { class: 'b-ico', html: icon(ui.lead, 15) }) : null,
      h('span', { class: 'b-end' }, ui.low),
      ui.values.map((v, i) => h('button', { class: `b-dot${i <= idx ? ' on' : ''}`, 'aria-label': `${ui.label} ${v}`, onclick: () => onChange(key, v) })),
      h('span', { class: 'b-end' }, ui.high),
      ui.showValue ? h('span', { class: 'b-val' }, String(value)) : null,
    );
  } else if (ui.kind === 'hearts') {
    ctrl = h(
      'div',
      { class: 'b-hearts' },
      ui.values.map((v) => h('button', { class: `b-heart${v <= value ? ' on' : ''}`, 'aria-label': `${ui.label} ${v}`, html: icon('heart', 18), onclick: () => onChange(key, v) })),
      hint,
    );
  } else if (ui.kind === 'number') {
    const [small, big] = ui.steps;
    const btn = (d, text) => h('button', { class: 'b-num-btn', 'aria-label': `${ui.label} ${d > 0 ? '+' : '−'}${Math.abs(d)}`, onclick: () => onChange(key, value + d) }, text);
    ctrl = h(
      'div',
      { class: 'b-num' },
      btn(-big, `−${big}`),
      btn(-small, `−${small}`),
      h('b', { class: 'b-num-val' }, String(value)),
      btn(small, `+${small}`),
      btn(big, `+${big}`),
    );
  } else if (ui.kind === 'text') {
    const input = h('input', { class: 'b-text', type: 'text', maxlength: String(ui.max || 12), value: value || '', placeholder: ui.placeholder ? ui.placeholder(cfg) : '', 'aria-label': ui.label });
    input.addEventListener('change', () => onChange(key, input.value));
    input.addEventListener('keydown', (e) => e.stopPropagation()); // typing must not reach the game's keys
    ctrl = h('div', { class: 'b-choices' }, input);
  } else if (ui.kind === 'pick') {
    ctrl = h(
      'div',
      { class: 'b-choices b-picks' },
      ui.options(cfg).map(([v, src, text]) =>
        h('button', { class: `b-choice b-pick${v === value ? ' on' : ''}`, 'aria-pressed': String(v === value), onclick: () => onChange(key, v) }, src ? h('img', { src, alt: '' }) : null, text),
      ),
    );
  } else if (ui.kind === 'color') {
    const preset = ui.options.some(([hex]) => hex === value);
    const picker = h('input', { type: 'color', value, 'aria-label': t('{0}：{1}', ui.label, ui.customLabel) });
    picker.addEventListener('change', () => onChange(key, picker.value));
    ctrl = h(
      'div',
      { class: 'b-colors' },
      ui.options.map(([hex, name]) =>
        h('button', { class: `b-swatch${hex === value ? ' on' : ''}`, style: `background:${hex}`, title: name, 'aria-label': name, 'aria-pressed': String(hex === value), onclick: () => onChange(key, hex) }),
      ),
      h('label', { class: `b-custom${preset ? '' : ' on'}`, title: ui.customLabel }, picker, ui.customLabel),
    );
  } else if (ui.kind === 'multi') {
    ctrl = h(
      'div',
      { class: 'b-choices' },
      ui.options.map(([v, ic, text]) => {
        const on = value.includes(v);
        return h(
          'button',
          {
            class: `b-choice${on ? ' on' : ''}`,
            'aria-pressed': String(on),
            onclick: () => {
              let next = on ? value.filter((x) => x !== v) : [...value, v];
              if (next.length < 1) return flashHint(key, t('最少要揀 1 個'));
              if (next.length > ui.max) return flashHint(key, t('最多揀 {0} 個：先取消一個', ui.max));
              next = ui.options.map(([ov]) => ov).filter((ov) => next.includes(ov)); // stable order
              onChange(key, next);
            },
          },
          h('span', { class: 'b-ico', html: icon(ic, 15) }),
          text,
        );
      }),
    );
  }
  const row = h('div', { class: 'b-row', 'data-key': key }, h('span', { class: 'b-label' }, ui.label), h('div', { class: 'b-ctrl' }, ctrl, ui.kind !== 'hearts' ? hint : null));
  return row;
}

/**
 * Build the bubble element. getCfg() returns the live config; onChange(key, value) applies a change.
 * The bubble re-renders itself after every change.
 */
/**
 * The first n settings of an object's bubble as short text (「血量 3」「攻擊 踩頭」): the phone editor's context card
 * (UI v2 §5.3) shows them before the bubble is opened.
 */
export function rowSummary(type, cfg, n = 2) {
  const def = BUBBLES[type];
  if (!def) return [];
  const out = [];
  for (const key of def.tabs.flatMap((tab) => tab.rows)) {
    const ui = ROW_UI[key];
    if (!ui || (ui.showIf && !ui.showIf(cfg))) continue;
    const v = getPath(cfg, key);
    let text = String(v);
    if (ui.kind === 'choice') text = (ui.options.find((o) => o[0] === v) || [])[2] ?? text;
    else if (ui.kind === 'steps') text = `${nearestIndex(ui.values, v) + 1}/${ui.values.length}`;
    out.push(`${ui.label} ${text}`);
    if (out.length >= n) break;
  }
  return out;
}

export function buildBubble({ type, getCfg, onChange, onClose, defs = null, def: given = null, footer = null, startTab = 0 }) {
  const bubbles = defs ? defs.bubbles : BUBBLES;
  const rowUi = defs ? defs.rows : ROW_UI;
  const def = given || bubbles[type];
  const text = (x, cfg) => (typeof x === 'function' ? x(cfg) : x);
  let tab = Math.min(startTab, def.tabs.length - 1);
  const el = h('div', { class: 'bubble', role: 'dialog', 'aria-label': t('{0}設定', text(def.title, getCfg())) });
  const flashHint = (key, text) => {
    const hintEl = el.querySelector(`.b-row[data-key="${key}"] .b-hint`);
    if (hintEl) {
      hintEl.textContent = text;
      hintEl.classList.add('warn');
    }
  };
  const render = () => {
    const cfg = getCfg();
    const tabs =
      def.tabs.length > 1
        ? h(
            'div',
            { class: 'b-tabs', role: 'tablist' },
            def.tabs.map((t, i) => h('button', { class: `b-tab${i === tab ? ' on' : ''}`, role: 'tab', 'aria-selected': String(i === tab), onclick: () => { tab = i; render(); } }, t.name)),
          )
        : null;
    const rows = def.tabs[tab].rows.map((k) =>
      renderRow(
        k,
        cfg,
        (key, v) => {
          onChange(key, v);
          render();
        },
        flashHint,
        rowUi,
      ),
    );
    // replaceChildren() would print null as the text "null" — drop hidden rows / missing tab bar.
    el.replaceChildren(
      ...[
        h(
          'div',
          { class: 'b-head' },
          h('div', {}, h('strong', {}, text(def.title, cfg)), def.sub ? h('span', { class: 'b-sub' }, text(def.sub, cfg)) : null),
          h('button', { class: 'b-close', 'aria-label': t('關閉'), html: icon('x', 16), onclick: onClose }),
        ),
        tabs,
        ...rows,
        footer ? footer(cfg) : null,
      ].filter(Boolean),
    );
  };
  render();
  return el;
}
