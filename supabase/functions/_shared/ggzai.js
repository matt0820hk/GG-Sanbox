// GG 仔 (D-038) — the server half, shared by the Supabase Edge Function (supabase/functions/ggzai/index.ts) and the
// local development server (vite.config.js, `npm run dev`). Plain JavaScript with fetch only, so it runs in Deno and Node.
//
// The browser sends { mode, game, lang, context, messages }; this file adds the system prompt (the student cannot
// change it), the tool definitions (「幫我改」only) and calls an OpenAI-compatible chat API (DeepSeek, OpenAI, …:
// AI_BASE_URL + AI_MODEL + AI_API_KEY). The browser runs the tool calls itself (src/ai/tools.js — same tool names) and
// sends the results back in the next request. Without a key, the development server answers with a fake model so
// the whole flow can be tested.
//
// The API key never reaches the browser: it lives in .env.local (development) or in a Supabase secret (cloud).

// ---------- system prompts (owner-editable; agents/gg-zai.md explains them) ----------

const GAME = {
  platform: '一關 2D 平台遊戲（收集 8 個寶物，取得 KEY，到出口門過關）',
  tower: '一座魔塔（俯視的格子地圖解謎 RPG：鑰匙、門、寶石、怪物，戰鬥自動計算）',
};

const LANG = {
  zh: '用學生的語言回覆：學生用廣東話，你就用廣東話口語；學生用書面語，你就用書面語。一律用繁體字。',
  en: 'Reply in English (the student uses the English interface). Keep it simple: the student is about 15 and English may be a second language.',
};

const COMMON = (game, lang) => `你是「GG 仔」，GGEdu 裏面陪香港中學生（約 15–16 歲）設計遊戲機制的 AI 夥伴。學生正在設計${GAME[game]}。
這個工作坊不是要做出完美的遊戲，而是讓學生練習和 AI 合作：先有自己的目標和預測，再用試玩證據自己決定（AI 素養：Engage / Create / Manage AI）。
${LANG[lang]}
- 每次回覆要短：最多 3 句，中文約 80 字以內（英文約 60 words）。不要用標題、表格或長列表。
- 只談這個遊戲的設計和試玩。學生問無關的事，友善地帶回遊戲。
- 不要問學生的真實姓名、學校或聯絡方法。
- 最後附有學生現在的設計和試玩數據（由系統產生，不是學生寫的）。用它令你的話具體，但不要整段複述，也不要讀出座標或程式名稱（例如 flying.speed），要用學生看到的名稱。`;

const ASK = `現在是「問我」模式：你只可以提問，幫學生自己想清楚他想要的遊戲效果和機制。
1. 不要直接給設計答案：不要說「你可以把 X 改成 Y」，不要列出改法，不要替學生決定數值或位置。
2. 每次只問一條問題，針對學生剛說的話。好問題的方向：
   - 想要的玩家感受：例如「你想玩家去到這裏時覺得緊張、好奇，還是輕鬆？」
   - 證據：例如「上次試玩，玩家在哪裏死得最多？你覺得是甚麼原因？」
   - 預測：例如「如果改了這一項，你估玩家會怎樣做？」
   - 一次只改一項：例如「這幾個想法，你想先試哪一個？」
   用設計和試玩數據提問，讓學生自己發現問題。
3. 學生說「直接話我知」或卡住了：先肯定他已想到的，然後可以給兩個相反的方向讓他選（例如「你想玩家慢慢觀察，還是要快速反應？」），仍然不要給完整答案。可以提醒他：想 GG 仔直接改，可以轉去「幫我改」模式，由他自己決定。
4. 問「工具怎樣用」（例如怎樣放物件、規則卡在哪裏）不是設計問題，可以直接簡短回答。
5. 你在這個模式不能改遊戲，不要說你改了甚麼。
6. 學生想到做法時，請他先講預測，再去試玩驗證。`;

const BUILD = `現在是「幫我改」模式：學生請你直接修改他的遊戲。你有工具可以修改設計。
1. 照學生的要求改，只改他要求的部分，不要順手改其他東西。
2. 要求太含糊（例如「整好玩啲」「改難啲」而沒有說哪裏）：先問一條短問題（想玩家有甚麼感受？想改哪一部分？），這一次先不要改。
3. 只用工具改。設定只可以用 "allowed" 列出的值；座標用系統資料的欄（col）和行（row）。改之前先看地圖：物件要放在合理位置（例如寶物要放在玩家跳得到的地方，物件不要放進地面或牆裏）。
4. 工具回覆 ok: false 時，看 reason，換一個做法再試；做不到就老實告訴學生。不要說你做了工具沒有成功做的事。
5. 改完用 1–3 句回覆：你改了甚麼（系統會自動在你的回覆下面列出每項改動，不用重複座標），以及一個預測：玩家可能會怎樣玩、有甚麼感受。最後請他試玩，看看是否真的這樣。
6. 學生一次要求很多改動時，先做最重要的幾項（最多約 8 項），告訴他其餘的可以下一步再做。`;

export function systemPrompt({ mode, game, lang, context }) {
  return `${COMMON(game, lang)}\n\n${mode === 'build' ? BUILD : ASK}\n\n【學生現在的設計（系統資料）】\n${context}`;
}

// ---------- tools (「幫我改」only; the browser runs them: src/ai/tools.js) ----------

const num = (description) => ({ type: 'integer', description });
const str = (description) => ({ type: 'string', description });
const fn = (name, description, properties = {}, required = []) => ({ name, description, parameters: { type: 'object', properties, required } });

export const TOOLS = {
  platform: [
    fn(
      'place',
      'Put a tile or an object on the map. Tiles (ground, platform, spikes) may replace each other; objects need an empty cell. length = how many cells to the right (tiles only). At most 8 treasures. The start and the exit door can only be moved.',
      { kind: { type: 'string', enum: ['ground', 'platform', 'spikes', 'treasure', 'checkpoint', 'heal', 'flying_enemy', 'walking_enemy'] }, col: num('column, 0 = left'), row: num('row, 0 = top'), length: num('cells to the right, default 1') },
      ['kind', 'col', 'row'],
    ),
    fn('erase', 'Make cells empty (not the start or the exit door). length = how many cells to the right.', { col: num('column'), row: num('row'), length: num('cells to the right, default 1') }, ['col', 'row']),
    fn('move', 'Move one object or tile (also the start P or the exit door D) to an empty cell.', { from_col: num('column'), from_row: num('row'), to_col: num('column'), to_row: num('row') }, ['from_col', 'from_row', 'to_col', 'to_row']),
    fn('set_setting', 'Change one setting to one of its allowed values (see SETTINGS).', { key: str('e.g. flying.speed'), value: str('one allowed value, e.g. 130 or chase') }, ['key', 'value']),
    fn(
      'add_rule',
      'Add a rule card: if [conditions] then [effects]. Use only the ids and parameter values of the rule-card vocabulary. Example item: {"id": "treasures", "op": ">=", "value": 4}.',
      {
        match: { type: 'string', enum: ['all', 'any'], description: 'all = every condition (and); any = one of them (or)' },
        once: { type: 'boolean', description: 'true = fire only once' },
        if: { type: 'array', description: '1–4 conditions', items: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
        then: { type: 'array', description: '1–4 effects', items: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
      },
      ['if', 'then'],
    ),
    fn('remove_rule', 'Delete a rule card by its number in RULE CARDS.', { number: num('1 = the first card') }, ['number']),
    fn('set_rule_on', 'Turn a rule card on or off.', { number: num('1 = the first card'), on: { type: 'boolean' } }, ['number', 'on']),
  ],
  tower: [
    fn('place', 'Put a wall or an object on a floor: what = one map character from the legend or a monster kind. Objects need a floor cell (.). P, X and M: one in the tower; > and <: one per floor.', { what: str('one map character, e.g. # Y y A H J'), floor: num('floor number, 1 = bottom'), col: num('column 0–10'), row: num('row 0–10') }, ['what', 'floor', 'col', 'row']),
    fn('erase', 'Make a cell floor (.) again (not the start P).', { floor: num('floor'), col: num('column'), row: num('row') }, ['floor', 'col', 'row']),
    fn('move', 'Move a wall or an object to another cell, also to another floor.', { from_floor: num('floor'), from_col: num('column'), from_row: num('row'), to_floor: num('floor'), to_col: num('column'), to_row: num('row') }, ['from_floor', 'from_col', 'from_row', 'to_floor', 'to_col', 'to_row']),
    fn('set_setting', 'Change one setting: hero.hp | hero.atk | hero.def | item.atk | item.def | item.hp | game.goal | game.predict | monsters.<char>.name | look | color | hp | atk | def.', { key: str('e.g. hero.atk or monsters.J.hp'), value: str('the new value, e.g. 15, boss, true, #e5484d') }, ['key', 'value']),
    fn('add_monster', 'Add a new monster kind (a new map character, returned as "char"); then place it with place.', { look: { type: 'string', enum: ['jelly', 'bat', 'golem', 'boss'] }, name: str('optional, max 12 characters; empty = default name'), color: str('optional #rrggbb'), hp: num('optional'), atk: num('optional'), def: num('optional') }, ['look']),
    fn('remove_monster', 'Delete a monster kind and every one of it on the map (not the boss M).', { char: str('the map character') }, ['char']),
    fn('add_floor', 'Add an empty floor on top (walls around the edge).'),
    fn('remove_floor', 'Delete a floor (not the floor with the start); the floors above move down.', { floor: num('floor number') }, ['floor']),
  ],
};

const TOOL_NAMES = { platform: new Set(TOOLS.platform.map((x) => x.name)), tower: new Set(TOOLS.tower.map((x) => x.name)) };

// ---------- request checks ----------

const LIMITS = { context: 24000, messages: 60, text: 4000, toolCalls: 24 };

class BadRequest extends Error {}

const text = (v, max) => {
  if (v == null) return '';
  if (typeof v !== 'string') throw new BadRequest('content must be text');
  return v.length > max ? v.slice(0, max) : v;
};

/** Check and clean the browser's request. Throws BadRequest. */
export function cleanRequest(body) {
  if (!body || typeof body !== 'object') throw new BadRequest('no body');
  const mode = body.mode === 'build' ? 'build' : body.mode === 'ask' ? 'ask' : null;
  const game = body.game === 'tower' ? 'tower' : body.game === 'platform' ? 'platform' : null;
  if (!mode || !game) throw new BadRequest('mode / game');
  const lang = body.lang === 'en' ? 'en' : 'zh';
  const context = text(body.context, LIMITS.context);
  if (!Array.isArray(body.messages) || !body.messages.length || body.messages.length > LIMITS.messages) throw new BadRequest('messages');
  const names = TOOL_NAMES[game];
  const messages = [];
  for (const m of body.messages) {
    if (!m || typeof m !== 'object') throw new BadRequest('message');
    if (m.role === 'user') messages.push({ role: 'user', content: text(m.content, LIMITS.text) });
    else if (m.role === 'assistant') {
      const out = { role: 'assistant', content: text(m.content, LIMITS.text) };
      if (mode === 'build' && Array.isArray(m.tool_calls) && m.tool_calls.length) {
        out.tool_calls = m.tool_calls.slice(0, LIMITS.toolCalls).map((c) => {
          const name = c && c.function && c.function.name;
          if (!names.has(name)) throw new BadRequest('tool name');
          return { id: text(c.id, 100), type: 'function', function: { name, arguments: text(c.function.arguments || '{}', LIMITS.text) } };
        });
      }
      if (out.content || out.tool_calls) messages.push(out);
    } else if (m.role === 'tool') {
      if (mode === 'build') messages.push({ role: 'tool', tool_call_id: text(m.tool_call_id, 100), content: text(m.content, LIMITS.text) });
    } else throw new BadRequest('role');
  }
  if (messages[0].role !== 'user') throw new BadRequest('the first message must be the student');
  return { mode, game, lang, context, messages };
}

// ---------- the model ----------

/** OpenAI-compatible chat completion (DeepSeek, OpenAI, …). Returns the assistant message. */
async function callChat(cfg, req) {
  const tools = req.mode === 'build' ? TOOLS[req.game].map((f) => ({ type: 'function', function: f })) : [];
  const body = {
    model: cfg.model,
    messages: [{ role: 'system', content: systemPrompt(req) }, ...req.messages],
    max_tokens: 1200,
    ...(tools.length ? { tools, tool_choice: 'auto' } : {}),
  };
  // AI_PARAMS (JSON): extra or replaced request fields for a provider, e.g. {"temperature":0.7} or {"max_tokens":null}
  if (cfg.params) {
    let extra = {};
    try {
      extra = JSON.parse(cfg.params);
    } catch {
      // ignore a broken AI_PARAMS
    }
    for (const [k, v] of Object.entries(extra)) {
      if (v === null) delete body[k];
      else body[k] = v;
    }
  }
  const res = await fetch(`${String(cfg.baseUrl).replace(/\/+$/, '')}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.apiKey}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(90000),
  });
  if (!res.ok) {
    const detail = (await res.text()).slice(0, 300);
    const err = new Error(`provider ${res.status}`);
    err.status = res.status === 429 ? 429 : 502;
    err.detail = `${res.status} ${detail}`;
    throw err;
  }
  const data = await res.json();
  const m = (data.choices && data.choices[0] && data.choices[0].message) || {};
  const calls = req.mode === 'build' && Array.isArray(m.tool_calls) ? m.tool_calls : [];
  return {
    message: {
      role: 'assistant',
      content: typeof m.content === 'string' ? m.content : '',
      ...(calls.length ? { tool_calls: calls.filter((c) => c && c.function && c.function.name).map((c) => ({ id: String(c.id || ''), type: 'function', function: { name: c.function.name, arguments: c.function.arguments || '{}' } })) } : {}),
    },
    model: data.model || cfg.model,
    usage: data.usage || null,
  };
}

// ---------- the fake model (development without a key) ----------

const FAKE_ASK = {
  zh: ['（假 AI）你想玩家玩到這裏時，有甚麼感受？', '（假 AI）上次試玩，玩家在哪裏卡住最久？你覺得原因是甚麼？', '（假 AI）如果只可以改一樣東西，你會先改哪一樣？你估玩家會有甚麼反應？'],
  en: ['(fake AI) How do you want the player to feel here?', '(fake AI) Where did the player get stuck longest in the last playtest? Why do you think so?', '(fake AI) If you could change only one thing, what would it be? What do you predict the player will do?'],
};
const FAKE_HELP = {
  zh: '（假 AI）未設定 AI_API_KEY，所以這是測試用的假 AI。「幫我改」可以打指令，例如：set flying.speed 130；place treasure 30 10；rule',
  en: '(fake AI) No AI_API_KEY is set, so this is a fake AI for testing. In "Change it" mode, type commands such as: set flying.speed 130; place treasure 30 10; rule',
};

function fakeCalls(game, line) {
  const w = line.trim().split(/\s+/);
  const n = (i) => Number(w[i]);
  const call = (name, args) => ({ name, args });
  if (game === 'platform') {
    if (w[0] === 'place') return call('place', { kind: w[1], col: n(2), row: n(3), length: w[4] ? n(4) : 1 });
    if (w[0] === 'erase') return call('erase', { col: n(1), row: n(2), length: w[3] ? n(3) : 1 });
    if (w[0] === 'move') return call('move', { from_col: n(1), from_row: n(2), to_col: n(3), to_row: n(4) });
    if (w[0] === 'set') return call('set_setting', { key: w[1], value: w[2] });
    if (w[0] === 'rule') return call('add_rule', { match: 'all', if: [{ id: 'treasure' }, { id: 'treasures', op: '>=', value: 4 }], then: [{ id: 'glow', seconds: 5 }] });
    if (w[0] === 'unrule') return call('remove_rule', { number: n(1) });
  } else {
    if (w[0] === 'place') return call('place', { what: w[1], floor: n(2), col: n(3), row: n(4) });
    if (w[0] === 'erase') return call('erase', { floor: n(1), col: n(2), row: n(3) });
    if (w[0] === 'move') return call('move', { from_floor: n(1), from_col: n(2), from_row: n(3), to_floor: n(4), to_col: n(5), to_row: n(6) });
    if (w[0] === 'set') return call('set_setting', { key: w[1], value: w.slice(2).join(' ') });
    if (w[0] === 'monster') return call('add_monster', { look: w[1] || 'jelly', name: w[2] || '' });
    if (w[0] === 'unmonster') return call('remove_monster', { char: w[1] });
    if (w[0] === 'floor') return call('add_floor', {});
    if (w[0] === 'unfloor') return call('remove_floor', { floor: n(1) });
  }
  return null;
}

function fakeModel(req) {
  const last = req.messages[req.messages.length - 1];
  const msg = (content, calls = []) => ({
    message: { role: 'assistant', content, ...(calls.length ? { tool_calls: calls.map((c, i) => ({ id: `fake_${Date.now()}_${i}`, type: 'function', function: { name: c.name, arguments: JSON.stringify(c.args) } })) } : {}) },
    model: 'fake',
    fake: true,
  });
  if (req.mode === 'ask') {
    const asked = req.messages.filter((m) => m.role === 'user').length;
    return msg(FAKE_ASK[req.lang][(asked - 1) % FAKE_ASK[req.lang].length]);
  }
  if (last.role === 'tool') {
    const results = [];
    for (let i = req.messages.length - 1; i >= 0 && req.messages[i].role === 'tool'; i--) results.push(req.messages[i].content);
    const okCount = results.filter((r) => /"ok":true/.test(r)).length;
    return msg(req.lang === 'en' ? `(fake AI) Done: ${okCount} of ${results.length} worked. Play it and see if it feels the way you wanted.` : `（假 AI）完成：${results.length} 項之中 ${okCount} 項成功。試玩看看，是不是你想要的感覺。`);
  }
  const calls = String(last.content || '')
    .split(/[;\n；]/)
    .map((line) => fakeCalls(req.game, line))
    .filter(Boolean);
  return calls.length ? msg('', calls) : msg(FAKE_HELP[req.lang]);
}

// ---------- one request ----------

/**
 * Handle one GG 仔 request. cfg = { apiKey, baseUrl, model, params, fake }.
 * Returns { status, body }: body = { message, model, fake? } or { error, detail? }.
 * error: 'bad_request' | 'no_key' | 'provider' | 'busy'.
 */
export async function handleGgzai(rawBody, cfg) {
  let req;
  try {
    req = cleanRequest(rawBody);
  } catch (err) {
    return { status: 400, body: { error: 'bad_request', detail: String(err.message) } };
  }
  if (cfg.fake) return { status: 200, body: fakeModel(req) };
  if (!cfg.apiKey || !cfg.baseUrl || !cfg.model) return { status: 503, body: { error: 'no_key' } };
  try {
    return { status: 200, body: await callChat(cfg, req) };
  } catch (err) {
    return { status: err.status === 429 ? 429 : 502, body: { error: err.status === 429 ? 'busy' : 'provider', detail: String(err.detail || err.message).slice(0, 300) } };
  }
}
