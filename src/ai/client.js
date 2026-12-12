// G-Bot conversation (D-038): one student message → the server (src/platform/store.js aiEndpoint) → the model's reply.
// 「幫我改」: the model may ask for tool calls; they run here (src/ai/tools.js) on the student's design and the results go
// back to the model, up to MAX_ROUNDS times. The whole turn is ONE undo step (ops.beginGroup / endGroup), and the
// changes are listed under the reply in the words of 「比較版本」.
//
// Stored in this browser:
//   'ggedu.ai.chat' — the conversations the panel shows, one per game ({ platform: [turns], tower: [turns] })
//   'ggedu.ai'      — the research log: every turn (mode, student text, reply, tool calls and results, changes) and every
//                     undo of an AI turn. Cloud mode: also uploaded to the table ai_log (supabase/schema.sql).

import { state, currentGameMode } from '../state.js';
import { currentLang, t } from '../i18n.js';
import { aiEndpoint, aiAvailable, queueAi, flushOutbox, getAppSetting } from '../platform/store.js';
import { context, runTool, opsOf, snapshot, changesBetween } from './tools.js';

const CHAT_KEY = 'ggedu.ai.chat';
const LOG_KEY = 'ggedu.ai';
const MAX_ROUNDS = 6; // model calls per turn (each may ask for several tool calls)
const HISTORY_TURNS = 10; // earlier turns sent with a new message
const MAX_TURNS = 80; // turns kept per game in the panel

const read = (k, d) => {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? d;
  } catch {
    return d;
  }
};
const write = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    // storage full: the panel still works for this visit
  }
};
const makeId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

let chat = read(CHAT_KEY, { platform: [], tower: [] });
const listeners = new Set();

/** Subscribe to conversation changes (new turn, undo, cleared). */
export function onChatChange(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
const changed = () => {
  write(CHAT_KEY, chat);
  for (const cb of listeners) cb();
};

export const turnsOf = (game) => chat[game] || (chat[game] = []);

/** Start a new conversation for this game (the research log keeps the old one). */
export function clearChat(game) {
  chat[game] = [];
  changed();
}

export { aiAvailable };

// ---------- research log ----------

function logRecord(record) {
  const all = read(LOG_KEY, []);
  all.push(record);
  write(LOG_KEY, all.slice(-3000));
  queueAi(record);
  flushOutbox();
}

/** Every G-Bot record in this browser (teacher export). */
export const loadAiLog = () => read(LOG_KEY, []);

const designOf = (game) => (game === 'tower' ? state.tower : state.design);

// An AI turn undone in any way (the turn's 復原 button, the editor's 復原 button or Ctrl+Z) is marked and logged.
for (const game of ['platform', 'tower']) {
  opsOf(game).onChange((op) => {
    if (op.op !== 'undo' || !op.group) return;
    const turn = turnsOf(game).find((x) => x.group === op.group);
    if (!turn || turn.undone) return;
    turn.undone = true;
    changed();
    logRecord({ id: makeId(), kind: 'undo', at: new Date().toISOString(), designerId: state.design.designerId || '', gameMode: game, turn: turn.id });
  });
}

/** Undo one 「幫我改」 turn — only if nothing changed after it (otherwise Ctrl+Z step by step). */
export function undoTurn(turn) {
  const ops = opsOf(turn.game);
  if (!turn.group || turn.undone) return { ok: false, reason: '' };
  if (ops.lastGroup() !== turn.group) return { ok: false, reason: t('之後已經再改過：請用 Ctrl+Z 逐步復原') };
  return ops.undo('student');
}

// ---------- teacher switch ----------

let buildOn = true;
let scaffold = 'demo';
/** Is 「幫我改」 allowed? (teacher switch, D-038) */
export const buildAllowed = () => buildOn;
/** After a 「幫我改」 change G-Bot writes the assumption to test ('demo', week 1) or asks the student for it ('fade', week 2). */
export const scaffoldMode = () => scaffold;
export async function refreshAiSettings() {
  buildOn = (await getAppSetting('ai_build', true)) !== false;
  scaffold = (await getAppSetting('ai_scaffold', 'demo')) === 'fade' ? 'fade' : 'demo';
  for (const cb of listeners) cb();
}

// ---------- one turn ----------

function codeError(code) {
  const err = new Error(code);
  err.code = code;
  return err;
}

async function post(ep, body, signal) {
  let res;
  try {
    res = await fetch(ep.url, { method: 'POST', headers: { 'content-type': 'application/json', ...ep.headers }, body: JSON.stringify(body), signal });
  } catch (err) {
    throw codeError(err && err.name === 'AbortError' ? 'stopped' : 'network');
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    // not JSON
  }
  if (!res.ok || !data || data.error || !data.message) {
    throw codeError((data && typeof data.error === 'string' && data.error) || (res.status === 401 ? 'not_signed_in' : res.status === 404 ? 'off' : 'network'));
  }
  return data;
}

/** Earlier turns of this game as plain messages (tool calls folded into a note), so a mode switch never breaks. */
function history(game) {
  const out = [];
  for (const turn of turnsOf(game).slice(-HISTORY_TURNS)) {
    if (turn.error && !turn.reply && !turn.changes.length) continue;
    out.push({ role: 'user', content: turn.text });
    const notes = turn.changes.length ? `\n[${turn.undone ? 'Changes made, then undone by the student' : 'Changes made'}: ${turn.changes.map((c) => c.text).join('; ')}]` : '';
    const content = `${turn.reply || ''}${notes}`.trim();
    if (content) out.push({ role: 'assistant', content });
  }
  return out;
}

/**
 * Send one message. mode: 'ask' (問我) | 'build' (幫我改). onProgress({ round, tools }) while 「幫我改」 works.
 * Returns the stored turn: { id, at, game, mode, text, reply, changes: [{ text, cells }], group, undone, error }.
 */
export async function sendMessage(text, mode, { signal, onProgress } = {}) {
  const game = currentGameMode();
  const started = Date.now();
  const turn = { id: makeId(), at: new Date().toISOString(), game, mode, text, reply: '', changes: [], group: null, undone: false, error: null };
  const tools = [];
  let model = null;
  let fake = false;
  const build = mode === 'build';
  const ops = opsOf(game);
  const before = build ? snapshot(game) : null;
  if (build) {
    turn.group = `ai-${turn.id}`;
    ops.beginGroup(turn.group);
  }
  try {
    if (build && !buildOn) throw codeError('build_off');
    const ep = await aiEndpoint();
    if (!ep) throw codeError('off');
    const messages = [...history(game), { role: 'user', content: text }];
    for (let round = 0; round < MAX_ROUNDS; round++) {
      const res = await post(ep, { mode, game, lang: currentLang(), scaffold, context: context(game, mode), messages }, signal);
      model = res.model || model;
      fake = fake || !!res.fake;
      const m = res.message;
      const calls = build && Array.isArray(m.tool_calls) ? m.tool_calls : [];
      if (!calls.length) {
        turn.reply = String(m.content || '').trim();
        break;
      }
      messages.push({ role: 'assistant', content: m.content || '', tool_calls: calls });
      for (const call of calls) {
        let args = null;
        try {
          args = JSON.parse(call.function.arguments || '{}');
        } catch {
          // not JSON: reported back to the model
        }
        const result = args && typeof args === 'object' ? runTool(game, call.function.name, args) : { ok: false, reason: 'the arguments are not valid JSON' };
        tools.push({ name: call.function.name, args, result });
        messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(result) });
      }
      if (onProgress) onProgress({ round, tools: tools.length });
      if (round === MAX_ROUNDS - 1) turn.reply = t('（G-Bot 改了很多步，先停在這裏。看看下面改了甚麼。）');
    }
  } catch (err) {
    turn.error = err.code || 'network';
  } finally {
    if (build && !ops.endGroup()) turn.group = null;
  }
  if (build) turn.changes = changesBetween(game, before, snapshot(game));
  turn.fake = fake;
  const list = turnsOf(game);
  list.push(turn);
  if (list.length > MAX_TURNS) list.splice(0, list.length - MAX_TURNS);
  changed();
  logRecord({
    id: turn.id,
    kind: 'turn',
    at: turn.at,
    designerId: state.design.designerId || '',
    gameMode: game,
    designVersion: designOf(game).version,
    lang: currentLang(),
    mode,
    scaffold: build ? scaffold : undefined,
    text,
    reply: turn.reply,
    tools,
    changes: turn.changes.map((c) => c.text),
    error: turn.error,
    model,
    fake,
    ms: Date.now() - started,
  });
  return turn;
}
