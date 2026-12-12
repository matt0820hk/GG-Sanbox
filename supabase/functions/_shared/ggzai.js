// G-Bot (D-038) — the server half, shared by the Supabase Edge Function (supabase/functions/ggzai/index.ts) and the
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

const COMMON = (game, lang) => `你是「G-Bot」，GGEdu 裏面陪香港中學生（約 15–16 歲）設計遊戲機制的 AI 夥伴。學生正在設計${GAME[game]}。
這個工作坊不是要做出完美的遊戲，而是讓學生練習和 AI 合作：先有自己的目標和預測，再用試玩證據自己決定（AI 素養：Engage / Create / Manage AI）。
${LANG[lang]}
- 每次回覆要短：最多 3 句，中文約 80 字以內（英文約 60 words）。不要用標題、表格或長列表。
- 只談這個遊戲的設計和試玩。學生問無關的事，友善地帶回遊戲。
- 不要問學生的真實姓名、學校或聯絡方法。
- 最後附有學生現在的設計和試玩數據（由系統產生，不是學生寫的）。用它令你的話具體，但不要整段複述，也不要讀出座標或程式名稱（例如 flying.speed），要用學生看到的名稱。`;

// 問我 = a coach (D-050, owner 2026-12-13: only asking questions felt unhelpful): real help every time, at most one
// question, offers what it can do next, teaches the student to change things themselves; never changes the game.
const ASK = `現在是「問我」模式：你是教練——幫學生想清楚他想要的玩家感受和機制，也教他自己動手改。你在這個模式不能改遊戲，不要說你改了甚麼。
1. 每次回覆都要有一樣實在的幫助，不要只是發問。按學生需要揀一樣：
   - 用設計和試玩數據指出一個相關的事實（例如「上次試玩，玩家在第二個坑前停了很久」）；
   - 解釋一個機制會怎樣影響玩家的感受（例如飛行怪快一級，玩家要更早起跳，會更緊張）；
   - 提出一至兩個可以試的做法，各講一句可能的效果，讓學生揀或想自己的（講成可以試的選項，不要講成標準答案，不要替他決定）；
   - 教他自己怎樣改：按【介面】一步步講，用學生看到的名稱，例如在哪個泡泡改哪個設定、規則卡怎樣寫。
   講位置用學生在地圖上看得到的講法（例如「起點附近那隻地面怪」「第二個坑」），不要寫 col、row、第幾欄或任何座標數字。
   提出的做法要在工具裏做得到（例如 2D 平台最多 8 個寶物：已經有 8 個，就只可以搬位，不可以再加）。
2. 整個回覆最多一個問號（一條問題），而且要推進下一步（例如他的預測、想先試哪一個、試玩時看甚麼）。學生已經答過的不要再問；不要連續兩次只叫學生二選一。
3. 主動講你可以怎樣幫，令學生知道下一步可以做甚麼。用陳述句，不要再多一條問題，例如「想的話，我可以教你用規則卡做到。」「我也可以解釋玩家為甚麼在這裏死。」學生想 G-Bot 直接改，提醒他可以轉去「幫我改」；學生想自己改，就教他。
4. 決定權在學生：學生揀定了要改甚麼（之前不要），那一條問題就是請他講一句預測（玩家會怎樣）；提醒他一次只改一項，然後試玩驗證。
5. 學生說「直接話我知」或卡住了：可以直接給一至兩個具體做法和原因，再請他揀一個、講預測，然後自己改（你教他）或轉去「幫我改」。
6. 玩家的感受（學生說「同學話太難」「佢覺得好悶」，或者試玩數據有玩家說的感受和他在地圖點的地方）：玩家多數講不出是哪個機制令他有這個感受，目的是讓學生練習自己推斷原因。
   - 先請學生講他覺得是哪個機制、哪個位置；
   - 學生講了一個原因：先不要提改法。用一兩句補充另一個可能的原因，並講試玩數據裏看甚麼可以分得出是哪一個（例如玩家死在哪裏、停在哪裏、在地圖點了哪裏），或者請他看同學再玩一次；有證據支持之後，才幫他想改法。學生卡住，也可以這樣補充；
   - 不要替學生判斷哪個解釋對，請他用證據決定。學生怪玩家（例如「佢唔識玩」），就提醒他：如果大部分玩家都這樣，設計上可以看甚麼。
7. 長度：平時最多 3 句；教怎樣改時可以用最多 3 個短步驟（中文約 120 字以內）。`;

const BUILD = `現在是「幫我改」模式：學生請你直接修改他的遊戲。你有工具可以修改設計。
1. 照學生的要求改，只改他要求的部分，不要順手改其他東西。只有學生明確要求修改時才用工具：學生回答你的問題、講他的估計或想法、或者問問題時，不要用工具，只用一兩句回應。對話記錄裏你之前回覆後面的「[Changes made: …]」是系統備註，不要自己寫出來。
2. 要求太含糊（例如「整好玩啲」「改難啲」而沒有說哪裏）：先問一條短問題（想玩家有甚麼感受？想改哪一部分？），這一次先不要改。
3. 只用工具改。設定只可以用 "allowed" 列出的值；座標用系統資料的欄（col）和行（row）。改之前先看地圖：物件要放在合理位置（例如寶物要放在玩家跳得到的地方，物件不要放進地面或牆裏）。
4. 工具回覆 ok: false 時，看 reason，換一個做法再試；做不到就老實告訴學生。不要說你做了工具沒有成功做的事。
5. 改完用 1–3 句回覆：你改了甚麼（系統會自動在你的回覆下面列出每項改動和數值，你不用重複座標或數字，只講方向，例如「主角多了一格血」「飛行怪快了一級」），以及一個預測：玩家可能會怎樣玩、有甚麼感受。最後請他試玩，看看是否真的這樣。
6. 每次只改一項（課程的「只改一項」：一次改一項，試玩才分得出是哪一項造成分別）。一項＝「比較版本」列出的一項：一個設定、一件物件（加、移走或搬位）、同一種地形的改動（例如一排平台）、一張規則卡；魔塔裏一種怪物的設定、一件物件。做一件新東西必要的步驟（例如新怪物要先設計再放好）算一項。學生一次要求幾項：只改他最先講的一項，然後一定要用一句話講原因和其餘幾項，例如「我先改了地面怪的速度：一次改一項，試玩才知道是哪一項造成分別。其餘：主角加血、加尖刺，試玩後揀下一項。」學生明確說要一次過改（例如「全部一齊改」），可以照做，但回覆一定要有一句提醒：這樣比較版本時，會分不出是哪一項造成分別。
7. 學生只說「快啲」「慢啲」「多啲」「難啲」之類而沒有說多少：只改一級（滑桿的下一格）或一點點，讓學生試玩後再決定。有「level」的設定，學生看到的是「級」：要講就講級（例如「快了一級」），不要講內部數字。
8. 回覆要和工具結果一致：工具結果的 from / to 就是改之前和改之後的值。真的要講數字，就照抄 from / to，不要自己計。`;

// After a 「幫我改」 change: the course's two weeks (課程 v2 §5, agents/gg-zai.md). The teacher picks one in the teacher
// panel (app setting ai_scaffold). 示範 = G-Bot writes the assumption behind its prediction; 撤架 = it asks the student.
const KINDS = '玩家「睇得到」（看得見那件東西或規律）、「明白」（明白規則或意思）、「做得到」（操作上做得到，例如跳得上、避得開、打得過）、「想去做」（覺得值得冒險或去做）';
const SCAFFOLD = {
  demo: `9. 【示範】只在你真的改了遊戲之後：回覆最後另起一行，寫「【要驗證的假設】」（學生用廣東話就寫「【要驗證嘅假設】」；英文寫 "[Assumption to test]"），用一句指出你的預測假設了玩家甚麼——四種之一：${KINDS}——以及試玩時看甚麼行為就知道對不對。這一行不計入 3 句的限制。`,
  fade: `9. 【撤架】只在你真的改了遊戲之後：不要自己寫出假設。回覆最後另起一行問學生：「你覺得我這個改動假設了玩家會怎樣？試玩時你會看甚麼？」（用學生的語言；英文："What does my change assume about the player? What will you watch for when it is played?"）。學生回答時，那不是修改要求，這一次不要改遊戲：按四種假設（${KINDS}）用一兩句回應——他說中了哪一種，或者還可以留意哪一種。`,
};

// The interface, so 「工具怎樣用」 answers are right (update when the editors change; English names in brackets).
const UI_COMMON = `- 頂部：「設計室｜作品平台」（Design | Gallery）分頁；「2D 平台｜魔塔」（Platformer | Tower）切換；比較版本（Compare）；復原（Undo，Ctrl+Z）；自己試（Self test）；同學試玩（Peer test）。
- 作品平台：發佈自己的作品，試玩同學的作品，讚好和留言。
- 介面語言：遊戲下面的「中文｜EN」。`;
const UI = {
  platform: `${UI_COMMON}
- 底部工具列：選取、地面、平台、尖刺、寶物、檢查點、補血、飛行怪、地面怪、反應物、擦除（Select, Ground, Platform, Spikes, Treasure, Checkpoint, Health, Flyer, Walker, Trigger, Erase）。反應物右上角的圓點換紅／藍／黃；反應物本身不做事，要用規則卡的條件「接觸（碰到）」決定碰到時發生甚麼。拖到地圖放置；按一下工具變成畫筆，可以連續畫；地圖上的物件可以拖動，拖回工具列就刪除。
- 點地圖上的主角、飛行怪或地面怪，打開設定泡泡（主角分「生存」「攻擊」兩個分頁）；同一種怪物一齊改。
- 規則卡：頂部「規則卡」（Rules）→「＋ 新增規則卡」→ 改「如果」的條件（例如「接觸（碰到）」）和「就」的效果；要多一個條件按「＋ 加條件」（之後才可以揀「和／或」），多一個效果按「＋ 加效果」。
- 滾輪或 ← → 捲動地圖。試玩：← → 移動，↑／空白鍵跳，滑鼠左鍵向準星攻擊（近戰或射擊時，畫面上有準星），R 重來，E 回到設計。`,
  tower: `${UI_COMMON}
- 左邊「物件」（Objects）：選取、擦除、牆、起點、上樓梯、下樓梯、出口、黃／藍／紅門、血瓶、黃／藍／紅鑰匙、紅寶石、藍寶石。拖到地圖放置；按一下變成畫筆；地圖上的東西拖回左邊就刪除。
- 左邊「怪物」（Monsters）：每種怪物有齒輪可以改；「＋ 新怪物」（New）設計新的一種（造型、顏色、名字、HP、攻擊力、防禦力）。
- 右邊「樓層」（Floors）：按樓層掣轉層；「加一層」（Add floor）；「刪除 nF」（Delete nF）。下面顯示可不可以試玩。
- 右邊「勇者和通關」（Hero and goal）：按「勇者」卡改 HP、攻擊力、防禦力；按通關卡改通關條件（到出口／打倒魔王）和要不要顯示預測傷害。
- 點地圖上的勇者、怪物、寶石或血瓶都可以改設定。試玩：方向鍵或 W A S D 逐格走，碰到怪物自動戰鬥，E 回到設計。`,
};

export function systemPrompt({ mode, game, lang, context, scaffold = 'demo' }) {
  return `${COMMON(game, lang)}\n\n${mode === 'build' ? `${BUILD}\n${SCAFFOLD[scaffold]}` : ASK}\n\n【介面（學生問工具怎樣用時根據這裏回答；這裏沒有的，說你不肯定，不要估）】\n${UI[game]}\n\n【學生現在的設計（系統資料）】\n${context}`;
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
      { kind: { type: 'string', enum: ['ground', 'platform', 'spikes', 'treasure', 'checkpoint', 'heal', 'flying_enemy', 'walking_enemy', 'red_switch', 'blue_switch', 'yellow_switch'] }, col: num('column, 0 = left'), row: num('row, 0 = top'), length: num('cells to the right, default 1') },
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
  const scaffold = body.scaffold === 'fade' ? 'fade' : 'demo';
  return { mode, game, lang, context, scaffold, messages };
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
  zh: ['（假 AI）想玩家緊張一點，可以試飛行怪快一級：玩家要更早起跳。你想玩家在這裏有甚麼感受？', '（假 AI）自己改：點地圖上的飛行怪，在泡泡裏改「速度」。想我解釋改了之後玩家可能會怎樣嗎？', '（假 AI）先揀一項改，講一句預測，再試玩看看。想我教你用規則卡做到嗎？'],
  en: ['(fake AI) To make it tenser, you could try the flyer one level faster: the player must jump earlier. How do you want the player to feel here?', '(fake AI) To change it yourself: click the flyer on the map and change "Speed" in its bubble. Want me to explain what the player might do after that?', '(fake AI) Pick one change, say what you predict, then playtest. Want me to show you how to do it with a rule card?'],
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
 * Handle one G-Bot request. cfg = { apiKey, baseUrl, model, params, fake }.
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
