// Rule-card panel (advanced mode, D-030; v2 D-031). A drawer at the right of the editor.
// A card reads like Clickteam's event editor: 如果 [conditions…] (和 / 或) → 就 [effects…], both lists can grow,
// with a plain-language sentence underneath. All changes go through src/design/ops.js (validated, undoable, logged).

import { h, toast } from './overlay.js';
import { mountPanel } from './shell.js';
import { icon } from './icons.js';
import { CONDITIONS, EFFECTS, COND_GROUPS, EFFECT_GROUPS, COND, EFFECT, MATCH, MAX_RULES, MAX_CONDS, MAX_EFFECTS, normOptions, ruleToText, ruleWarning } from '../rules/vocab.js';
import * as ops from '../design/ops.js';
import { t } from '../i18n.js';

const COND_MENU = COND_GROUPS.map((g) => ({ label: g.label, items: CONDITIONS.filter((c) => c.kind === g.kind).map((c) => [c.id, c.label]) }));
const EFFECT_MENU = EFFECT_GROUPS.map((g) => ({ label: g, items: EFFECTS.filter((e) => e.group === g).map((e) => [e.id, e.label]) }));

function select(options, value, onChange, label) {
  const el = h(
    'select',
    { class: 'pill-select', 'aria-label': label },
    normOptions(options).map((o) => h('option', { value: JSON.stringify(o.value), selected: o.value === value }, o.label)),
  );
  el.addEventListener('change', () => onChange(JSON.parse(el.value)));
  return el;
}

function groupedSelect(groups, value, onChange, label) {
  const el = h(
    'select',
    { class: 'pill-select main', 'aria-label': label },
    groups.map((g) => h('optgroup', { label: g.label }, g.items.map(([v, text]) => h('option', { value: JSON.stringify(v), selected: v === value }, text)))),
  );
  el.addEventListener('change', () => onChange(JSON.parse(el.value)));
  return el;
}

function paramControl(p, value, onChange) {
  let ctrl;
  if (p.kind === 'select') ctrl = select(p.options, value, onChange, p.key);
  else if (p.kind === 'number') {
    ctrl = h('input', { type: 'number', class: 'pill-input num', min: p.min, max: p.max, step: 1, value, 'aria-label': p.suffix || t('數值') });
    ctrl.addEventListener('change', () => onChange(Math.round(Number(ctrl.value))));
  } else {
    ctrl = h('input', { type: 'text', class: 'pill-input', maxlength: p.maxLength, value, 'aria-label': t('提示文字') });
    ctrl.addEventListener('change', () => onChange(ctrl.value.trim()));
  }
  if (!p.prefix && (!p.suffix || p.kind === 'select')) return ctrl;
  return h('span', { class: 'param' }, p.prefix ? h('span', { class: 'muted' }, p.prefix) : null, ctrl, p.suffix && p.kind !== 'select' ? h('span', { class: 'muted' }, p.suffix) : null);
}

export function createRulesPanel({ owner, onClose }) {
  const el = h('div', { class: 'rules-panel', role: 'dialog', 'aria-label': t('規則卡') });

  const apply = (res) => {
    if (res && !res.ok) {
      toast(res.reason);
      render();
    }
  };

  const kw = (text) => h('span', { class: 'rule-kw' }, text);

  /** One condition or effect: keyword, the main menu, its parameters, a remove button. */
  const itemRow = (lead, menu, def, item, { onSwitch, onParam, onRemove, label }) =>
    h(
      'div',
      { class: 'rule-row' },
      lead,
      groupedSelect(menu, item.id, onSwitch, label),
      ...(def && def.params ? def.params.filter((p) => !p.showIf || p.showIf(item)).map((p) => paramControl(p, item[p.key], (v) => onParam(p.key, v))) : []),
      def && def.kind ? h('span', { class: `rule-tag ${def.kind}` }, def.kind === 'moment' ? t('一刻') : t('狀態')) : null,
      h('span', { class: 'spacer' }),
      onRemove ? h('button', { class: 'rule-rm', 'aria-label': t('移除這個{0}', label), html: icon('x', 12), onclick: onRemove }) : null,
    );

  const card = (r, i) => {
    const toggle = (on, text, onClick, title) => h('button', { class: `pill-toggle${on ? ' on' : ''}`, 'aria-pressed': String(on), title, onclick: onClick }, text);
    const matchBtn = () =>
      h(
        'button',
        {
          class: 'rule-kw match',
          title: t('按一下切換：「和」＝全部條件都要成立；「或」＝任何一個成立就可以'),
          onclick: () => apply(ops.updateRule(r.id, { match: r.match === 'all' ? 'any' : 'all' })),
        },
        MATCH[r.match],
      );

    const condRows = r.if.map((c, k) =>
      itemRow(k === 0 ? kw(t('如果')) : matchBtn(), COND_MENU, COND[c.id], c, {
        label: t('條件'),
        onSwitch: (id) => apply(ops.setCondition(r.id, k, { id })),
        onParam: (key, v) => apply(ops.setCondition(r.id, k, { [key]: v })),
        onRemove: r.if.length > 1 ? () => apply(ops.removeCondition(r.id, k)) : null,
      }),
    );
    const effectRows = r.then.map((e, k) =>
      itemRow(kw(k === 0 ? t('就') : t('同時')), EFFECT_MENU, EFFECT[e.id], e, {
        label: t('效果'),
        onSwitch: (id) => apply(ops.setEffect(r.id, k, { id })),
        onParam: (key, v) => apply(ops.setEffect(r.id, k, { [key]: v })),
        onRemove: r.then.length > 1 ? () => apply(ops.removeEffect(r.id, k)) : null,
      }),
    );
    const more = (text, onClick) => h('button', { class: 'rule-more', onclick: onClick }, text);
    const warn = ruleWarning(r);

    return h(
      'div',
      { class: `rule-card${r.enabled ? '' : ' off'}` },
      h(
        'div',
        { class: 'rule-head' },
        h('strong', {}, t('規則 {0}', i + 1)),
        toggle(r.enabled, r.enabled ? t('啟用') : t('停用'), () => apply(ops.updateRule(r.id, { enabled: !r.enabled }))),
        toggle(r.once, r.once ? t('只一次') : t('每次'), () => apply(ops.updateRule(r.id, { once: !r.once })), t('只一次＝整次試玩只觸發一次；每次＝每次條件成立都觸發')),
        h('span', { class: 'spacer' }),
        h('button', {
          class: 'b-close',
          'aria-label': t('刪除規則 {0}', i + 1),
          html: icon('x', 16),
          onclick: () => apply(ops.removeRule(r.id)),
        }),
      ),
      h('div', { class: 'rule-side if' }, ...condRows, r.if.length < MAX_CONDS ? more(t('＋ 加條件'), () => apply(ops.addCondition(r.id))) : null),
      h('div', { class: 'rule-side then' }, ...effectRows, r.then.length < MAX_EFFECTS ? more(t('＋ 加效果'), () => apply(ops.addEffect(r.id))) : null),
      warn ? h('p', { class: 'rule-warn' }, warn) : null,
      h('p', { class: 'rule-text' }, ruleToText(r)),
    );
  };

  const render = () => {
    const rules = ops.listRules();
    el.replaceChildren(
      h(
        'div',
        { class: 'b-head' },
        h(
          'div',
          {},
          h('strong', {}, t('規則卡（進階）')),
          h('span', { class: 'b-sub' }, t('如果〔條件〕就〔效果〕。兩邊都可以加多個；「和」＝全部成立，「或」＝任何一個成立。最多 {0} 張。', MAX_RULES)),
        ),
        h('button', { class: 'b-close', 'aria-label': t('關閉規則卡'), html: icon('x', 16), onclick: onClose }),
      ),
      h('div', { class: 'rule-list' }, rules.length ? rules.map(card) : h('p', { class: 'muted rule-empty' }, t('未有規則卡。按下面「新增規則卡」開始。'))),
      h('button', { class: 'btn small rule-add', onclick: () => apply(ops.addRule()) }, t('＋ 新增規則卡')),
    );
  };

  const unsub = ops.onChange((op) => {
    if (op.op.startsWith('rule') || op.op === 'undo') render();
  });
  mountPanel(el, owner, onClose); // over the game (desktop, tablet) or a bottom sheet (phone)
  render();
  return {
    el,
    close: () => {
      unsub();
      el.remove();
    },
  };
}
