# AGENTS.md — instructions for any AI agent working on GGEdu

Read this file first, then the latest entries of `docs/DEVLOG.md`, the course design `course/TDLL7000_AI_Literacy_Game_Design_Course_v2.md`,
and the open items in `docs/ROADMAP.md`.

## What this project is

The product of an HKU MSc(TDLL) capstone **Development & Evaluation** project: a **6-hour AI-literacy workshop**
for Hong Kong Secondary 4 Applied Learning game-design students (~30, individual learners, many with passive learning habits).
**The curriculum is the main product; the tools only support it** (decision D-018).

Core learning loop (course v2 §1): own goal and prediction first → ask the AI partner with context and observations →
find the assumption behind the AI's suggestion → change ONE thing and playtest → adopt / modify / shelve with evidence.

Frameworks (D-019): AI literacy = OECD/EC **AILit** (Engage / Create / Manage AI); SRL = **Pintrich (2000)**;
game design = **MDA**; development = **ADDIE**.

## Repository layout

| Path | What |
|---|---|
| `course/` | Course design. `…_v2.md` is current (learning outcomes, lesson plans, evaluation design, sandbox change plan, contract draft). `…_v1.md` is the owner + GPT original. |
| `agents/gg-zai.md` | **G-Bot**, the AI partner: v2 describes the in-app panel's two modes 問我 / 幫我改 (D-038) and the pre-launch test list; v1 (standalone prompt for an outside AI platform, D-024) is kept below it. The live prompts are in `supabase/functions/_shared/ggzai.js`. |
| `supabase/` | `schema.sql` (cloud tables, functions, row-level security — run by the owner); `functions/ggzai/index.ts` (G-Bot Edge Function: sign-in, daily limit, teacher switch); `functions/_shared/ggzai.js` (G-Bot system prompts, tool definitions, request checks, model call, fake AI — shared with the dev server). |
| `src/` | **Playtest sandbox** (web app, Vite + Phaser 3). |
| `archive/v0.3-learning-layer/` | Old in-app loop, rule-based coach, missions, boss. Not imported anywhere. Reference only. |
| `docs/` | `DEVLOG.md` (log), `DECISIONS.md` (decision log), `DESIGN_SPEC.md` (sandbox variables + telemetry schema), `ROADMAP.md`, `UI_SPEC.md` (outer UI v2 for desktop / iPad / phone, D-042 — desktop built, iPad and phone not yet). |
| `design/ui-v2/` | Static mockup for UI v2 (`index.html`, 8 frames F1–F8; open `#F1`…`#F8` for one frame). Reference only, not imported by the app. |

## Run the sandbox

```bash
npm install
npm run dev      # http://localhost:5173   (teacher/research panel: add ?teacher or press Ctrl+Shift+T)
npm run build    # production build into dist/ (ignored by git)
```

G-Bot during `npm run dev`: `vite.config.js` serves `POST /api/ggzai`. Put `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL` in `.env.local`
(see `.env.example`; never commit it, never ask the owner to paste a key into chat). Without a key a **fake AI** answers, which
takes commands in 幫我改 mode, e.g. `set flying.speed 130; place treasure 30 10; rule` (魔塔: `monster bat 火蝙蝠; set hero.atk 15; floor`).

Node 22, Vite 8, Phaser 3.90, @tabler/icons (MIT), @supabase/supabase-js (cloud mode only). No image files. Optional backend
for the 作品平台 and Google sign-in: Supabase (`supabase/schema.sql`), set up by the owner — see `docs/PLATFORM_SETUP.md`. Deploy: GitHub Pages via `.github/workflows/deploy.yml`.

Repository: https://github.com/matt0820hk/GG-Sanbox (public). Live site: https://matt0820hk.github.io/GG-Sanbox/ — every push to
`main` rebuilds and redeploys it, so students see what is on `main`. When to commit and push: rule 12. The commit author
is set in this repository's local git config (GitHub no-reply address); do not change the global git config.

## Sandbox code map

| File | Responsibility |
|---|---|
| `src/config.js` | `DEFAULT_CONFIG` (every mechanic variable — single source of truth for keys); design load/save (`config` + `levels[1]` + `rules` + `version`; invalid rules are dropped on load). |
| `src/levels.js` | ASCII stage map (`DEFAULT_LEVELS[1]`), legend, parser, `setCell` / `countChar` / `findChar`, `SKELETON` (P start, D exit door: movable, never deletable). |
| `src/design/ops.js` | **Design operations — the only way to change a design** (place / paint / move / remove / setVariable / listRules / addRule / createRule / updateRule / add-set-removeCondition / add-set-removeEffect / removeRule / undo / validate / describe). Validates every change, logs it with a `source` ('student' / 'ai'), owns the undo stack (map + mechanics + rules). `beginGroup(id)` / `endGroup()` / `lastGroup()`: many changes = one undo step (one G-Bot turn, T-026). G-Bot's 幫我改 tools call this (T-015). |
| `src/rules/vocab.js` | **Rule-card vocabulary (D-030, v2 D-031)** — `CONDITIONS` (kind `moment` / `state`) and `EFFECTS` with their parameters and allowed values; rule = `{ match: 'all'|'any', if: [...], then: [...] }`; `defaultRule`, `condFor` / `effectFor`, `cleanRule`, `validateRule`, `ruleToText`, `ruleWarning`, `migrateRule` (v1 → v2). Add or remove vocabulary **only here**; the panel and the engine read it. |
| `src/rules/engine.js` | `RuleEngine`: runs the rule cards during play. `fire(moment, info)` from PlayScene hooks; `update()` makes the frame moments (reach / every / press) and fires rules whose state part turns true (rising edge, T-019). Applies effects (player changes via PlayScene `setPlayerLook` / `setPlayerSize` / `teleportPlayer` / `pmod`…), counters (分數／能量), logs `rule_fired`. Spawn cap 8, chain depth 3. Touch moments (「接觸」, D-046): `watchTouches` adds physics overlaps and fires on the step a mover starts touching; PlayScene must create the engine before its own colliders. |
| `src/ui/rulesPanel.js` | Right-hand rule-card drawer: 如果 list (grouped menu 發生的一刻 / 現在的狀態, 和／或 toggle) + 就 list, ＋ 加條件 / ＋ 加效果, on/off and once toggles, warning, plain-language preview. Calls `design/ops.js` only. |
| `src/state.js` | Shared state (design, editor UI state, run, telemetry). `startPlay(game, mode, gameMode)`, `startPlatformPlay(game, entry)`, `restartRun`, `backToEdit`, `switchTab`, `switchGameMode` are the only ways to switch scenes. Two designs: `state.design` (2D 平台) and `state.tower` (魔塔, D-035); `state.ui.gameMode` = which one the 設計室 shows (`currentGameMode()`, `editorKey()`); `run.gameMode` = which game is being played. `run.design` = the design being played (own, or a classmate's from the 作品平台). `commitVersion(gameMode)` bumps that design's version when it is played or published changed. |
| `src/telemetry.js` | Playtest event log (schema 5: `gameMode`, `lang`; 魔塔 events and `summarizeTower`, DESIGN_SPEC §8.6), **route recording** (`routeStart` / `sample` / `routeEnd`, one segment per life, T-016), per-session summary, localStorage, JSON export. **Research data — keep the schema stable.** |
| `src/route.js` | Route analysis: `routeSegments`, `findStops` (≥ 2 s within half a tile), `routeStats` (furthest column, highest row, stops). Pure functions, used by the summary and the result screen. |
| `src/textures.js` | **Pixel-art sprites as text pixel maps** (one char = one logical pixel, palette `PAL`, drawn 2×) + tiles. Animation frames are derived from the base maps (`FRAMES`) and registered as Phaser animations (`ANIMS`). `monsterSprite(scene, look, hex)`: a recoloured 魔塔 monster texture + animation, made on demand (T-024). Original art only. |
| `src/scenes/BootScene.js` | Generates textures, opens the editor (cloud mode: the sign-in scene first). |
| `src/scenes/EditScene.js` | In-game editor: stage view (zoomed camera between the HTML bars), animated sprites, mechanic previews, HTML world labels (`syncLabels`), **drag & drop** (toolbar → stage to place; stage object → toolbar to delete; document-level pointer events), click object → settings bubble, brush mode, self-test / peer-test buttons. All edits call `design/ops.js`. |
| `src/scenes/PlayScene.js` | The playable stage: player (walk / idle / jump animations), collisions, damage / death / respawn, treasures → key → exit door = stage clear, HTML HUD, play bar. Rule-card changes to the protagonist live in `pmod` (look, size in tiles, speed, jump, attack; reset on respawn). **Attack = left mouse button towards the crosshair** (`buildCrosshair` / `aimPoint` / `updateCrosshair`; melee slash and bullets aim at any angle; no J / X keys since 2026-12-08). **Attacks never pass through** (owner 2026-12-08): a bullet or a melee swing stops at the first thing it touches (`things()` — platforms, spikes, checkpoints, door; pickups (treasures, hearts) let attacks pass — enemies, the protagonist, the other side's bullets) and plays a hit burst (`hitFx`; cyan = protagonist, orange = enemy); what the attacker stands in when it attacks is ignored (`standingIn` → `b.skip`); `meleeSwing` sweeps outwards from the protagonist. Also exports `BG_COLOR`, `drawChamber()` (test-chamber backdrop + column ruler). |
| `src/enemies.js` | Flying / walking enemy behaviour (from `config.flying` / `config.walking`). |
| `src/scenes/EndScene.js` | Result screen (2D 平台 or 魔塔: `towerCard`, floor maps from `tower/towerMap.js`): HTML summary card + map (`ui/mapCanvas.js`) of the stage actually played with the route (one colour per life), stops, deaths, and a "播放路線" replay. Sessions without a route (before v0.7) show the death map only. |
| `src/compare.js` | Version comparison logic (T-017): `versionGroups` (finished runs of one designer by version), `diffDesigns` (what changed, one entry per "項", with cells), `versionStats`. Pure functions. |
| `src/ui/comparePanel.js` | "比較版本" panel opened from the editor top bar: two version selects, all / peer-only filter, change list (+ warning if more than one change), two maps with all runs and changed cells, stats with neutral differences. |
| `src/ui/mapCanvas.js` | **The one stage mini-map renderer** (T-018): `createMapCanvas`, `runData(session)`, `drawMap(canvas, { rows, scale, runs, tMax, highlight })`. Also `drawPin` and `feelSpotsOf` (D-045: where players pointed on the result map, drawn as pins here and in `tower/towerMap.js`). HTML canvas at 2× pixels. Used by the result screen and the version comparison. |
| `src/ui/overlay.js` | HTML layer over the canvas in **game pixels** (the current game size), CSS-scaled; `--inv` undoes the scale for labels. `h()`, `toast`, `modal`, `clientToGame()`, `gameToClient()`, `placeBubble()`. Elements are owned by a scene and cleared on its shutdown (the toast too). |
| `src/ui/shell.js` | The page (UI v2, D-042): slots (`mount`, `clearShell(owner, slots)`), layout detection (`layout()`, `orient()`, `isTouch()`, `onLayout()`, `setTouch()`), `setGameSize()` + `layoutGame()` (fits #game in #game-cell), bottom sheets (`openSheet`, `mountPanel`), G-Bot drawer / page (`setAiOpen`). |
| `src/ui/play.js` | Play screens: the HUD bar (`playBar`) and touch-control buttons (`padButton`, `guardTouches`: touches on the controls never reach the game). |
| `src/ui/predict.js` | Predictions (D-044): the box before a new version's first playtest (`askPrediction`, offers G-Bot's assumption), the per-version prediction and verdict in 「比較」 (`predictionView`). Data helpers in `src/predictions.js` (`cleanPredictions`, no imports). |
| `src/ui/bubbles.js` | `ROW_UI` (student-facing control per variable) and `BUBBLES` (rows per object, grouped in pill tabs: player = 生存 / 攻擊). |
| `src/ui/icons.js` | Tabler icon SVGs imported with `?raw`. |
| `src/ui/teacherPanel.js` | Hidden teacher/research panel: designer nickname (local mode only), export, clear data, reset design; 作品平台 mode, the account's nickname and role (cloud); teacher account: rename a nickname, export the whole platform; G-Bot: allow 幫我改 switch, 示範／撤架 select (`ai_scaffold`, D-039), export this computer's G-Bot log. |
| `src/platform/store.js` | **作品平台 data and sign-in (D-032, D-033, D-034, T-021, T-022)**: `platformMode()` ('cloud' when the build has `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY`, else 'local': no sign-in, no network). One platform, no classes; the nickname (`NICK_RE`) is the student's ID everywhere. Cloud: `@supabase/supabase-js` (dynamic import), `initAuth` / `signInWithGoogle` / `chooseNickname` / `renameNickname` (teacher) / `signOut` / `account` / `isTeacher`, `loadMyDesign` (cloud draft ↔ this browser). Both modes: `publishDesign`, `listDesigns` (plays, likes, comment counts), outbox (`queueSession`, `afterPlatformPlay`, `flushOutbox`), `setLike`, `addComment` / `listComments` / `deleteComment` / `setCommentHidden`, `fetchSessionsFor`, `exportPlatform` (incl. G-Bot `aiLog` / `aiUsage`). G-Bot: `aiEndpoint()` (dev server, or the cloud function with the student's token), `aiAvailable`, `queueAi` (outbox → `ai_log`), `getAppSetting` / `setAppSetting` (`app_settings`; local: this browser). Access rules live in `supabase/schema.sql` (row-level security). The only file that talks to Supabase. |
| `src/scenes/LoginScene.js` | Cloud mode only: Google sign-in → choose a nickname (first time) → load the student's design → 設計室. |
| `src/scenes/PlatformScene.js` | 作品平台 tab: my work (publish, see comments), everyone else's latest versions (thumbnail, plays, 試玩, 讚, 留言), one work's detail panel (comments「我玩到… / 我建議…」, teacher hide, delete own), sign out (cloud). |
| `src/ui/tabs.js` | The two top-left tabs 設計室 / 作品平台 (`switchTab` in state.js), the 設計室 mode switch 2D 平台｜魔塔 (`modeSwitch`), and `langSwitch()` 中文｜EN (placed under the game by main.js). |
| `src/i18n.js` | **Interface language (D-037, T-025)**: `t('中文', ...args)` → the English from `src/i18n/en.js` when English is on; `{0}` placeholders; `'中文|context'` keys; `currentLang`, `setLang` (saves designs via `onBeforeLangSwitch`, then reloads), `LANGS`. |
| `src/i18n/en.js` | English for every interface text, keyed by the Chinese. |
| `scripts/check-i18n.mjs` | `npm run check:i18n`: every `t('…')` has English; no local `t` hides the import; lists Chinese not in `t()` and unused entries. |
| `src/style.css` | Outer UI: **cyber brutalism** (D-041): black, 2px white frames, square corners, hard shadows, one signal colour (hazard yellow `--accent`), selected = inverted (`--sel`, `--sel-ink`), monospace readouts (`--mono`), hazard stripes (`--hazard`) only for warnings and delete zones; CSS variables at the top. The rules with no older counterpart are at the end of the file. |
| `src/main.js` | Phaser config (`pixelArt: true`), overlay, teacher toggle, keyboard focus guard, controls line under the game (follows the mode) with the 中文｜EN switch (off while playing), `window.__ggedu` debug handle (incl. `design` = ops, `tower` = 魔塔 ops). |
| `src/tower/design.js` | **魔塔 (D-035, T-023)**: map legend and limits (11×11, ≤ 10 floors, one P / X / M per tower, one `>` / `<` per floor), `DEFAULT_TOWER_CONFIG`, **monster kinds** (`config.monsters`, `MONSTER_POOL`, `LOOKS`, `MONSTER_COLORS`, `monsterOf` / `monsterChars` / `monsterName` / `nameOf` / `kindName`, `NAME_MAX`; D-036, T-024), the original 2-floor default tower, `normalizeTower` / `normalizeTowerConfig` (cleans any saved / cloud / published tower; old jelly / bat / golem / boss groups → kinds), load/save (`ggedu.tower`), `towerPayload`, `findAll` / `findInTower` / `setCell`, `canReach` (start → goal ignoring doors and monsters), and **`fight(hero, monster)`** — the one combat formula (editor preview, play labels and real fights). |
| `src/tower/ops.js` | **魔塔 design operations — the only way to change `state.tower`**: place / beginStroke + paint / move (across floors) / remove / addFloor / removeFloor / setVariable (`LIMITS`; `monsters.<ch>.<name|look|color|hp|atk|def>`) / addMonster / removeMonster / countOnMap / undo / validate (blocks play) / warnings (does not block: goal unreachable) / getLog / onChange / beginGroup / endGroup / lastGroup. |
| `src/tower/ui.js` | `TOWER_ROW_UI` (number steppers, goal and predict choices), `towerRowUi(key)` (monster name / look / colour rows), `TOWER_BUBBLES` (勇者: 勇者 / 寶物 / 通關), `monsterBubble(ch)` (數值 / 外型), `bubbleOf`, `fightText`. |
| `src/tower/towerMap.js` | Floor mini-maps on one canvas: `createTowerCanvas`, `towerRunData(session)` (segments per floor, stops, refused fights), `drawTower` (routes, stops, red × where the hero could not win, replay dot, changed cells). Used by the result screen and the tower comparison. |
| `src/tower/compare.js` | `towerFinished` (clear, or a classmate's quit), `diffTowers` (one 「項」 per number / object move-add-remove / one floor's walls / floors added-removed), `towerStats`. Pure functions. |
| `src/scenes/TowerEditScene.js` | 魔塔 editor (canvas = the floor only, 352×352; palette and side panel are HTML in the tools / side slots): left palette (objects; monsters with a gear each and ＋ 新怪物; drag to place, drag back to delete, brush), the current floor (drag to move, drop on a floor button = move to that floor, click → bubble, damage preview), right panel (floors, add / remove floor, 勇者 and 通關 cards, checks). All edits call `tower/ops.js`. |
| `src/scenes/TowerPlayScene.js` | 魔塔 play: grid movement (queued taps + held-key repeat), auto fights with a short animation, 打不過 refusal, doors and keys, items, stairs, exit / boss goal; HUD (tools slot), this floor's monsters (side slot), predicted HP loss on the map; touch D-pad (hold = repeat); telemetry. |
| `src/ui/towerComparePanel.js` | 魔塔 version comparison (same layout as `comparePanel.js`): changes, floor maps with all runs, stats, classmates' notes. |
| `src/ai/panel.js` | **G-Bot side panel (D-038)**, right of the game (`<aside id="ai">`): collapse, mode tabs 問我 / 幫我改, chat log, change list (click = highlight on the map via the `ai-highlight` game event; 復原這次改動), errors, stop button. `setScreen(key)` from main.js: talk in the editors (both modes) and on the result screen (問我 only), not while playing. |
| `src/ai/bot.js` | **G-Bot's body (D-047)**: `createBot()` → a 48 × 48 canvas pixel robot (32-bit look, D-048: each part shaded in five tones with its own outline) beside the chat with moods (idle, listen, wave, think, build, talk, happy, oops, sleep). The panel calls `rest` / `busy` / `react` / `listen`; drawn from rectangles, no image files; still under reduced motion. `botFace(size)`: the same robot's 16 × 16 head as an SVG string (D-049), used as `GG_FACE` in the top bar, tabs and panel. |
| `src/ai/client.js` | One G-Bot turn: history + design summary → the endpoint → tool calls run here (max 6 rounds, one undo group) → reply + change list. Conversations per game (`ggedu.ai.chat`), **research log** (`ggedu.ai` → cloud `ai_log`), undo tracking, teacher switch (`buildAllowed`, `refreshAiSettings`). |
| `src/ai/tools.js` | What G-Bot sees and can do: `context(game, mode)` (map, settings with allowed values, rules / monsters, last playtest; no nicknames) and `runTool(game, name, args)` (2D: place / erase / move / set_setting / add_rule / remove_rule / set_rule_on; 魔塔: place / erase / move / set_setting / add_monster / remove_monster / add_floor / remove_floor), all through the ops layers with `source: 'ai'`; `changesBetween` (uses `diffDesigns` / `diffTowers`). New mechanic variables and rule vocabulary reach G-Bot automatically (from `ROW_UI` / `vocab.js`). |
| `vite.config.js` | Relative `base` (GitHub Pages) and the G-Bot dev endpoint `POST /api/ggzai` (reads `AI_*` from `.env.local`). |

## Rules

1. **Curriculum first.** Do not add learning-flow features (gates, steps, AI chat) to the sandbox unless the course design asks
   for them and the owner agrees. (The owner asked for the G-Bot side panel on 2026-12-08, D-038.) The sandbox's job: fast mechanic changes, real playtests, evidence (course v2 §5, §12).
2. **UI text is Traditional Chinese (Hong Kong written style), with an English version (D-037).** Write every new interface
   text as `t('中文')` (import `t` from `src/i18n.js`; parameters `t('第 {0} 層', n)`) and add its English to `src/i18n/en.js`.
   Never name a local variable `t` in a file that uses `t()`. Run `npm run check:i18n` before committing. Do not translate what
   students write. Code, identifiers and comments are English. G-Bot replies in the interface language (Chinese: Traditional
   characters, Cantonese or written Chinese to match the student; prompts in `supabase/functions/_shared/ggzai.js`).
3. **No parameter panels for students.** Settings live in object bubbles (`ROW_UI` + `BUBBLES`, ≤ ~5 rows per tab) or the toolbar.
   Everything in the toolbar must be draggable onto the stage, and stage objects must be draggable back to delete (D-028).
   **Every design change goes through `src/design/ops.js`** (魔塔: `src/tower/ops.js`) — never write to `state.design` /
   `state.tower` from UI code.
4. **Adding a mechanic variable:** add it to `DEFAULT_CONFIG`, add a `ROW_UI` entry and put the key in a bubble tab, read it in
   the game, add an editor preview if it changes visible behaviour, document it in `docs/DESIGN_SPEC.md` §4.1, update the
   sandbox list in `agents/gg-zai.md` §2 (so G-Bot only suggests testable changes), and log it in `docs/DEVLOG.md`.
5. **Enemy settings apply to the whole type** (D-011).
6. **Telemetry is research data.** Additions OK; breaking changes need a `session.schema` bump + `docs/DESIGN_SPEC.md` §5 + `docs/DECISIONS.md`.
7. **Visual style (D-025/026/027/042):** pixel art for the game canvas ("test chamber", not cute); the HTML UI is the cyber-brutalist "DEV BUILD" of D-042 (`docs/UI_SPEC.md`; replaced D-041). Owner's palette: base `#2c3540` ~70%, secondary `#dce7f0` ~25%, accent `#ffd21f` ~5% (main action, selected, focus; text on it is always ink); red only for hearts and death marks. Use the CSS variables and the page slots of `src/ui/shell.js` (rail, mode, hud, tools, side, controls, dock, over, cover, page, strip, sheet, modal, toast); the canvas holds only the game. Three layouts (`body[data-layout]` desktop / tablet / phone, `data-orient`, `body.touch`): every screen must work in all of them — rebuild bars in `onLayout()`, use `mountPanel()` / `openSheet()` for panels (bottom sheets on the phone), and test at 1280×800, 1180×820, 820×1180, 390×844 and 844×390 (`__ggedu.shell.setTouch(true)` shows the touch controls in a desktop browser). Phases A, B, C are built (`docs/UI_SPEC.md` §9.1–9.2); real-device tests are still open.
   Every character and item must animate (add frames to `FRAMES` + an entry in `ANIMS`).
   **All readable text is HTML** in the overlay (crisp, sans-serif) — not canvas text, not a pixel font.
   Keep sprites as pixel maps in `textures.js`; keep colours in `PAL` / CSS variables. Original art and names only.
8. **Privacy / ethics:** students appear by a self-chosen nickname only (no real names; a teacher account can rename) — in the
   UI, on the platform and in exports (D-034). The only network code is `src/platform/store.js`, and it is off unless the build
   has the Supabase variables (D-032, D-033). Cloud mode uses Google sign-in; the e-mail stays in Supabase Auth and must never be
   shown in the app or copied into GGEdu's tables or exports. One open platform: everyone signed in with a nickname sees all
   works; nothing without signing in. The owner set up Supabase (project GG-Sanbox, Singapore) for **testing with the teacher's
   and test accounts only** (2026-11-29/30). The owner connected the live site to Supabase on 2026-12-05 (repository variables
   set), so anyone with a Google account can sign in there; students may use it only after ethics approval covers it, and the
   site link is not given to students before then. Google's "Testing" status did **not** block
   accounts outside the test-user list in practice, so do not rely on it. **G-Bot (D-038)** sends the student's message, recent
   turns and a design summary to the AI provider — never nicknames, e-mails or other personal data; every turn is logged as
   research data (`ai_log`). The AI key lives only in `.env.local` or Supabase secrets, set by the owner — never in browser code,
   the repository or chat. Add no other network calls that send student data.
9. Fixed stage requirements (**2D 平台 mode only**; the 魔塔 mode has none, only playability checks — D-035): single level;
   exactly 8 treasures → key → exit door; one flying + one walking enemy type.
10. Do not add dependencies without recording why in `docs/DECISIONS.md`.
11. **Rule cards are an extension (D-030, v2 D-031)**, not part of the 6-hour core. Changing the vocabulary: edit `src/rules/vocab.js`
    (and the engine if it is a new condition/effect), then update `docs/DESIGN_SPEC.md` §4.3 and the rule-card line in `agents/gg-zai.md` §2.
    Menus only (no typed code); every option must be something a student can see happen in a playtest; never bypass the fixed
    stage requirements (rule 9). The owner wants room for student creativity — prefer general building blocks over one-off options.
12. **Publishing the site (owner, 2026-11-29).** Every push to `main` updates the live site students use. After each finished piece
    of work, once `npm run build` succeeds, the tests pass and DEVLOG is written, commit and push to `main` without asking. Say so in
    your report, with the commit id. **Ask the owner first instead** if any of these applies:
    - the build or tests fail, or something is left half-done;
    - the change would lose or break students' saved designs or data;
    - it is during a class or data-collection period, because the tool must stay the same for the research;
    - the change touches the Supabase variables (rule 8).
    If a deploy run fails, the site keeps its last good version: fix forward or `git revert`. Never force-push.

## Logging rules (mandatory for every work session)

Append to `docs/DEVLOG.md` (newest on top, template at the top): what changed (files), why, how you tested, known issues,
next step. Update `docs/ROADMAP.md` checkboxes. Record decisions with reasons in `docs/DECISIONS.md`.

## Testing

1. `npm run build` succeeds.
2. `npm run dev`, browser console has no errors (errors logged during hot reloads mid-edit are stale).
3. Smoke script in the browser console. **Use the functions on `window.__ggedu`; never `import('/src/...')` in tests**
   (after a Vite hot reload that returns a second module instance with a different `state`).

```js
const { game, state, startPlay } = window.__ggedu;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
startPlay(game, 'self'); await sleep(600);
const s = game.scene.getScene('Play'); s.invulnUntil = Infinity;
for (const t of s.treasures.getChildren()) { s.player.body.reset(t.x, t.y); await sleep(150); }
s.player.body.reset(s.door.x, s.door.y + 10); await sleep(1500);
console.log(state.telemetry.session.summary); // expect outcome 'clear', maxTreasures 8
```

4. Editor: drag a toolbar item onto the stage; drag a stage object onto the toolbar (deleted); click the protagonist (both tabs),
   a flying enemy, a walking enemy; brush-paint ground then Ctrl+Z (one step); peer test rejects the designer's own ID, no restart.
5. Operations layer: `window.__ggedu.design.setVariable('player.maxHp', 9)` must fail; `design.describe()` returns a summary.

6. 魔塔 (switch to 魔塔 at the top of the 設計室). Walk the default tower with the hero's `step` (bypasses the keyboard) — expect
   the jelly fight to cost 50 HP, the golem to be refused (打不過, 2970 HP), and a clear at the exit:

```js
const { game, state, startPlay } = window.__ggedu;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
startPlay(game, 'self', 'tower'); await sleep(600);
const s = game.scene.getScene('TowerPlay');
const D = { R: [1, 0], L: [-1, 0], U: [0, -1], D: [0, 1] };
const idle = async () => { while (s.busy && !s.ended) await sleep(30); }; // busy stays true after the end
const walk = async (seq) => { for (const c of seq) { await idle(); s.step(...D[c]); await sleep(40); await idle(); } };
await walk('RRDDRRRUURRRRDDLLDDDDRRRDD');               // 1F → 2F
await walk('UUUULLUURRUULLLLDLDDDDRLLRRUULLUUULLU');  // golem refused, yellow door locked, blue key + door, exit
await sleep(800); console.log(state.telemetry.session.summary); // outcome 'clear', fights 1, refused 1, doors 2
```

   A hidden browser tab runs at about 1 frame per second; the walk still works, only slower.

7. G-Bot (fake AI, no key in `.env.local`): in the 設計室 choose 幫我改 and send `set flying.speed 130; place treasure 30 10; rule`
   — expect a change list, yellow highlights, and 復原這次改動 restoring everything in one step; the editor's 復原 also marks the turn
   已復原. While playing, the input is disabled. Teacher panel: turning 幫我改 off disables the tab.

Afterwards clear test data: `['ggedu.sessions','ggedu.design','ggedu.tower','ggedu.ui','ggedu.ai','ggedu.ai.chat','ggedu.settings'].forEach(k => localStorage.removeItem(k))` and reload.
