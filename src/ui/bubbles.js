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

import { getPath } from '../config.js';
import { h } from './overlay.js';
import { icon } from './icons.js';

export const ROW_UI = {
  // ---- player: survival (mission 1) ----
  'player.maxHp': { label: '血量', kind: 'hearts', values: [1, 2, 3, 4, 5], hint: (v) => (v === 1 ? '一擊即死' : '') },
  'player.lives': { label: '命數', kind: 'choice', options: [[1, 'user', '1'], [3, 'user', '3'], [5, 'user', '5'], [-1, 'user', '無限']] },
  'player.respawn': { label: '重生', kind: 'choice', options: [['start', 'home', '起點'], ['checkpoint', 'flag', '檢查點'], ['inplace', 'map-pin', '原地']] },
  'player.iframes': { label: '受傷後無敵', kind: 'choice', options: [[0, 'shield', '0 秒'], [1, 'shield', '1 秒'], [2, 'shield', '2 秒']] },
  'player.treasureOnDeath': { label: '死後寶物', kind: 'choice', options: [['keep', 'diamond', '保留'], ['drop', 'arrow-back-up', '掉回原位']] },
  // ---- player: attack (mission 2) ----
  'player.attack': { label: '攻擊', kind: 'choice', options: [['stomp', 'shoe', '踩頭'], ['melee', 'sword', '近戰'], ['shoot', 'target-arrow', '射擊'], ['none', 'ban', '不攻擊']], hint: (v) => (v === 'none' ? '只能閃避：小怪全部變成障礙' : '') },
  'player.attackPower': { label: '攻擊力', kind: 'steps', values: [1, 2, 3], low: '弱', high: '強' },
  'player.shootCooldown': { label: '射擊間隔', kind: 'steps', values: [1.2, 0.8, 0.5, 0.3, 0.2], low: '慢', high: '快', showIf: (c) => c.player.attack === 'shoot' },
  // ---- player: movement feel (free design only) ----
  'player.moveSpeed': { label: '移動速度', kind: 'steps', values: [140, 170, 200, 240, 280], low: '慢', high: '快' },
  'player.jumpPower': { label: '跳躍力', kind: 'steps', values: [440, 480, 520, 580, 640], low: '低', high: '高' },
  // ---- flying enemy (mission 2) ----
  'flying.movement': { label: '移動', kind: 'choice', options: [['patrol', 'arrows-horizontal', '巡邏'], ['wave', 'wave-sine', '波浪'], ['chase', 'target', '追蹤']] },
  'flying.attack': { label: '攻擊', kind: 'choice', options: [['contact', 'bolt', '碰撞'], ['shoot', 'point', '子彈']] },
  'flying.speed': { label: '速度', kind: 'steps', values: [40, 70, 100, 130, 160], low: '慢', high: '快' },
  'flying.hp': { label: '血量', kind: 'hearts', values: [1, 2, 3] },
  'flying.randomness': { label: '隨機', kind: 'steps', values: [0, 25, 50, 75, 100], low: '固定', high: '亂', lead: 'dice' },
  // ---- walking enemy (mission 2) ----
  'walking.movement': { label: '移動', kind: 'choice', options: [['patrol', 'arrows-horizontal', '巡邏'], ['charge', 'run', '見人就衝'], ['jump', 'arrow-up', '會跳']] },
  'walking.attack': { label: '攻擊', kind: 'choice', options: [['contact', 'bolt', '碰撞'], ['shoot', 'point', '子彈']] },
  'walking.speed': { label: '速度', kind: 'steps', values: [40, 70, 100, 130, 160], low: '慢', high: '快' },
  'walking.hp': { label: '血量', kind: 'hearts', values: [1, 2, 3] },
  'walking.randomness': { label: '隨機', kind: 'steps', values: [0, 25, 50, 75, 100], low: '固定', high: '亂', lead: 'dice' },
};

// Bubbles group rows into pill tabs so no tab shows more than ~5 rows (passive learners give up on long forms).
// Movement feel (moveSpeed / jumpPower) is intentionally not offered: it stays at the default.
export const BUBBLES = {
  player: {
    title: '主角',
    sub: '',
    tabs: [
      { name: '生存', rows: ['player.maxHp', 'player.lives', 'player.respawn', 'player.iframes', 'player.treasureOnDeath'] },
      { name: '攻擊', rows: ['player.attack', 'player.attackPower', 'player.shootCooldown'] },
    ],
  },
  flying: { title: '飛行怪', sub: '改動會套用到全部飛行怪', tabs: [{ name: '', rows: ['flying.movement', 'flying.attack', 'flying.speed', 'flying.hp', 'flying.randomness'] }] },
  walking: { title: '地面怪', sub: '改動會套用到全部地面怪', tabs: [{ name: '', rows: ['walking.movement', 'walking.attack', 'walking.speed', 'walking.hp', 'walking.randomness'] }] },
};

function nearestIndex(values, v) {
  let best = 0;
  for (let i = 1; i < values.length; i++) if (Math.abs(values[i] - v) < Math.abs(values[best] - v)) best = i;
  return best;
}

function renderRow(key, cfg, onChange, flashHint, rowUi = ROW_UI) {
  const ui = rowUi[key];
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
              if (next.length < 1) return flashHint(key, '最少要揀 1 個');
              if (next.length > ui.max) return flashHint(key, `最多揀 ${ui.max} 個：先取消一個`);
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
export function buildBubble({ type, getCfg, onChange, onClose, defs = null, startTab = 0 }) {
  const bubbles = defs ? defs.bubbles : BUBBLES;
  const rowUi = defs ? defs.rows : ROW_UI;
  const def = bubbles[type];
  let tab = Math.min(startTab, def.tabs.length - 1);
  const el = h('div', { class: 'bubble', role: 'dialog', 'aria-label': `${def.title}設定` });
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
          h('div', {}, h('strong', {}, def.title), def.sub ? h('span', { class: 'b-sub' }, def.sub) : null),
          h('button', { class: 'b-close', 'aria-label': '關閉', html: icon('x', 16), onclick: onClose }),
        ),
        tabs,
        ...rows,
      ].filter(Boolean),
    );
  };
  render();
  return el;
}
