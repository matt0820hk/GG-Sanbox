// The AI partner panel ("GG 仔") docked at the right of the editor.
// Question cards (options / critique / why / example), unprompted questions with quick replies,
// and a lock until the student has finished "先想" (Think-first gate).

import { h, addToOverlay } from './overlay.js';
import { icon } from './icons.js';
import { COACH_NAME, ENGINE } from '../learning/coach.js';

export const CARDS = [
  { kind: 'options', icon: 'list-details', label: '俾啲選擇我' },
  { kind: 'critique', icon: 'help-circle', label: '質疑我的設計' },
  { kind: 'why', icon: 'bulb', label: '點解會咁？' },
  { kind: 'example', icon: 'books', label: '有冇例子？' },
];

export function createCoachPanel({ owner, avatarSrc, collapsed: startCollapsed, onCard, onReply, onUnlock, onToggle }) {
  let collapsed = !!startCollapsed;
  const msgs = h('div', { class: 'coach-msgs', 'aria-live': 'polite' });
  const replies = h('div', { class: 'coach-replies' });
  const cards = h(
    'div',
    { class: 'coach-cards' },
    CARDS.map((c) => h('button', { class: 'coach-card', onclick: () => onCard(c.kind) }, h('span', { html: icon(c.icon, 16) }), c.label)),
  );
  const lockBox = h(
    'div',
    { class: 'coach-lock' },
    h('p', {}, '你自己諗咗先，我先同你傾。'),
    h('button', { class: 'btn primary small', onclick: () => onUnlock() }, '開始「先想」'),
  );
  const head = h(
    'div',
    { class: 'coach-head' },
    h('img', { src: avatarSrc, alt: '' }),
    h('div', { class: 'coach-title' }, h('strong', {}, COACH_NAME), h('span', {}, `AI 夥伴・${ENGINE.label}`)),
    h('button', { class: 'coach-toggle', 'aria-label': '收起 AI 夥伴', html: icon('minimize', 16), onclick: () => setCollapsed(true) }),
  );
  const el = h('div', { class: 'coach' }, head, msgs, replies, lockBox, cards);
  const chip = h(
    'button',
    { class: 'coach-chip', 'aria-label': `打開 ${COACH_NAME}`, onclick: () => setCollapsed(false) },
    h('img', { src: avatarSrc, alt: '' }),
    h('span', {}, `問 ${COACH_NAME}`),
    h('span', { class: 'coach-dot' }),
  );
  addToOverlay(el, owner);
  addToOverlay(chip, owner);

  function setCollapsed(v) {
    collapsed = v;
    el.classList.toggle('hidden', v);
    chip.classList.toggle('hidden', !v);
    if (!v) chip.classList.remove('unread');
    if (onToggle) onToggle(v);
  }

  function setLocked(v) {
    lockBox.style.display = v ? '' : 'none';
    cards.style.display = v ? 'none' : '';
    if (v) replies.replaceChildren();
  }

  function renderReplies(msg) {
    replies.replaceChildren();
    if (!msg || !msg.replies) return;
    for (const r of msg.replies) {
      replies.append(
        h(
          'button',
          {
            class: 'coach-reply',
            onclick: () => {
              if (r === '我自己答') return openText(msg);
              replies.replaceChildren();
              say({ text: r }, 'me');
              onReply(msg, r, '');
            },
          },
          r,
        ),
      );
    }
  }

  function openText(msg) {
    const input = h('input', { type: 'text', maxlength: 80, placeholder: '寫低你嘅答案', 'aria-label': '你的答案' });
    const send = () => {
      const v = input.value.trim();
      if (!v) return;
      replies.replaceChildren();
      say({ text: v }, 'me');
      onReply(msg, '我自己答', v);
    };
    input.addEventListener('keydown', (e) => e.key === 'Enter' && send());
    replies.replaceChildren(input, h('button', { class: 'btn small primary', onclick: send }, '送出'));
    input.focus(); // focus immediately so fast typists don't lose their first keystrokes
  }

  /** from: 'coach' | 'me' */
  function say(msg, from = 'coach') {
    const node = h('div', { class: `coach-msg from-${from}` });
    for (const line of msg.text.split('\n')) node.append(h('p', {}, line));
    if (msg.list) {
      node.append(
        h(
          'ol',
          {},
          msg.list.map((o) =>
            h('li', {}, h('strong', {}, o.title), h('span', { class: 'pro' }, `好處：${o.pro}`), o.con && o.con !== '—' ? h('span', { class: 'con' }, `代價：${o.con}`) : null),
          ),
        ),
      );
    }
    if (msg.after) node.append(h('p', { class: 'after' }, msg.after));
    msgs.append(node);
    while (msgs.children.length > 10) msgs.firstChild.remove();
    msgs.scrollTop = msgs.scrollHeight;
    if (from === 'coach') {
      renderReplies(msg);
      if (collapsed) chip.classList.add('unread');
    }
  }

  setCollapsed(collapsed);
  return { el, say, setLocked, setCollapsed, isCollapsed: () => collapsed };
}
