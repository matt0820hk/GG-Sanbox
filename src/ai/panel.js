// G-Bot side panel (D-038), right of the game, on every screen. Two modes the student chooses:
//   問我 (ask)     — Socratic: G-Bot only asks questions, never gives the design answer;
//   幫我改 (build) — the student says what to change in their own words; G-Bot changes the design with tools, the
//                    changes are listed under the reply (click one to see it on the map) with one button to undo them.
// Talking is possible in the editors (both modes) and on the result screen (問我 only); not while playing.

import { state, saveUi, currentGameMode } from '../state.js';
import { h } from '../ui/overlay.js';
import { layout, setAiOpen, onAiOpen } from '../ui/shell.js';
import { icon } from '../ui/icons.js';
import { t } from '../i18n.js';
import { sendMessage, turnsOf, clearChat, onChatChange, undoTurn, buildAllowed, refreshAiSettings, aiAvailable } from './client.js';
import { createBot } from './bot.js';

const MAX_TEXT = 500;

// G-Bot's face (UI v2, D-042): original 16 × 16 pixel art in the page's ink and secondary colours.
export const GG_FACE = (size) =>
  `<svg class="gg-face" width="${size}" height="${size}" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">` +
  '<rect x="7" y="0" width="2" height="3" fill="#12171d"/><rect x="6" y="0" width="4" height="1" fill="#dce7f0"/>' +
  '<rect x="1" y="3" width="14" height="12" fill="#12171d"/><rect x="2" y="4" width="12" height="9" fill="#dce7f0"/>' +
  '<rect x="4" y="6" width="2" height="3" fill="#12171d"/><rect x="10" y="6" width="2" height="3" fill="#12171d"/>' +
  '<rect x="6" y="10" width="4" height="1" fill="#12171d"/><rect x="0" y="7" width="1" height="4" fill="#12171d"/>' +
  '<rect x="15" y="7" width="1" height="4" fill="#12171d"/></svg>';

const ERRORS = {
  off: () => t('G-Bot 未接駁：這個網站未設定 AI。'),
  no_key: () => t('G-Bot 未接駁 AI：老師要先設定 AI 的 key。'),
  not_signed_in: () => t('請先登入，才可以和 G-Bot 傾談。'),
  quota: () => t('今天和 G-Bot 傾談的次數已經用完，明天再來。'),
  build_off: () => t('老師暫時關閉了「幫我改」，可以用「問我」。'),
  busy: () => t('G-Bot 太忙，請稍後再試。'),
  provider: () => t('AI 服務出錯，請稍後再試。'),
  setup: () => t('G-Bot 的雲端設定未完成，請告訴老師。'),
  bad_request: () => t('G-Bot 看不懂這個請求，請換個說法再試。'),
  network: () => t('連接不到 G-Bot，請檢查網絡後再試。'),
  stopped: () => t('已停止。'),
};

const MODES = {
  ask: { label: () => t('問我'), icon: 'bulb', hint: () => t('G-Bot 只會問你問題，幫你想清楚你想要的玩法，不會直接給答案。') },
  build: { label: () => t('幫我改'), icon: 'wand', hint: () => t('用你自己的話說想改甚麼，G-Bot 會直接改你的遊戲，並列出改了甚麼，可以一按復原。') },
};

const INTRO = {
  ask: () => t('我是 G-Bot。在「問我」模式，我不會直接給你答案，而是問你問題，幫你想清楚你想玩家有甚麼感受、要用甚麼機制。你想從哪裏開始？'),
  build: () => t('在「幫我改」模式，告訴我你想改甚麼，我會直接改你的遊戲，改完列出改了甚麼。改完記得自己試玩，看看是不是你想要的效果。'),
};

/** Screens: where G-Bot can talk. */
function screenState(key) {
  if (key === 'Edit' || key === 'TowerEdit') return { talk: true, build: true };
  if (key === 'End') return { talk: !(state.run && state.run.platformEntry), build: false };
  if (key === 'Play' || key === 'TowerPlay') return { talk: false, note: t('試玩中：玩完再和 G-Bot 傾談。') };
  return { talk: false, note: t('回到設計室，就可以和 G-Bot 傾談。') };
}

export function buildAiPanel(root, game) {
  const narrow = window.innerWidth < 1000;
  if (state.ui.aiOpen === undefined) state.ui.aiOpen = !narrow;
  let mode = state.ui.aiMode === 'build' ? 'build' : 'ask';
  let screen = { talk: false, note: '' };
  let busy = null; // { controller, text, status, mode }
  let cheer = { text: '', until: 0 }; // what G-Bot says for a while after it changed the game
  const bot = createBot(); // G-Bot's body beside the chat (D-047)

  const setOpen = (open) => {
    // tablet / phone (UI v2, D-042): G-Bot is a drawer / a page of its own; 收起 closes it
    if (layout() !== 'desktop') {
      if (!open) setAiOpen(false);
      return;
    }
    state.ui.aiOpen = open;
    saveUi();
    root.classList.toggle('collapsed', !open);
    render();
    if (open && !input.disabled) bot.react('wave', 1200);
  };
  onAiOpen((open) => {
    if (!open) return;
    render();
    if (!input.disabled) bot.react('wave', 1200);
    if (!input.disabled && layout() === 'tablet') input.focus();
  });

  const modeBtns = Object.entries(MODES).map(([k, m]) =>
    h('button', { class: 'ai-mode', role: 'tab', 'data-mode': k, onclick: () => setMode(k) }, h('span', { class: 'ai-ico', html: icon(m.icon, 16) }), m.label()),
  );
  const hint = h('p', { class: 'ai-say', 'aria-live': 'polite' }); // G-Bot's speech bubble: the mode hint, what it is doing, why it cannot talk here
  const log = h('div', { class: 'ai-log', role: 'log', 'aria-live': 'polite' });
  const input = h('textarea', { class: 'ai-text', rows: 2, maxlength: MAX_TEXT, 'aria-label': t('給 G-Bot 的訊息') });
  const sendBtn = h('button', { class: 'ai-send', type: 'submit', 'aria-label': t('傳送'), html: icon('send', 18) });
  const note = h('p', { class: 'ai-note' });
  const form = h('form', { class: 'ai-form', onsubmit: (e) => (e.preventDefault(), busy ? stop() : send()) }, input, sendBtn);

  input.addEventListener('input', () => bot.listen());
  input.addEventListener('keydown', (e) => {
    e.stopPropagation(); // typing must not reach the game's keys
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      if (!busy) send();
    }
  });

  let ctx = null;
  const head = h(
    'header',
    { class: 'ai-head' },
    h('span', { class: 'ai-title' }, h('span', { class: 'ai-ico', html: GG_FACE(30) }), 'G-Bot', h('span', { class: 'ai-tag', title: t('G-Bot 是 AI') }, 'AI')),
    h('button', { class: 'ai-icon-btn', title: t('新對話'), 'aria-label': t('新對話'), html: icon('message-plus', 18), onclick: () => !busy && (clearChat(currentGameMode()), bot.react('wave', 1200)) }),
    (ctx = h('span', { class: 'stk ai-ctx' })), // which game and version G-Bot is talking about (phone, UI_SPEC §5.3)
    h('button', { class: 'ai-icon-btn', title: t('收起'), 'aria-label': t('收起 G-Bot'), html: `<span class="ico-desk">${icon('layout-sidebar-right-collapse', 18)}</span><span class="ico-x">${icon('x', 22)}</span>`, onclick: () => setOpen(false) }),
  );
  const tab = h('button', { class: 'ai-tab', 'aria-label': t('打開 G-Bot'), onclick: () => setOpen(true) }, h('span', { class: 'ai-ico', html: GG_FACE(30) }), h('span', { class: 'ai-tab-text' }, 'G-Bot'));
  const body = h(
    'div',
    { class: 'ai-body' },
    head,
    h('div', { class: 'ai-modes', role: 'tablist', 'aria-label': t('G-Bot 模式') }, modeBtns),
    h('div', { class: 'ai-stage' }, bot.el, hint),
    log,
    note,
    form,
    h('p', { class: 'ai-foot' }, t('G-Bot 是 AI，會出錯：改完要自己試玩，由你決定留不留。對話會記錄作研究，不要寫個人資料。')),
  );
  root.replaceChildren(tab, body);
  root.classList.toggle('collapsed', !state.ui.aiOpen);

  function setMode(k) {
    if (busy) return;
    if (k === 'build' && (!buildAllowed() || !screen.build)) return;
    mode = k;
    state.ui.aiMode = k;
    saveUi();
    render();
    bot.react('wave', 800);
    input.focus();
  }

  function stop() {
    if (busy) busy.controller.abort();
  }

  async function send() {
    const text = input.value.trim().slice(0, MAX_TEXT);
    if (!text || busy || !screen.talk) return;
    const controller = new AbortController();
    busy = { controller, text, mode, status: mode === 'build' ? t('G-Bot 在改…') : t('G-Bot 在想…') };
    input.value = '';
    render();
    const turn = await sendMessage(text, mode, {
      signal: controller.signal,
      onProgress: ({ tools }) => {
        busy.status = t('G-Bot 在改…（{0} 步）', tools);
        render();
      },
    });
    busy = null;
    if (turn.error && turn.error !== 'stopped') bot.react('oops', 1800);
    else if (turn.changes.length) {
      bot.react('happy', 1500);
      cheer = { text: t('改好了！記得自己試玩，看看是不是你想要的效果。'), until: Date.now() + 6000 };
      setTimeout(render, 6100);
    } else if (turn.reply) bot.react('talk', Math.min(3000, 800 + turn.reply.length * 20));
    if (turn.error && !turn.reply && !turn.changes.length && turn.error !== 'stopped') input.value = text; // let them send it again
    render();
    if (turn.changes.length && !turn.undone) highlight(turn.changes.flatMap((c) => c.cells));
    input.focus();
  }

  const highlight = (cells) => game.events.emit('ai-highlight', cells);

  // 示範 (week 1): G-Bot ends a 「幫我改」 reply with the assumption behind its prediction; shown as its own box.
  function replyView(text) {
    const lines = text.split('\n');
    const i = lines.findIndex((l) => /^(【要驗證[的嘅]假設】|\[Assumption to test\])/.test(l.trim()));
    if (i < 0) return h('div', { class: 'ai-reply' }, text);
    const rest = lines.filter((_, k) => k !== i).join('\n').trim();
    return h('div', { class: 'ai-reply' }, rest, h('div', { class: 'ai-assume' }, lines[i].trim()));
  }

  function turnView(turn) {
    const out = [h('div', { class: 'ai-msg me' }, turn.text)];
    const parts = [h('span', { class: `ai-badge ${turn.mode}` }, MODES[turn.mode] ? MODES[turn.mode].label() : '')];
    if (turn.reply) parts.push(replyView(turn.reply));
    if (turn.changes.length) {
      const undo = () => {
        const r = undoTurn(turn);
        if (!r.ok && r.reason) {
          status.textContent = r.reason;
        }
      };
      const status = h('span', { class: 'ai-change-status' }, turn.undone ? t('已復原') : '');
      parts.push(
        h(
          'div',
          { class: `ai-changes${turn.undone ? ' undone' : ''}` },
          h('div', { class: 'ai-changes-head' }, t('改了 {0} 項', turn.changes.length)),
          h(
            'ul',
            {},
            turn.changes.map((c) => h('li', {}, h('button', { class: 'ai-change', disabled: turn.undone || turn.game !== currentGameMode() || !c.cells.length, title: c.cells.length ? t('在地圖上顯示') : null, onclick: () => highlight(c.cells) }, c.text))),
          ),
          turn.undone ? null : h('button', { class: 'btn ai-undo', disabled: turn.game !== currentGameMode() || !screen.build, onclick: undo }, h('span', { class: 'ai-ico', html: icon('arrow-back-up', 15) }), t('復原這次改動')),
          status,
        ),
      );
    } else if (turn.mode === 'build' && !turn.error && turn.reply) {
      parts.push(h('div', { class: 'ai-changes none' }, t('這次沒有改動。')));
    }
    if (turn.error) parts.push(h('p', { class: 'ai-error' }, (ERRORS[turn.error] || ERRORS.network)()));
    if (turn.fake) parts.push(h('p', { class: 'ai-fake' }, t('測試用的假 AI')));
    out.push(h('div', { class: 'ai-msg gg' }, parts));
    return out;
  }

  function render() {
    const gm = currentGameMode();
    ctx.textContent = `${gm === 'tower' ? t('魔塔') : '2D'}${t('・')}v${(gm === 'tower' ? state.tower : state.design).version}`;
    const allowBuild = buildAllowed() && screen.build !== false;
    if (mode === 'build' && !allowBuild) mode = 'ask';
    for (const b of modeBtns) {
      const k = b.dataset.mode;
      b.classList.toggle('on', k === mode);
      b.setAttribute('aria-selected', String(k === mode));
      b.disabled = !!busy || (k === 'build' && !allowBuild);
      b.title = k === 'build' && !buildAllowed() ? t('老師暫時關閉了「幫我改」') : '';
    }
    const turns = turnsOf(currentGameMode());
    const items = [h('div', { class: 'ai-msg gg intro' }, INTRO[mode]())];
    for (const turn of turns) items.push(...turnView(turn));
    if (busy) {
      items.push(h('div', { class: 'ai-msg me' }, busy.text));
      items.push(h('div', { class: 'ai-msg gg waiting', title: busy.status }, h('span', { class: 'ai-dots' }, h('i'), h('i'), h('i')))); // the words are in G-Bot's bubble
    }
    log.replaceChildren(...items);
    log.scrollTop = log.scrollHeight;

    const available = aiAvailable();
    const can = available && screen.talk;
    input.disabled = !can || !!busy;
    input.placeholder = mode === 'build' ? t('例如：飛行怪快一點，想玩家看準時機才跳') : t('例如：我想這一段難一點，但不想玩家覺得不公平');
    sendBtn.innerHTML = icon(busy ? 'player-stop' : 'send', 18);
    sendBtn.setAttribute('aria-label', busy ? t('停止') : t('傳送'));
    sendBtn.disabled = !busy && !can;
    const why = !available ? ERRORS.off() : screen.talk ? (screen.build === false && buildAllowed() ? t('結果畫面只可以用「問我」。') : '') : screen.note || '';
    hint.textContent = busy ? busy.status : !can ? why : Date.now() < cheer.until ? cheer.text : MODES[mode].hint();
    note.textContent = can ? why : ''; // when G-Bot cannot talk, it says why itself (asleep)
    note.hidden = !note.textContent;
    bot.rest(can ? 'idle' : 'sleep');
    bot.busy(busy ? (busy.mode === 'build' ? 'build' : 'think') : null);
  }

  onChatChange(render);
  game.events.on('signed-in', () => refreshAiSettings());
  refreshAiSettings();
  render();

  return {
    /** The scene that just started (main.js): where G-Bot can talk. */
    setScreen(key) {
      const was = screen.talk;
      screen = screenState(key);
      render();
      if (!was && screen.talk && !input.disabled) bot.react('wave', 1200); // wakes up and waves (back from play)
    },
  };
}
