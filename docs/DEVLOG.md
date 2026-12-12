# 開發日誌（DEVLOG）

最新的記錄放在最上面。每次工作完結都要新增一條，格式如下：

```
## YYYY-MM-DD — <agent 名稱>：<一句話標題>
- 做了甚麼（列出改動的檔案）
- 為甚麼
- 怎樣測試
- 已知問題
- 下一步
```

---

## 2026-12-13 — Claude：雲端重新部署 G-Bot（ggzai 第 6 版）

**做了甚麼**
- 擁有人：「Redeploy ggzai」。執行 `npx supabase functions deploy ggzai --project-ref jcwwtuatkohoxcyhutig --no-verify-jwt --yes`（上載 `supabase/functions/ggzai/index.ts`、`_shared/ggzai.js`；沒有 Docker 也可以）。
- 網上版 G-Bot 因此有：D-046「幫我改」可以放紅／藍／黃反應物、【介面】的反應物和「接觸」；D-050「問我」教練式回覆。不用改資料庫或 secrets。

**怎樣測試**
- `supabase functions list`：`ggzai` ACTIVE、第 6 版、`verify_jwt: false`。
- 未登入的 POST 回覆 401（函數在運作，仍然拒絕未登入的人）。

**已知問題**
- 未用登入帳戶在網上版問過 G-Bot（Google 登入只可以在擁有人的 Chrome），所以網上回覆未確認（ROADMAP）。CLI 提示 `--project-ref` 將來會改為 `--remote`（現在仍可用）。

---

## 2026-12-13 — Claude：「問我」改為教練（D-050）

**做了甚麼**
- 擁有人試用：「問我」只會問、叫人二選一，沒有建設性；要引導思考、主動講可以幫甚麼、可以教學生自己改。
- `supabase/functions/_shared/ggzai.js`：重寫 `ASK`（7 條，見 DECISIONS D-050）；【介面】加反應物、「接觸（碰到）」、「和／或」在第二個條件才出現；假 AI 的「問我」回覆改為示範新做法。
- `src/ai/panel.js`：模式說明和開場白；`en.js` 兩句英文。
- DESIGN_SPEC §10、DECISIONS D-050、ROADMAP、`agents/gg-zai.md`（表、說明、測試 1、15、16）。

**怎樣測試**（本機開發伺服器，真 DeepSeek，中文介面）
- 「我想第一段難啲」→「想試地面怪見人就衝」：先講第一段現在有甚麼、提兩個做法和效果；學生揀了 → 教他點地面怪、在「移動」揀「見人就衝」、即刻自己試、一次只改一項。
- 「點樣令主角踩到紅色反應物就彈起？」→ 一步步教規則卡（新增 → 接觸（碰到）→ 效果）。
- 「同學試玩完話太難」→「我諗係尖刺太多」→「佢死咗3次都係喺出口前面嗰組尖刺」：先請學生推斷，補充另一個可能和看甚麼分辨，有證據後才給兩個做法、請他揀和講預測。
- 「我唔知可以整咩」：講地圖現況（未用規則卡）和可以試的方向；「加寶物做小目標」→ 說明已有 8 個，只可以搬位。
- 改了三次指令（見 `agents/gg-zai.md` 2026-12-13 註）。最後一輪：沒有座標，多數回覆 0–1 個問號。
- `npm run build`、`npm run check:i18n` 通過；測試後還原本機資料。
- **未做**：魔塔未測。（雲端已在下一條部署。）

---

## 2026-12-13 — Claude：G-Bot 小頭像統一成新款（D-049）

**做了甚麼**
- `src/ai/bot.js`：`botFace(size)`，16 × 16 手放像素頭像（同公仔的顏色和光向），輸出 SVG。
- `src/ai/panel.js`：`GG_FACE` 改用 `botFace`，刪去舊的平塗頭像；面板頂部和收起窄條 32px。`src/main.js`：iPad 頂欄按鈕和手機分頁 32px。`style.css`：手機分頁的頭像負邊距。
- UI_SPEC §4.1、DECISIONS D-049、ROADMAP、AGENTS。

**怎樣測試**（本機）
- 放大看（320px）和實際大小（32px），淺色和深色底；第一版眼有白色反光，看起來像皺眉，改為深色眼加藍色。
- 四個位置：電腦面板頂部、收起窄條（1280×800）；iPad 頂欄按鈕（1024×768）；手機分頁（375×812），三個分頁文字同一高度。
- `npm run build` 通過；測試後還原本機資料。

---

## 2026-12-13 — Claude：G-Bot 公仔 32-bit 風格（D-048）

**做了甚麼**
- 擁有人：「角色可以係32bit。」
- `src/ai/bot.js` 重寫畫圖部分：48 × 48；形狀（圓角方、橢圓、粗線、字形）組成部分，每部分自動描邊和五級明暗（左上光）；頭、天線、鎚仔有高光；眼有反光和藍色眼珠；耳有黃燈；肚有小屏幕和燈。動作、觸發、API 不變。
- `style.css`：矮畫面時 72px（1.5 倍）。UI_SPEC §4.1、DECISIONS D-048、ROADMAP、AGENTS。

**怎樣測試**（本機）
- 逐格看九種動作（放大圖），修正：「Zzz」加描邊後看不清，改為無描邊深灰；鎚仔敲下時不出畫布；跳起時天線不出畫布。
- 面板：問我（假回應）平時 → 聽 → 想；電腦 1280×800（96px）、1366×650（72px）、手機 375×812（96px）。
- `npm run build` 通過；測試後還原本機資料。

---

## 2026-12-13 — Claude：G-Bot 公仔（D-047）

**做了甚麼**
- 擁有人想 G-Bot 有一隻可愛像素公仔在旁邊，好像在傾談、做動作。
- 新 `src/ai/bot.js`：原創像素小機械人（32 × 32，canvas 方格），九種動作：平時、聽、揮手、想、改、講、開心、出錯、瞓覺。只在看得見時畫；「減少動態效果」時不動。
- `src/ai/panel.js`：模式說明變成公仔旁邊的對話泡泡；泡泡講等待狀態、「改好了！記得自己試玩……」、不能傾談的原因。打字、傳送、回覆、改動、出錯、開面板、新對話、換模式、由試玩回來，都觸發動作。對話記錄的等待行只留三點。
- `style.css`：`.ai-stage`、`.gg-bot`、`.ai-say`（像素尾巴）；畫面矮過 720px 時公仔 64px。英文一句。
- UI_SPEC §4.1、DECISIONS D-047、ROADMAP、AGENTS。

**怎樣測試**（本機；AI 回覆用頁面內的假回應，沒有呼叫真 AI）
- 逐格看九種動作（放大圖）。
- 問我：平時 → 打字時「聽」→ 等待「想」（泡泡「G-Bot 在想…」）→ 回覆「講」→ 平時。
- 幫我改（假回應先放一個黃色反應物）：「改」→ 泡泡「G-Bot 在改…（1 步）」→「開心」，泡泡「改好了！……」。
- 出錯（假 502）：「出錯」，之後回到平時。
- 試玩時「瞓覺」，泡泡「試玩中：玩完再和 G-Bot 傾談。」；回設計室「揮手」再平時。
- 減少動態效果：同一動作不同時間畫出同一格。
- 電腦 1280×800、iPad 1024×768 抽屜、手機 375×812 整頁：公仔 96px，泡泡不重疊。
- `npm run build`、`npm run check:i18n` 通過；測試後還原本機資料（本機模式，沒有上傳）。

**已知問題**
- 未在真 iPad、真手機看過；動作的樣子由擁有人決定要不要改。

---

## 2026-12-12 — Claude：反應物、規則卡「接觸」條件；新規則卡只有一個條件（D-046）

**做了甚麼**
- 擁有人要一個「反應物」（機關）和規則卡條件「接觸」；新卡不要預設有「和」。擁有人揀：分顏色、任何物件碰任何物件、碰過留在原位、改地圖效果遲些。
- `src/textures.js`：反應物圖像（圓按鈕，按下時樣子），紅／藍／黃。`src/levels.js` 說明、`src/design/ops.js`（`R` `B` `Y` 可放置、名稱、設計摘要）、`src/compare.js`（比較版本算一項）、`src/ui/mapCanvas.js`（小地圖）。
- `src/scenes/EditScene.js`：工具列加一個「反應物」，右上角圓點換顏色（`switchTool`）；數字鍵只給原本十個工具（`HOTKEYS`）；手機的畫筆卡寫出顏色。`style.css`：工具列 11 格。
- `src/scenes/PlayScene.js`：建立反應物（不是實心、攻擊穿過），有人站着時按下去；規則引擎改在 `buildColliders` 之前建立。
- `src/rules/vocab.js`：條件「接觸（碰到）」（`touch`：`who`、`what`）；`defaultRule` 只有一個條件。`src/rules/engine.js`：`watchTouches`（每個「接觸」一個 physics overlap，每個 physics step 比較，開始碰到就觸發）。
- G-Bot：`src/ai/tools.js` 地圖說明和 `place` 加三種反應物；`supabase/functions/_shared/ggzai.js` `place` 的 `kind` 加 `red_switch` 等。
- 英文；DESIGN_SPEC §3、§4.1、§4.3；DECISIONS D-046；ROADMAP；AGENTS；`agents/gg-zai.md`。

**怎樣測試**（本機，1280×800 和手機 375×812）
- 工具列：電腦版一行 11 格；按圓點紅 → 藍；手機的畫筆卡「藍色反應物」。
- 規則卡：「新增規則卡」只有一個條件、沒有「和」；改成「如果〔接觸（碰到）〕〔主角〕碰到〔紅色反應物〕」，句子「如果主角接觸紅色反應物，就……」。
- 試玩（三張卡）：主角碰紅色 → 提示；地面怪碰藍色 → 震動；主角碰寶物 → 分數 +1（同一步拾起寶物也算到）；按鈕有按下的樣子。站在紅色上 60 格畫面只觸發一次；離開再回來再觸發；第二次試玩也正常。
- G-Bot「幫我改」（DeepSeek，本機）：「喺第 25 格地面加一個黃色反應物，主角踩到就彈起」→ 放了黃色反應物、加了「如果主角接觸黃色反應物，就主角彈起（中）」；試玩時主角走過彈高 78 像素。第一次呼叫 DeepSeek 失敗（「fetch failed」，網絡），再試成功。
- `npm run build`、`npm run check:i18n` 通過；測試後還原本機資料。

**測試時發現並修正**
- 第一版在場景關閉時讀 `s.physics.world`，那時 Phaser 已把它設為 null，出錯令試玩畫面的其他關閉步驟沒有執行，試玩的 HUD 留在設計畫面（手機最明顯）。改為記住 world 本身。

**已知問題**
- 網上版要重新部署 `ggzai`，G-Bot 才可以放反應物（ROADMAP）。
- 未在真手機、真 iPad 測試（瀏覽器模擬：iPad 橫放兩欄 6 行、直放一行 11 格，都放得下）。

**下一步**
- 擁有人：改地圖的效果（令反應物可以開路、開門）何時做。

---

## 2026-12-12 — Claude：雲端重新部署 G-Bot（ggzai）

**做了甚麼**
- 擁有人：「Redeploy ggzai」。執行 `npx supabase functions deploy ggzai --project-ref jcwwtuatkohoxcyhutig --no-verify-jwt --yes`（上載 `supabase/functions/ggzai/index.ts`、`_shared/ggzai.js`）。
- 網上版 G-Bot 因此有：D-039 的示範／撤架和「只改一項」、D-043 的新名字、D-045「問我」第 7 條。不用改資料庫（老師的示範／撤架設定存在原有的 `app_settings`）。

**怎樣測試**
- `supabase functions list`：`ggzai` ACTIVE、第 5 版、`verify_jwt: false`。
- 未登入的 POST 回覆 401 `{"error":"not_signed_in"}`（函數在運作，仍然拒絕未登入的人）。

**已知問題**
- 未用登入的帳戶在網上版問過 G-Bot（Google 登入只可以在擁有人的 Chrome），所以未確認網上的回覆用了新指令（ROADMAP）。

**下一步**
- 擁有人用老師帳戶登入網站，在「問我」講一句玩家的感受（例如「同學話太難」），看 G-Bot 是否只問問題；教師面板試示範／撤架。

---

## 2026-12-12 — Claude：由感受推斷機制：地圖點「哪裏」＋ G-Bot 追問（D-045）

**做了甚麼**
- 擁有人提出：玩家多數講不出是哪個機制令他有這個感受，學生要自己推斷原因（批判思考）。Claude 提出四個做法，擁有人揀 1（地圖點）和 2（G-Bot）。
- `src/scenes/EndScene.js`：答了「玩起來覺得」之後出「哪裏最難？／哪裏最好玩？／哪裏太容易？在下面的地圖點一下……」，點地圖標最多 3 處（再點取消；第 4 處取代最早的；改答另一個感受會清空），存入本機和等上載的 session（`saveRun`、`tapMap`）；圖例加「玩家點的地方」；手機版結果地圖改用原本大小、左右捲動（`mapBox`）。
- `src/ui/mapCanvas.js`：`drawPin`、`feelSpotsOf`、`FEEL_SPOTS_MAX`；`runData` 加 `spots`。`src/tower/towerMap.js`：`towerRunData` 加 `spots`，畫在樓層圖上。兩個比較面板因此也畫出來，圖例加「玩家點的地方」。
- `supabase/functions/_shared/ggzai.js`：「問我」第 7 條（機制／第二個可能／證據，不說原因）。`src/ai/tools.js`：最近一次試玩的摘要加玩家的感受和點的地方。
- 樣式、英文；DESIGN_SPEC §1.2、§1.4、§5、§8.5；DECISIONS D-045；ROADMAP；AGENTS；`agents/gg-zai.md`（第 7 條、測試第 15 項）。

**怎樣測試**（本機，開發伺服器）
- 電腦 1280×800，2D：自己試 → 結果畫面未答感受時沒有提示 → 「太難」→ 點 (22,13)、(40,10) 存入 → 點 (41,11) 取消了 (40,10) → 再點 3 處，只留最新 3 處；同學試玩：「太易」點 1 處 → 改「太難」清空 → 再點 2 處；「比較」兩版都畫出倒三角形（版本顏色），圖例有「玩家點的地方」。
- 魔塔：「剛好」→ 點 1F、2F 各一處，存入 `{floor, col, row}`，樓層圖上看到。
- 手機 375×812：2D 結果地圖 795 寬、左右捲動，捲動後點的格正確；魔塔也正確；頁面沒有橫向溢出。
- G-Bot 摘要：兩種遊戲都有「The player said it felt too hard and pointed at …; they did not say why.」。「問我」真 AI 兩輪（見 `agents/gg-zai.md` 第 15 項）：只問問題、用試玩數據。
- `npm run build` 通過；`npm run check:i18n` 沒有缺英文。測試後還原本機資料。

**已知問題**
- 網上版 G-Bot 要重新部署 `ggzai` 才有第 7 條；雲端上載 `feelSpots` 未測（和 D-044 一樣，未用真 Supabase 測）。
- 用瀏覽器的合成點擊測試；真手機用手指點地圖未測。
- G-Bot 有一次把「停在起點附近」講成「死喺起點附近」（測試用的假試玩）。

**下一步**
- 擁有人：課程 v2 審閱時決定 D-045 的 3（判斷預測時寫證據）和 4（工作紙、評分準則）。

---

## 2026-12-12 — Claude：預測卡和「玩起來覺得」（D-044）

**做了甚麼**
- 擁有人問可以收集到多少遊玩數據；Claude 列出現況、限制和 A–E 五個做法，擁有人揀 A（預測）和 B（玩起來覺得）。
- 新 `src/ui/predict.js`、`src/predictions.js`：新版本第一次試玩（自己試或同學試玩）前的預測框（可略過；上一次試玩後 G-Bot 寫過「要驗證的假設」就可以一按填入；較早版本的預測未判斷就先問）；「比較」每個版本的預測和「一樣／部分一樣／不一樣」。
- `src/config.js`、`src/tower/design.js`：設計保留 `predictions`（不屬於設計快照，寫預測不會令版本 +1）。
- `src/state.js`、`src/telemetry.js`：設計者自己的遊戲，每次試玩把整份 `predictions` 複製入 session；`updateSession`。
- `src/scenes/EndScene.js`：每個結果畫面問「玩起來覺得：太難／剛好／太易」（同學試玩時加暱稱）；自己試時顯示這一版的預測。
- `src/platform/store.js`、`src/main.js`、兩個 PlayScene：有結果畫面的試玩，雲端上載等到離開結果畫面（`queueSession({ hold })`、`updateQueuedSession`、`releaseSession`），因為雲端的 session 送出後不可以改。
- `src/compare.js`、`src/tower/compare.js`、兩個比較面板：統計加「玩起來覺得」；版本標籤下面顯示預測和判斷；只有一個版本時也顯示。
- `src/scenes/EditScene.js`、`TowerEditScene.js`：「自己試」「同學試玩」先經預測框；同學試玩的暱稱框搬到 `askTester()`。
- 樣式、英文；DESIGN_SPEC §1.2、§1.4、§5、§8.5；DECISIONS D-044；ROADMAP；AGENTS 檔案表。

**怎樣測試**
- 電腦（1280×800）：2D 改設計 → 自己試 → 預測框（有「用 G-Bot 的假設」）→ 用 G-Bot 的假設 → 試玩 → 結果畫面有預測和「玩起來覺得」，按「太難」存入 session；再改 → 同學試玩 → 預測框先問第 1 版（按「部分一樣」）→ 寫第 2 版預測 → 同學暱稱 → 結果畫面寫「跳跳虎，你玩起來覺得」、沒有預測 → 「剛好」；第 2 版的 session 帶着第 1 版的判斷；「比較」兩版都有預測、判斷和「玩起來覺得」，按「不一樣」存入設計。
- 魔塔：自己試 → 預測框（魔塔例子）→ 略過 → 結果畫面只有「玩起來覺得」；「比較」只有一版時顯示「第 2 版沒有寫預測」；同一版再試不會再問。
- 手機（375×812）：預測框和結果畫面版面正常；觸控時不自動彈出鍵盤。
- `npm run build`、`npm run check:i18n`。測試後還原本機資料。

**已知問題**
- 雲端（等離開結果畫面才上載）未在真的 Supabase 測試。
- 最後一個版本的判斷要到下一次試玩才會複製入 session（雲端匯出）。

---

## 2026-12-12 — Claude：GG 仔改名為 G-Bot（D-043）

**做了甚麼**
- 擁有人：「GG 仔要改名，叫G-Bot。」
- 介面上顯示的名字全部改為 G-Bot（`src/ai/panel.js`、`src/main.js` 的按鈕和手機分頁、`src/ui/teacherPanel.js`、`src/ai/client.js`、`index.html`），連 `src/i18n/en.js` 的中文鍵和英文；AI 系統指令（`supabase/functions/_shared/ggzai.js`）改為「你是「G-Bot」」；程式註解和現行文件（AGENTS、README、UI_SPEC、DESIGN_SPEC、PLATFORM_SETUP、ROADMAP、`agents/gg-zai.md`、課程 v2、`design/ui-v2/index.html`、`.env.example`、`supabase/schema.sql` 註解）一併改。
- 內部名稱不改（`ggzai`、`ggedu.ai*`、`ai_log`、`GG_FACE`、`agents/gg-zai.md` 檔名）；舊 DEVLOG／DECISIONS 記錄保留原名。
- ROADMAP：擁有人在真手機試過，暫時未見問題。

**怎樣測試**
- `npm run build`、`npm run check:i18n`（沒有缺英文）；瀏覽器手機版：對話頁標題、底部分頁、提示和註腳都顯示 G-Bot，畫面上沒有「GG 仔」。

**已知問題**
- 網上版要重新部署 `ggzai` 才會自稱 G-Bot（ROADMAP）。

---

## 2026-12-12 — Claude：手機／平板上拖動地圖上的物件（修正）和手機的操作提示

**做了甚麼**
- 擁有人回報：「手機版而家係唔知點去拖動東西」。
- 原因：觸控螢幕上 Phaser 給的事件是 TouchEvent，沒有 `clientX`；兩個設計室的 `beginObjectDrag` 用它做起點，距離變成 NaN，拖動永遠不會開始，只當成「點一下」。用滑鼠和瀏覽器模擬（送滑鼠事件）看不到這個問題。
- `src/ui/overlay.js`：新 `pointerClient(p)`（觸控時用該指頭的 Touch）；`EditScene.js`、`TowerEditScene.js` 改用它。
- `src/scenes/EditScene.js`：拖動工具或物件時，手指（或滑鼠）停在遊戲畫面邊緣 0.25 秒以上，畫面會向那邊移動（`edgePan`），手機上可以把東西拖到畫面以外的位置。手機情境卡：沒有選東西時寫明「放置：把工具向上拖到畫面，或點工具再點畫面」「移動：按住物件拖動・拖回工具列＝刪除」；選了畫筆時顯示畫筆、「點畫面＝放置・拖過＝連續放」和「完成」（回到選取）。
- `src/scenes/TowerEditScene.js`：手機在物件列下面加一行同樣的提示（物件列本身的提示在手機收起）。
- `src/style.css`：提示樣式；手機模式字列在窄手機（375px）會換行，不再闊過螢幕（之前令整頁向左移了 13px）。
- `src/i18n/en.js`：新提示的英文。

**怎樣測試**
- 用和真手指一樣的事件次序（pointer＋touch 事件）：2D 拖起點 2 格、停在右邊緣（畫面移動，起點去到 x 12）、把補血由工具列向上拖到畫面、再拖回工具列刪除、點工具再點畫面、「完成」；魔塔拖勇者 1 格。修正前同一測試拖不動。
- 電腦滑鼠拖動照常（魔塔勇者 2,1 → 1,1）。`npm run build`、`npm run check:i18n`。測試後還原本機資料。

**已知問題**
- 仍未在真手機和 iPad 測試。

---

## 2026-12-12 — Claude：外層介面 v2 階段 B（iPad）、C（手機）和 §7 三項小功能（D-042，發佈）

**做了甚麼**
- 擁有人決定：「§7 3項都做。iPad 與手機版本都要完成」。
- `index.html`：工作區加格位 `#mode-row`、`#tools`、`#game-cell`、`#side`、`#controls`、`#cover`；頁面加 `#tabbar`（手機分頁）、`#scrim`、`#sheet-host`；`viewport-fit=cover`。
- `src/ui/shell.js`（重寫）：版面偵測（phone／tablet／desktop、直放／打橫、觸控）、`onLayout`、`setGameSize`、`layoutGame`（列改變後再算）、底部表單、GG 仔抽屜／整頁。
- `src/ui/play.js`（新）：試玩 HUD 列、觸控掣按鈕。
- `src/scenes/PlayScene.js`：◀ ▶ 跳、點遊戲畫面攻擊（第一次有 TAP 提示）、規則卡按鍵 ↓／Q／K（只在規則卡聽那個鍵時出現）；HUD 列改為 ✕／↻／數值／PLAY／貼紙。
- `src/scenes/TowerPlayScene.js`：畫布只畫地圖（352×352），資料欄搬到 HTML；方向十字（按住連走）。
- `src/scenes/EditScene.js`：數字鍵 1–0、游標讀數、各版面的工具列／動作列；手機：預設 1 格約 48px、兩指縮放、一指移動、小地圖、情境卡、底部表單；Ctrl＋滾輪縮放。
- `src/scenes/TowerEditScene.js`：畫布只畫地圖，物件欄和側欄改為 HTML；數字鍵、讀數；手機底部表單。
- `src/ui/rulesPanel.js`、`comparePanel.js`、`towerComparePanel.js`：改為不縮放的 HTML（手機用底部表單）。
- `src/ui/tabs.js`：「已儲存」狀態、遊戲框讀數；`src/state.js`：儲存狀態；`src/telemetry.js`：`layout`、`input` 欄位。
- `src/main.js`：手機分頁、平板 GG 仔按鈕、4 個觸控指標、`__ggedu.shell`；`src/ai/panel.js`：抽屜／整頁、遊戲和版本小牌；`src/scenes/PlatformScene.js`：手機語言切換。
- `src/ui/icons.js`：加 chevron-right、caret 四個方向；`src/i18n/en.js`：新字串的英文。
- `src/style.css`：工作區格線改寫；平板、手機、觸控掣、底部表單、分頁的樣式。
- 文件：`UI_SPEC.md` §7、§9.2、§10；`DESIGN_SPEC.md` §5（`layout`、`input`）；`DECISIONS.md` D-042；`ROADMAP.md`；`AGENTS.md`（規則 7、檔案表）。

**為甚麼**
- 研究會在 iPad 和手機上用；舊介面在小螢幕字太小，沒有觸控掣。`input`／`layout` 讓分析時分得出用甚麼裝置和輸入。

**怎樣測試**
- `npm run build`、`npm run check:i18n`（沒有缺英文；「GG 仔」兩處是名稱，不用翻譯）。
- 瀏覽器模擬：1280×800、1440×900、1180×820、1024×768、820×1180、390×844、844×390；AGENTS 測試 3（STAGE CLEAR、8 寶物）、4（拖放放置、拖回刪除）、6（TOWER CLEAR：戰鬥 1、打不過 1、門 2）。
- 合成觸控事件：◀ ▶ 跳（記錄 `input: 'touch'`、`layout: 'tablet'`）、方向十字按住連走、兩指縮放（×4.0 → ×1.2）、一指移動畫面、點選物件 → 情境卡 → 設定（底部表單）、規則卡和比較版本底部表單、手機分頁、GG 仔抽屜和整頁。
- 測試後還原本機資料。

**已知問題**
- 沒有真機測試（iPad Safari、iPhone Safari、Android Chrome）：拖放、長按、捲動和縮放的手感要在真機確認。
- 手機直放的 2D 遊戲畫面約 205px 高（保持 960:544）。
- 平板直放的 2D 設計室，遊戲畫面上面有空位（關卡只有 17 行）。

**下一步**
- 擁有人或老師用真 iPad 和手機做 `UI_SPEC.md` §9 的測試，回報不順手的地方。

---

## 2026-12-12 — Claude：外層介面 v2 階段 A（電腦版）實作（D-042，發佈）

**做了甚麼**
- 擁有人決定：「手機上可完整編輯」；批准下載一隻 SIL OFL 窄身字型。
- 字型：`src/assets/fonts/BarlowCondensed-Bold.ttf`（Barlow Condensed Bold，SIL OFL 1.1，由 google/fonts 下載）和授權全文 `OFL-BarlowCondensed.txt`。`src/style.css` 用 `@font-face` 載入。不是 npm 套件。
- `index.html`：頁面格線——頂欄、教師面板、模式字欄、工作區（HUD／遊戲／動作列，或整頁內容）、GG 仔、狀態列；對話框和提示有自己的位置。
- `src/ui/shell.js`（新）：`mount`／`clearShell`（跟 `clearOverlay` 一樣用擁有者清走）、`setScreen`（模式字 BUILD／PLAY／REPORT／GAMES／LOGIN、畫面名、沒有遊戲的畫面）、`layoutGame`（遊戲畫面保持 960:544，盡量大）。
- `src/ui/overlay.js`：設定 `--s`／`--inv`；`modal` 放到 `#modal-host`，`toast` 放到 `#toast-host`；新 `overlayScale()`。
- `src/main.js`：每個場景設定模式字和操作提示（狀態列右邊）。
- `src/scenes/EditScene.js`：分頁和遊戲類型在頂欄；工具格和動作列在畫面下面（拖回工具格刪除照舊）；版本在狀態列；鏡頭用整個 960×544（拿走 `BAR_TOP`）；選中格用點綴色；泡泡用縮放後大小定位。
- `src/scenes/TowerEditScene.js`：分頁在頂欄，動作列在畫面下面，版本在狀態列；地圖上下置中（y 52）；物件欄和側欄頂部 8。
- `src/scenes/PlayScene.js`、`TowerPlayScene.js`：HUD 和重新開始／回到設計放在畫面上面的 HUD 列。
- `src/scenes/EndScene.js`：結果變成收據（頂部是誰試玩、日期時間；數字格；地圖闊度跟收據），放在整頁；動作列貼底。
- `src/scenes/PlatformScene.js`、`LoginScene.js`：內容放整頁；作品平台的雲端狀態、重新整理、登出在頂欄右邊。
- `src/ai/panel.js`：GG 仔頭像改為原創像素臉，標題旁加虛線「AI」小牌。
- `src/ui/tabs.js`：`goButton()`（切角主要按鈕）。
- `src/style.css`：整份重寫為 v2 token 和元件；所有現有 class 都保留。
- `src/i18n/en.js`：新文字的英文；刪走 3 條沒有用的舊提示。
- 文件：UI_SPEC（狀態、§3.2 字型、§5.1 魔塔、§9.1 實作紀錄、§10 擁有人決定）、D-042、ROADMAP、AGENTS 規則 7。

**為甚麼**
- 擁有人要求開始做階段 A（電腦版）。介面搬出畫布之後，字是真正的 CSS px，不再跟遊戲一齊縮小。

**怎樣測試**
- `npm run build` 通過（只有 chunk 大小提示）；`npm run check:i18n` 沒有缺英文。
- 瀏覽器 1280×800 和 1440×900（學生畫面）、1280×800（教師面板）：
  - 設計室：工具格拖到地圖放置、寶物滿 8 個時提示、把地圖上的寶物拖回工具格刪除、點擊地面怪開泡泡（泡泡在畫面範圍內）、規則卡面板（加一張卡，可以捲動）、比較版本面板、GG 仔收起和打開；
  - 自己試、同學試玩（輸入暱稱的對話框）、兩種結果收據（2D 和魔塔）；HUD 列沒有溢出；
  - 魔塔設計室：拖物件到地圖、拖回物件欄刪除、點擊勇者開泡泡；魔塔試玩；
  - 作品平台、登入畫面、英文版（工具格的字一行放得下）。
- AGENTS「Testing」的 2D 冒煙測試（通關，寶物 8）和魔塔測試（果凍怪扣 50 HP、石像兵打不過、黃門鎖住、通關）都通過；試玩記錄 schema 5、欄位不變。
- 文字對比：最低是次要字在底色上 4.85，全部 ≥ 4.5。
- 測試後還原了這部電腦的本機數據。

**已知問題**
- 比較版本面板、魔塔的物件欄和側欄、魔塔試玩的資料欄仍然在畫布入面，跟遊戲一齊縮放（1280×800 時約 0.8 倍）。
- 教師面板打開時，1280 闊的螢幕上「同學試玩」擠到第二行（只有老師看到）。
- 字型是 TTF（約 110 KB），未轉 woff2。
- 作品平台的作品卡（大家的作品）未有資料可以看到，只檢查了 CSS。

**下一步**
- 擁有人決定 `UI_SPEC.md` §7 的「可以不做」項目。
- 階段 B（iPad）：平板版面、GG 仔抽屜、觸控掣、`input`／`layout` 欄位，真 iPad 測試。

---

## 2026-12-12 — Claude：外層介面 v2 的設計稿和規格（D-042，未實作）

**做了甚麼**
- 擁有人指出 D-041 只是改色，要真正的 Cyber Brutalism，並要 iPad 和手機版，以 Gen Alpha 為中心。
- `design/ui-v2/index.html`（新）：靜態設計稿，8 個畫面——F1 電腦設計室（GG 仔欄）、F2 iPad 設計室（GG 仔抽屜）、F3 iPad 試玩（觸控掣）、F4 手機設計、F5 手機 GG 仔、F6 手機結果（收據）、F7 手機作品平台、F8 手機打橫試玩。網址加 `#F1`…`#F8` 看單一畫面。`design/ui-v2/assets/`：遊戲畫面截圖和像素圖示。
- 擁有人批准方向後，定了配色：底色 `#2c3540` 約 70%、副色 `#dce7f0` 約 25%、點綴色 `#ffd21f` 約 5%。設計稿和規格都改用這三隻顏色（沒有綠、洋紅、青；AI 內容用淺色面板、虛線框、AI 小牌；紅色只用在心和死亡 ✕）。
- `docs/UI_SPEC.md`（新）：概念、Gen Alpha 原則、token、元件、三個版面、技術做法（介面搬出畫布、觸控輸入、研究記錄欄位）、新增小功能、分階段 A／B／C、待擁有人決定。
- DECISIONS D-042（另外補回 D-020 補充那一行被刪掉的開頭）、ROADMAP 新一節、DESIGN_SPEC §3 和 §6 的指引、AGENTS.md（檔案表、規則 7）。
- 沒有改 `src/`：網站仍然用 D-041。

**為甚麼**
- 現在整個介面在 960×544 畫布裏一齊縮放，手機上字只有約 4.6px，沒有觸控掣；只改 CSS 解決不到（`UI_SPEC.md` §1）。

**怎樣測試**
- 設計稿用真實尺寸截圖檢查：電腦 1440×900、iPad 1180×820、手機 390×844、打橫 844×390；單一畫面模式在 375px 寬沒有橫向捲動。
- 用 JS 掃描每個畫面所有文字的對比：沒有低於 WCAG AA（小字 4.5、大字 3）的文字。
- 用元素面積粗略量三隻顏色的比例（遊戲畫面算作底色）：電腦和 iPad 設計室、作品平台約底色 70–80%、副色 20–30%、點綴色 1%；試玩和手機設計畫面大部分是遊戲畫面，底色約 97–99%；GG 仔和結果畫面以副色為主（刻意：GG 仔和收據是「拿上手」的東西）。點綴色每個畫面只有 1–3%。
- `npm run build`、`npm run check:i18n`（沒有改程式，只確認沒有壞）。

**已知問題**
- 設計稿的字型是系統字（Bahnschrift 等），不同電腦會不同；窄身字型要擁有人批准下載。
- 設計稿是靜態的：沒有互動，數字是示範。

**下一步**
- 擁有人決定 `UI_SPEC.md` §10 的三項。
- 實作階段 A（電腦版），之後 B（iPad）、C（手機）；全部在 2027-03 專家審閱前完成。

---

## 2026-12-12 — Claude：外層介面定為 Cyber Brutalism，刪走淺色樣式和切換（D-041，發佈）

**做了甚麼**
- 擁有人比較兩個試行樣式後揀了 Cyber Brutalism（見 DECISIONS D-041；D-040 沒有發佈）。
- `src/style.css`：頂部變數換成 Cyber Brutalism 的值（加 `--hazard`，`color-scheme: dark`）；`src/ui-cyber.css` 的規則拿走 `[data-ui="cyber"]` 前綴，併入原本同名的規則（64 條），沒有同名規則的放在檔案最後（17 條）。
  - 併入時要處理特異度（以前每條 cyber 規則多一個屬性選擇器）：刪走 `.world-label.rule.teleport`／`.spawn`（不然規則標籤會變白，不是黃）；`.ai-undo` 拿走自己的 padding（用 `.btn` 的）；`.tw-tools .tool` 拿走 border-color（選中的魔塔工具要白框）；`.ai-mode.on` 拿走 border-color；兩條 `.ai-modes` 合為一條。
- 刪除 `src/ui-cyber.css`、`src/ui/look.js`；`index.html` 不再載入 ui-cyber.css；`src/main.js` 不再呼叫 `applyLook()`。
- `src/scenes/PlayScene.js` 新增 `UI_BG = '#000000'`；`EndScene`、`PlatformScene`、`LoginScene` 的背景用它（取代 `uiBg()`）。
- DECISIONS D-025／D-040／D-041、DESIGN_SPEC §視覺、AGENTS.md（檔案表、規則 7）、ROADMAP。

**怎樣測試**（本機示範模式，1280×800）
- 計算樣式比較（試行檔案 vs 合併後的 style.css）：
  - 9 個畫面（設計室、主角泡泡、規則卡、比較版本、試玩、結果、作品平台、魔塔設計室、魔塔試玩），每個元素 33 個計算樣式：0 個不同。
  - 另外用每一條選擇器砌合成元素（427 個，加 377 個同一元素上的類別組合；hover／disabled／focus 用類別代替），比較兩邊的計算樣式：只剩 4 個 app 裏不會出現的類別組合。
- 發現：之前在瀏覽器面板看到的 cyber 試行版，數字和標籤沒有用等寬字（面板用了舊的 CSS）；按試行檔案本身是有等寬字的，所以現在發佈的版本有（D-041 本來的設計）。
- `npm run build`、`npm run check:i18n` 成功；沒有 console 錯誤。
- 測試後還原：試玩記錄 0 次、GG 仔對話清空、規則卡 0 張、設計版本 v1。

**已知問題**
- 未測：登入畫面（只在雲端模式）、比較版本有兩個版本、窄螢幕、鍵盤 focus 的樣子。
- 等寬字只用系統字（Cascadia Mono／Consolas），沒有載入網上字型。

**下一步**
- 擁有人在網上版看一次；如果要調整（例如黃色用得太多），改 `src/style.css` 頂部的變數。

## 2026-12-12 — Claude：第二個試行樣式 Cyber Brutalism，可以和淺色極簡切換（D-041，未發佈）

**做了甚麼**
- 擁有人想試 Cyber Brutalism。為了可以比較，沒有覆蓋 D-040：
  - 新 `src/ui/look.js`：`applyLook()` 讀 `?ui=minimal|cyber`，記在 localStorage `ggedu.look`（預設 minimal），設定 `<html data-ui>`；`uiBg()` 讀目前樣式的 `--bg`。
  - `src/main.js` 開始時呼叫 `applyLook()`；`index.html` 多載入 `src/ui-cyber.css`。
  - `EndScene`、`PlatformScene`、`LoginScene` 的背景改用 `uiBg()`（取代 D-040 的 `UI_BG` 常數）。
  - `src/style.css`：新變數 `--sel-ink`（選中項目的文字色）、`--mono`；選中的規則改用 `--sel-ink`（minimal 外觀不變）。
- 新 `src/ui-cyber.css`：全部規則限定 `html[data-ui="cyber"]`（見 DECISIONS D-041）。
- DECISIONS D-041、ROADMAP、AGENTS.md（檔案表）。

**怎樣測試**（本機示範模式，`?ui=cyber`，824×560 和 800×640）
- 設計室（2D 平台）、主角設定泡泡、規則卡（加一張再刪除）、試玩 HUD 和提示、結果畫面、作品平台、魔塔設計室和試玩、GG 仔（示範對話）、教師面板。
- 中文和英文的頂部工具列、底部物件列都沒有溢出。
- `?ui=minimal` 切回淺色極簡：頁面 `#f4f4f2`、主要按鈕黑色、圓角 4px，和 D-040 一樣。
- `npm run build`、`npm run check:i18n` 成功；沒有新的 console 錯誤（只有改檔中途一次舊載入的錯誤）。
- 測試後還原：試玩記錄 0 次、GG 仔對話清空、中文；這個瀏覽器記住 cyber，方便擁有人看。

**已知問題**
- 未測：登入畫面、比較版本有兩個版本、窄螢幕、鍵盤 focus 的樣子。
- 等寬字只用系統字（Cascadia Mono／Consolas），沒有載入網上字型；中文仍用系統中文字型。

**下一步**
- 擁有人比較兩個樣式，揀一個（或還原 dark）；之後刪走另一個和 `look.js` 切換，再 commit／發佈。

## 2026-12-12 — Claude：外層介面改為淺色極簡（D-040，試行，未發佈）

**做了甚麼**
- 擁有人覺得介面「AI 味很重」，想試 minimalism，揀了淺色（見 DECISIONS D-040）。
- `src/style.css`：新的 CSS 變數（淺灰頁面、白色面板、近黑文字、`--sel` 灰色選中、`--r` 4px／`--r-2` 8px）；拿走所有陰影、發光、藥丸形、淡色填充和青綠／紫／琥珀強調色；頂部工具列按鈕平時沒有框；遊戲畫面加 1px 外框（淺色畫面也看得到邊）；GG 仔回覆改為普通文字、模式按鈕只有文字；提示和警告改為左邊一條色線。
- `src/scenes/PlayScene.js` 新增 `UI_BG`；`EndScene`、`PlatformScene`、`LoginScene` 用它做背景（設計和試玩畫面不變）。（D-041 改為 `src/ui/look.js` 的 `uiBg()`。）
- DECISIONS D-040（D-025 的外層介面部分由它取代）、DESIGN_SPEC §視覺、AGENTS.md。

**怎樣測試**（本機示範模式，1440×860、824×560、800×640）
- 設計室（2D 平台）：頂部工具列、底部物件列、世界標籤、主角設定泡泡、規則卡面板（加一張再刪除）、比較版本（空白狀態）。
- 試玩 HUD、提示、試玩列；結果畫面（GAME OVER、路線地圖、按鈕）。
- 作品平台；魔塔設計室和魔塔試玩（兩邊白色面板、寶物效果文字在白底上看得清楚）。
- GG 仔面板（放入一段示範對話：問我、幫我改、改動清單、【要驗證嘅假設】）；教師面板。
- 英文介面：頂部工具列沒有溢出。沒有 console 錯誤；`npm run build`、`npm run check:i18n` 成功。
- 測試後還原：試玩記錄 0 次、GG 仔對話清空、中文、2D 平台模式。

**已知問題**
- 未測：登入畫面（只在雲端模式出現）、比較版本有兩個版本時的畫面、窄螢幕（< 1000px）。
- 遊戲內 Phaser 畫的東西（選取框、路線顏色、尖刺／怪物）不變，仍是原本的顏色。

**下一步**
- 擁有人看過，決定保留、調整或還原；決定後才 commit／發佈（AGENTS 規則 12 的例外：這是試行）。

## 2026-12-11 — Claude：GG 仔「幫我改」每次只改一項，改完寫出或反問要驗證的假設（D-039）

**做了甚麼**
- 擁有人請 Claude 對照理論框架建議改進，揀了建議 1、2（見 DECISIONS D-039）。
- `supabase/functions/_shared/ggzai.js`：
  - BUILD 第 6 條改為「每次只改一項」（一項＝比較版本的一項；先改最先講的一項，講原因，列出其餘；學生堅持就照做但要提醒）。
  - 新的 `SCAFFOLD`（第 9 條）：示範＝最後一行「【要驗證的假設】」（四種之一＋試玩時看甚麼）；撤架＝反問學生，學生回答時不改遊戲。`systemPrompt` 和 `cleanRequest` 接受 `scaffold`（demo／fade，預設 demo）。
  - 測試時發現並修正：回覆不用重複數字（第 5、7、8 條）；只有明確要求修改才用工具、不要寫出系統備註「[Changes made: …]」（第 1 條）。
- `src/ai/client.js`：讀老師設定 `ai_scaffold`（`scaffoldMode()`），每次傳給伺服器，研究記錄加 `scaffold`。
- `src/ai/panel.js`：「【要驗證的假設】／[Assumption to test]」那一行顯示成獨立的框（`.ai-assume`）；「幫我改」的輸入提示改為一項加目標（「飛行怪快一點，想玩家看準時機才跳」，以前是兩項）。
- `src/ui/teacherPanel.js`：新選單「『幫我改』改完之後，要驗證的假設：示範（第一星期）：GG 仔寫出｜撤架（第二星期）：學生自己想」；雲端只有老師帳戶可以改。英文介面、`style.css`。
- `agents/gg-zai.md` v2（新測試 12–14）、DESIGN_SPEC §10、DECISIONS D-039、ROADMAP、`supabase/schema.sql` 註解。

**怎樣測試**（本機，DeepSeek `deepseek-flash`）
- 示範：「我想飛行怪飛快啲，等玩家要睇準時機先跳」→ 只改飛行怪速度一級；最後一行「【要驗證嘅假設】假設玩家『做得到』……試玩時睇下會唔會經常被飛行怪撞到」，顯示成獨立的框。
- 一次三項（地面怪慢啲、主角加血、加兩個尖刺）：改指令後只改地面怪速度（最先講的），數字和改動清單一致，提到其餘兩項試玩後再決定。
- 「全部一齊改」：照做（2 項），但沒有提醒——已加強指令，未再測。
- 撤架：改完反問學生；學生答「你假設玩家睇得到節奏」→ GG 仔回應（還可以留意「做得到」），「這次沒有改動」。記錄的 `scaffold` 正確。
- 英文：最後一行 "[Assumption to test] …"，獨立的框。
- 教師面板中英文的選單都放得下；`npm run build`、`npm run check:i18n` 成功。測試後設計還原、清走測試對話。

**已知問題**
- 雲端要重新部署 `ggzai` 函數，網上版才有新行為（之前的伺服器會忽略 `scaffold`，仍然最多改約 8 項）。
- DeepSeek flash 揀的假設種類有時不是最關鍵那一種（例如飛行怪加快，它揀「做得到」而不是「睇得到」節奏）；老師示範時可以拿來討論。
- 測試只用 2D 平台；魔塔的「幫我改」未用新指令測。

## 2026-12-08 — Claude：攻擊碰到任何東西都有擊中動畫，然後消失（不會穿過）

**做了甚麼**
- 擁有人：「所有角色的攻擊，碰到任何東西都會有擊中動畫之後消失，不會穿過。」
- `src/scenes/PlayScene.js`：
  - 子彈（主角的和小怪的）碰到第一樣東西就停：地面、平台（任何方向）、尖刺、檢查點、出口門、怪物、主角，以及對方的子彈（主角子彈和小怪子彈相撞，兩粒一起消失）。以前子彈會穿過平台和物件，撞牆時無聲消失。
  - 可拾取的物件（寶物、補血）不擋攻擊：擁有人看過第一版後決定「Let them pass」。
  - 不會擋住自己的：開火那一刻射手身處的東西（例如站在門前、檢查點上、跳穿平台時）和射手自己（`standingIn`、`b.skip`）；同一方的子彈互不阻擋。
  - 近戰（`meleeSwing`）：揮砍由主角向準星方向伸出，碰到第一樣東西就停——牆／地面／平台（揮砍中線）、怪物、小怪子彈（打散）、物件；只傷害碰到的那一隻怪物。以前可以隔着地面打中後面的怪物，又會一次打中範圍內所有怪物。最遠距離和以前一樣。
  - 碰到時播擊中動畫（`hitFx`）：主角的是青色，小怪的是橙色；近戰的按主角大小放大。子彈飛到時限仍然沒有動畫，直接消失。
- `src/textures.js`：新的 4 格擊中動畫（`hitP_*`／`hitE_*`，`hit-player`／`hit-enemy`，20 fps，播一次）。
- `src/enemies.js`：小怪開火時傳入射手自己。

**怎樣測試**（本機示範模式，1280×800，逐格推進）
- 向右射：子彈穿過寶物（寶物沒有被拿走），打中後面的地面怪，有擊中動畫；4 格播完後動畫消失。近戰揮向寶物：沒有停。子彈仍然停在檢查點前。
- 在平台下向上射：停在平台底；向下斜射：停在地面。
- 射中地面怪：怪物被打倒，有動畫。
- 小怪子彈和主角子彈相撞：兩粒都消失，青色和橙色動畫各一。小怪子彈打中平台、打中主角：橙色動畫。小怪子彈在射手身上出發不會即時消失。
- 近戰：飛行怪放在主角腳下的地面裏，向下揮砍：停在地面，怪物沒有受傷（以前會打中）。怪物在面前：打中、打倒。
- `npm run build` 成功；主控台沒有新錯誤。

**已知問題**
- 檢查點、出口門、尖刺仍然會擋攻擊；要改的話在 `things()` 加減。
- 主角子彈可以打散小怪子彈，近戰也可以，會令一些關卡變容易。

## 2026-12-08 — Claude：2D 平台的攻擊改用滑鼠左鍵＋準星

**做了甚麼**
- 擁有人：「在平台 mode，角色的攻擊不要用 J/X，要用 mouse click，要有個 mouse 準星。」
- `src/scenes/PlayScene.js`：拿走 J、X 鍵；按滑鼠左鍵攻擊（`buildCrosshair`、`aimPoint`、`updateCrosshair`）。主角是「近戰」或「射擊」時，遊戲畫面上的滑鼠變成準星（滑鼠離開遊戲畫面時變回普通游標）；「踩頭」「不攻擊」沒有準星。攻擊向準星方向：近戰的揮砍轉向準星（命中範圍改為圓形），子彈飛向準星（可以斜射、向上射）；主角轉向準星那一邊。死亡時按的不會在重生後才發出。
- `src/textures.js`：新的像素圖 `crosshair`（青色十字、白色中心點）。
- 操作提示（`main.js`、英文）、GG 仔的【介面】、README、DESIGN_SPEC §4.2、AGENTS。規則卡「按下攻擊鍵」不變（＝按滑鼠左鍵），詞彙沒有改。

**怎樣測試**（本機示範模式，1280×800）
- 射擊：滑鼠在遊戲上變成準星；向右上方按，子彈斜向飛向準星。
- 近戰：瞄準斜上方的飛行怪，揮砍打中，怪物被打倒。
- 改為踩頭：準星消失、游標回復；回到設計室游標正常。試玩記錄 `attack` 事件照舊（shoot／melee）。
- `npm run build` 成功。測試後主角改回踩頭，刪除測試試玩記錄。

**已知問題**
- 以前近戰和射擊只可以向左右；現在可以向任何方向（例如向上打飛行怪），會令一些關卡變容易。擁有人可決定近戰是否只限左右。
- 觸控裝置（平板）沒有滑鼠，不能攻擊。

## 2026-12-08 — Claude：GG 仔雲端版設定完成（Supabase Edge Function＋DeepSeek）

**做了甚麼**
- 擁有人：在 SQL Editor 再執行 `supabase/schema.sql`（Claude 把內容複製到剪貼簿）；`npx supabase login`（Claude 在終端機分頁開始，擁有人登入）；自己用 `npx supabase secrets set --env-file .env.local` 上載 secrets（Claude 沒有經手 key；`secrets list` 只見到名稱和摘要）。
- Claude：`npx supabase functions deploy ggzai --project-ref jcwwtuatkohoxcyhutig --no-verify-jwt --yes`（CLI 在 agent 執行時要 `--yes`；擁有人叫了「而家設定雲端」）。沒有 Docker 也可以部署。
- 文件：PLATFORM_SETUP（已完成、secrets 指令、`--yes`／`--remote`）、ROADMAP。

**怎樣測試**
- 未登入的請求：OPTIONS 200（CORS `*`）；沒有 token → 401 `not_signed_in`；假 token → 401 `not_signed_in`。
- 網上版（擁有人的 Chrome，已登入）：「問我」兩次，DeepSeek 經雲端回覆（約 5 秒），蘇格拉底式提問、廣東話；上載隊列清空、沒有「refused」警告，即對話已寫入 `ai_log`。

**已知問題／未測**：雲端的「幫我改」、老師開關（`app_settings`）、每日上限、學生帳戶的存取規則、老師匯出 `aiLog`。網上版擁有人帳戶裏有兩次測試對話（測試資料）。

，按真 AI 的測試改指令

**做了甚麼**
- 擁有人有 DeepSeek API key，要求接上。`.env.local`（不 commit）加了 `AI_BASE_URL=https://api.deepseek.com`、`AI_MODEL=deepseek-flash`、`AI_PARAMS={"thinking":{"type":"disabled"}}`；key 由擁有人自己貼上（沒有經過對話）。
  - 按 DeepSeek 官方文件（2026-12-08 讀）：`deepseek-chat`／`deepseek-reasoner` 已在 2026-07-24 停用，現在用 `deepseek-flash`；思考模式預設開，開着用工具要把 `reasoning_content` 送回去，否則 400，所以關掉。
- `vite.config.js`：`AI_*` 從 `vite.config.js` 所在的資料夾讀（`npm --prefix GGEdu` 由上一層啟動也讀到）。
- `src/ai/tools.js`：滑桿設定（`steps`）在設計摘要寫明「level 2 of 5」，可用值也寫級數；`set_setting` 成功時回覆 `from`／`to`（2D 附級數）。
- `supabase/functions/_shared/ggzai.js`：
  - 「幫我改」加兩條：學生只說「快啲／多啲」就只改一級，用「由 2 級變 3 級」的說法；回覆要和工具結果的 from／to 一致。
  - 新的【介面】段落（2D、魔塔各一份）：按鈕在哪裏、叫甚麼（括號內英文名），回答「工具怎樣用」時根據它，沒有的就說不肯定。
- 文件：`.env.example`、PLATFORM_SETUP §9（DeepSeek 設定；部署要在 GGEdu 資料夾內、先 login）、`agents/gg-zai.md`（測試結果）、ROADMAP、DECISIONS D-038。

**為甚麼**（用真 DeepSeek 測試時發現）
- 「飛行怪快啲」：AI 把速度由 2 級跳到 4 級，回覆卻說「原本已經係最快嘅 130」。原因：AI 只看到數字，不知道學生看到的是級數，工具結果也沒有改前改後。改了之後：2 級 → 3 級，回覆和改動清單一致。
- 「Where do I add a new floor?」：AI 估了一個不存在的「樓層設定」。加了【介面】之後答「右邊 Floors 的 Add floor」，正確。

**怎樣測試**（本機示範模式，真 DeepSeek `deepseek-flash`，每次回覆約 1–3 秒）
- 問我：「直接話我知點改」→ 不給答案，給兩個相反方向（廣東話、繁體字）。英文：要魔王數值 → 反問想玩家有甚麼感受。工具問題（加一層、新怪物）→ 答對位置。
- 幫我改：「飛行怪快啲」→ 一級；「整好玩啲」→ 先問方向，不改；「再加兩個寶物」（已有 8 個）→ 老實說不可以，提議搬位置；「開頭加平台拎上面寶物」→ 在第 11 行第 6–9 格加平台，位置合理（回覆說「加闊」，不準確）；魔塔「2 樓加一隻好難打嘅紅色怪擋住出口」→ 新怪物「血石怪」（HP 200・攻 50・防 8）放在出口附近。
- 每次測試後用「復原這次改動」還原，設計回到原狀；清走測試對話。`npm run build` 成功。

**已知問題**
- AI 對地圖位置的判斷會錯：魔塔的「擋住出口」其實旁邊還有路可以繞過。學生要試玩才發現（這也是課程要練的）；如果經常出現，可以考慮給 AI 一個「檢查走不走得到」的工具。
- 未測：雲端（Supabase 函數未部署）；「問我」長對話會不會慢慢開始給答案；學生寫個人資料時的反應。
- 對話欄打開時，視窗很窄（約 800 px）遊戲會變得很小；只在第一次載入時按闊度決定收不收起。

：右邊對話欄，「問我」和「幫我改」（D-038）

**做了甚麼**
- 擁有人的要求：工具只用了畫面中間一小部分，不專業；加一個長期放的 AI 助手對話框，一個模式用蘇格拉底式問答引導學生，一個模式「像 MCP」讓學生用自然語言叫 AI 用這個工具。擁有人四個選擇都揀了建議方案：學生自己揀模式（老師可關「幫我改」）；直接改並列明改了甚麼；本機＋Supabase；記錄全部內容。
- **版面**：`src/style.css`、`index.html`：遊戲按視窗高度放大（960×544 比例），右邊 `<aside id="ai">` 對話欄（300–400 px，可收起；窄過 1000 px 預設收起）。
- **對話欄** `src/ai/panel.js`（新）：模式分頁、對話、改動清單（按一項在地圖閃黃框）、「復原這次改動」、錯誤訊息、停止鍵、私隱提示；按畫面開關（`main.js` 的 `setScreen`）。`src/ui/icons.js` 加 5 個圖示。
- **對話** `src/ai/client.js`（新）：歷史、工具迴圈（最多 6 輪）、一步復原、研究記錄、老師開關。
- **工具** `src/ai/tools.js`（新）：設計摘要 `context()`、`runTool()`（2D 7 個、魔塔 8 個工具）、`changesBetween()`（用比較版本的說法）。
- **操作層**：`src/design/ops.js`、`src/tower/ops.js` 加 `beginGroup`／`endGroup`／`lastGroup`（一組改動一步復原）；`design/ops.js` 加 `createRule(spec)`。
- **編輯器**：`EditScene.js`、`TowerEditScene.js` 收 `ai-highlight` 事件，閃黃框（2D 捲到該處；魔塔轉到該層）。
- **伺服器**：`supabase/functions/_shared/ggzai.js`（新：系統指令、工具定義、檢查請求、呼叫 OpenAI 相容 API、假 AI）；`vite.config.js` 開發伺服器 `POST /api/ggzai`（讀 `.env.local` 的 `AI_*`）；`supabase/functions/ggzai/index.ts`（新：雲端函數，要登入、每日上限、老師開關）。
- **雲端資料**：`supabase/schema.sql` 加表 `ai_log`、`ai_usage`、`app_settings`、函數 `ai_take` 和存取規則（**要擁有人再執行**）；`src/platform/store.js` 加 `aiEndpoint`、`aiAvailable`、`queueAi`、`getAppSetting`／`setAppSetting`，`exportPlatform` 加 GG 仔數據，登出清走這部電腦的對話。
- **教師面板** `src/ui/teacherPanel.js`：「允許學生用『幫我改』」開關、「匯出這部電腦的 GG 仔對話（JSON）」；版本號 v0.14。
- **英文**：`src/i18n/en.js` 加 52 條。
- **設定範本** `.env.example`：`AI_API_KEY`、`AI_BASE_URL`、`AI_MODEL`、`AI_PARAMS`、`AI_FAKE`、`AI_DAILY_LIMIT`（沒有值）。
- 文件：DECISIONS D-038、T-026（D-024 標明被取代，D-029 補充）；DESIGN_SPEC §3、§7、§10；PLATFORM_SETUP §9、數據、ethics 範本；`agents/gg-zai.md` v2（兩個模式、指令位置、工具、上線前 11 項測試）；AGENTS（目錄、code map、規則 1、2、8、測試 7）；ROADMAP；README。

**為甚麼**
- 擁有人的要求（見上）。「問我」讓學生先想清楚目標和預測；「幫我改」是一個真正有能力的 AI，學生要講清楚、看清楚改動、試玩、決定留不留（AI 素養 Manage AI）。記錄全部對話可以研究學生怎樣用兩個模式。
- AI 的 key 不可以放進網頁（GitHub Pages 是公開的），所以經開發伺服器或 Supabase 函數轉送。工具在瀏覽器執行，因為設計就在瀏覽器，而且要經同一個操作層檢查。

**怎樣測試**（本機示範模式，假 AI，1280×800）
- 「問我」：回覆和模式徽章。（輸入中文選字時 Enter 不傳送、停止鍵：只按代碼檢查，未在瀏覽器實際測試。）
- 「幫我改」2D：「set flying.speed 130; place platform 24 11 4; place treasure 30 10; rule」→ 4 項中 3 項成功（寶物已經有 8 個，工具拒絕）；改動清單正確；按清單項目閃黃框並捲到該處；「復原這次改動」一步還原速度、平台和規則卡，並記錄 undo。
- 「幫我改」魔塔：加怪物「火蝙蝠」、勇者攻擊 15、加第 3 層、黃鑰匙放 1F；用編輯器的「復原」一次還原全部，對話欄標示「已復原」。
- 兩個遊戲的對話分開；試玩中輸入格、傳送和復原按鈕停用，回到設計室恢復。
- 教師面板關閉「幫我改」→ 分頁停用並轉回「問我」，提示老師關閉了；再開啟恢復。
- 英文介面：模式、提示、預設文字、改動清單（新的改動用英文；舊的改動保留當時的語言）。
- 雲端函數：在 Node 模擬 Deno 和資料庫，測試 OPTIONS、未登入、token 無效、JSON 錯誤、正常、老師關閉、超過每日上限、未執行 schema 八種情況，結果都正確。
- `npm run check:i18n`：沒有缺英文。`npm run build` 成功；網站檔案內沒有 `AI_API_KEY` 或伺服器代碼。

**已知問題**
- **未用真 AI 測試**（未有 key）：「問我」是否真的不給答案、「幫我改」的工具呼叫是否準確，要用擁有人選定的 AI 跑 `agents/gg-zai.md` v2 的 11 項測試。DeepSeek 等 AI 可能用簡體字回覆，要測試。
- **雲端未在真正的 Supabase 測試**：`schema.sql` 的新部份、Edge Function 部署、`--no-verify-jwt` 與新的 publishable key，都要擁有人設定後再測。
- 改動清單的文字在產生時的語言固定，轉語言後舊的對話不會翻譯。
- 對話欄在試玩時仍然看到「幫我改」分頁可以按，但輸入格停用，所以不會改到。

**下一步**
- 擁有人：選定 AI 供應商，把 key 放進 `.env.local`（不要貼到對話）；然後一齊跑上線前測試，按結果調整指令。
- 雲端：擁有人再執行 `schema.sql`、設定 secrets、部署函數（PLATFORM_SETUP §9）。
- ethics 申請加入 GG 仔的描述（PLATFORM_SETUP 末段）。

## 2026-12-06 — Claude：v0.13 魔塔怪物由學生設計（D-036）；整個工具中文／英文（D-037）

**做了甚麼**
- 擁有人的要求：魔塔的怪物可以新增設計（外型和數值，外型用現有的怪物變色）；整個工具要有中英版本。擁有人揀了「揀造型＋顏色」。
- **怪物種類**（DESIGN_SPEC §8.3、§8.6；T-024）：
  - `src/tower/design.js`：`config.monsters`、`MONSTER_POOL`、`LOOKS`、`MONSTER_COLORS`、名字函數、`normalizeTowerConfig`（舊的四組自動轉換）。
  - `src/tower/ops.js`：`addMonster`、`removeMonster`、`countOnMap`；`setVariable` 接受怪物的六個欄位。
  - `src/textures.js`：`monsterSprite()`，重新上色的材質和動畫。
  - `src/tower/ui.js`、`src/ui/bubbles.js`：泡泡分頁「數值」「外型」；新的列：名字、造型、顏色。
  - `TowerEditScene.js`：物件盤「怪物」部份（齒輪、＋ 新怪物）、刪除（要確認）。
  - `TowerPlayScene.js`、`EndScene.js`、`tower/towerMap.js`、`tower/compare.js`、`ui/towerComparePanel.js`、`PlatformScene.js`、`state.js`：用怪物種類和名字。
  - `telemetry.js`：schema 5。
- **中英介面**（DESIGN_SPEC §9；T-025）：
  - 新檔：`src/i18n.js`、`src/i18n/en.js`（約 750 條英文）、`scripts/check-i18n.mjs`（`npm run check:i18n`）。
  - 30 個檔案的介面文字改為 `t('中文')`。
  - 遊戲下面加「中文｜EN」切換（`ui/tabs.js` 的 `langSwitch`、`main.js`）；試玩中不能切換。切換前先儲存設計（`state.js`）。
  - 試玩記錄加 `lang`；網頁標題翻譯。
- 測試時發現並修正：
  - 局部變數 `t` 蓋過 `t()`：魔塔編輯器開不到。改了 6 個檔案的變數名。
  - 英文預設提示「There is treasure up above」超過 20 字上限，重新載入時整張規則卡被刪走。上限改為 40；英文改為「More treasure above」。
  - 英文設計室頂部列超出畫面。英文時收窄；中英切換移到遊戲下面。
  - 設定泡泡換分頁後超出畫面底部（中文也會）。改為大小一變就重新定位。
  - 中文設計室頂部列有規則卡數字時超出 13 px（v0.12 已有）。按鈕左右少 2 px。
  - 版本比較：改顏色時多報一項「怪物改名」（預設名字跟顏色變）。改為只計學生打的名字。
  - 規則卡英文句子：連接詞沒有空格；句中大楷。
- 怪物名字上限 8 → 12 字（英文較長）。教師面板版本號改為 v0.13。
- 文件：DESIGN_SPEC §3、§4.3、§5、§8、§9；DECISIONS D-036、D-037、T-024、T-025；AGENTS（規則 2、code map）；ROADMAP；README。

**怎樣測試**（本機示範模式，1280×800）
- 怪物（切換語言之前已測）：
  - 加新怪物；改造型、顏色、自訂色、名字。
  - 放上地圖；戰鬥數字；試玩畫面的怪物列表。
  - 刪除（確認）、復原；重新載入後保留。
  - 舊格式的魔塔和舊的發佈作品自動轉換。
- 英文：
  - 設計室兩個模式、規則卡（句子）、2D 試玩和結果畫面、魔塔泡泡（兩個分頁）。
  - 新怪物的預設名字「Blue Golem」；魔塔試玩、戰鬥、結果畫面。
  - 版本比較、作品平台、同學試玩對話框、教師面板。
  - 試玩記錄 `lang: 'en'`、schema 5、戰鬥事件有名字。
  - 試玩中切換掣變灰，結果畫面恢復。
- 切換回中文：剛改的數值在重新載入後仍在；版本比較只報 2 項；兩個頂部列都在 960 px 內（規則卡數字 12 也可以）。
- `npm run check:i18n`：沒有缺英文、沒有局部 `t`。`npm run build` 成功；console 沒有新錯誤。

**已知問題**
- 英文詞彙是 Claude 翻譯的，規則卡的英文要擁有人審閱。
- 有些英文規則句子沒有主語，例如「If collects a treasure, …」。
- 登入畫面只在雲端模式出現，未測英文。
- 暱稱、作品名、留言的字數由資料庫限制（12／12／40），英文時比較緊。
- 擁有人自己的魔塔雲端測試結果仍未收到。

**下一步**
- 擁有人審閱英文、試用新怪物設計；雲端測試（包括英文）。

## 2026-12-06 — Claude：魔塔：走不到出口的提醒、試玩時列出這層的寶物（擁有人決定）

**做了甚麼**
- 擁有人對試玩發現的決定：
  - 預設魔塔的難易不重要（學生可以改所有數值和地圖）。
  - 走不到出口：Claude 處理。
  - 列出寶物：照做。
- `src/tower/design.js`：`canReach(levels, target)`。由起點出發，只有牆擋路；門、怪物和物件當作走得過；樓梯連接上下層。
- `src/tower/ops.js`：`warnings()`。目標（出口或魔王）走不到時傳回一句提醒；**不阻止試玩**，與 `validate()` 不同。
- `TowerEditScene.js`：
  - 右邊顯示橙色提醒。
  - 檢查結果移到樓層按鈕下面。
  - 多於 5 層時，樓層按鈕排成兩行（10 層時提醒原本被推出畫面）。
- `TowerPlayScene.js`：右邊加「這層的寶物」（種類、件數、每件加多少；拿了會更新）。
- `style.css`、`ui/icons.js`（`alert-triangle`）。
- 文件：DESIGN_SPEC §8.2、§8.4；DECISIONS D-035；AGENTS；ROADMAP。

**怎樣測試**（本機示範模式）
- 預設魔塔：沒有提醒。
- 出口移到新加的 3F（沒有樓梯）：提醒「……走不到出口（3F）……」；自己試照樣可以開始。
- 2F 出口兩邊放牆：提醒（2F）。
- 通關條件改為魔王，魔王兩邊放牆：提醒「走不到魔王」。
- 復原後提醒消失。
- 10 層：樓層按鈕兩行，提醒在畫面內。
- 試玩 1F：右邊列出紅寶石、藍寶石、血瓶各 × 1 和加多少；拿了紅寶石後該行消失。
- `npm run build` 成功；console 沒有錯誤。

**已知問題**
- 提醒不計鑰匙是否足夠、怪物打不打得過（要靠試玩發現；擁有人不想加限制）。

## 2026-12-06 — Claude：以玩家和學生設計者身份試玩魔塔模式

**做了甚麼**
- 擁有人要 Claude 先自己試玩（雲端測試之前）。用鍵盤由頭玩預設魔塔，再在設計室做學生會做的修改。
- 修正 `TowerPlayScene.js`、`style.css`：戰鬥時每一下都浮出一個新數字，疊在一起很難讀。改為每邊一個累計數字（怪物上面黃色、勇者下面紅色），戰鬥完結時勇者的數字＝預測的扣 HP（例如果凍怪 −50），玩家可以核對預測。

**試玩記錄**（本機示範模式）
- 玩家路線：果凍怪 → 黃鑰匙 → 紅寶石（攻 13，蝙蝠的預測由 −160 變 −100）→ 血瓶 → 繞路拿第二條黃鑰匙和藍寶石（防 13，蝙蝠 −85）→ 打蝙蝠 → 開黃門 → 2F → 果凍怪（−28）→ 紅寶石（攻 16）→ 血瓶 → 石像兵（預測 −648，打贏）→ 出口。通關 HP 589，戰鬥 4 次，用時約 2 分鐘。
- 按住方向鍵連續走、撞牆、R 重新開始、E 回到設計都正常。
- 設計室：點果凍怪、攻擊力 +10 → 預測即時由 −50 變 −100；物件拖到地圖、拖回物件盤刪除、復原都正常。

**發現（要擁有人決定，未改）**
1. **預設魔塔太易、沒有取捨**：HP 1000 對比每場最多扣幾百；勇者不會死，也不會卡關；蝙蝠可以完全避開；2F 的黃門只是捷徑（兩邊本來就相通）；通關時還剩一條黃鑰匙。學生要自己改才會見到「資源取捨」。
2. **檢查不會發現去不到的出口**：把出口移到新加的 3F（沒有樓梯上去），右邊仍顯示「可以試玩」。現在只檢查樓梯是否配對，不檢查走不走得到。
3. **玩家拿寶物之前不知道效果**：右邊只列怪物；紅寶石／藍寶石／血瓶加多少，要拿了才浮出。

**怎樣測試**
- 修正後再打果凍怪：怪物上面 −18 → −36 → …，勇者下面 −10 → −40 → −50；完結後數字淡出並移除；HP 950。
- `npm run build` 成功；console 沒有錯誤。

## 2026-12-06 — Claude：v0.12 魔塔模式（魔塔 Maker，D-035）

**做了甚麼**
- 擁有人第二輪決定（D-035）：每層 11×11、通關條件由學生設定（到出口／打倒魔王）、最多 10 層、設計室頂部切換「2D 平台｜魔塔」，每個模式各有自己的設計；作品平台兩種作品都顯示。
- 新檔案：
  - `src/tower/design.js`（格式、限制、預設數值、原創兩層預設魔塔、`normalizeTower`、`fight()` 戰鬥公式）
  - `src/tower/ops.js`（魔塔操作層：放置、畫筆、移動（可跨層）、刪除、加／減樓層、改數值、復原、檢查）
  - `src/tower/ui.js`（泡泡：勇者「勇者／寶物／通關」、每種怪物；`fightText`）
  - `src/tower/towerMap.js`（每層小地圖：路線、停留、打不過的位置、重播）
  - `src/tower/compare.js`（`towerFinished`、`diffTowers`、`towerStats`）
  - `src/scenes/TowerEditScene.js`、`src/scenes/TowerPlayScene.js`、`src/ui/towerComparePanel.js`
- 改動：
  - `state.js`：兩份設計、`ui.gameMode`、`startPlay(game, mode, gameMode)`、`switchGameMode`、`editorKey`
  - `telemetry.js`：schema 4（`gameMode`、魔塔事件、`summarizeTower`、路線每層一段）
  - `textures.js`：魔塔像素圖（勇者、果凍怪、蝙蝠、石像兵、魔王、鑰匙、門、寶石、血瓶、樓梯、出口、地板、牆）
  - `EndScene.js`：魔塔結果卡（TOWER CLEAR／試玩結束、每層地圖、打不過的怪物）
  - `platform/store.js`：草稿內嵌魔塔、發佈魔塔、`listDesigns` 按作品分開、`entryModes`
  - `PlatformScene.js`：我的作品兩張卡、模式標籤、魔塔發佈和試玩字眼
  - `compare.js`、`EditScene.js`：平台的比較版本不計魔塔
  - `ui/tabs.js`（模式切換）、`ui/bubbles.js`（數字加減控制）、`ui/icons.js`、`ui/teacherPanel.js`（匯出含魔塔）、`BootScene`、`LoginScene`
  - `main.js`：遊戲下面的操作提示跟隨模式
  - `style.css`
- 測試時修正：
  - 試玩右邊的怪物列表顯示成「[object HTMLDivElement]」（`replaceChildren` 不展開陣列）。
  - 快速按鍵會漏：改為按鍵 down 事件放入佇列。
  - 編輯器頂部列太擠、牆和地板對比太低、提示蓋住勇者。
  - 樓層按鈕和勇者／通關卡加 `aria-label`。
- 文件：DESIGN_SPEC §8（魔塔模式）、§5 schema 4；DECISIONS D-035（已開發、第二輪選擇）、T-023；AGENTS（代碼表、規則 3、規則 9 只適用於平台、魔塔測試）；ROADMAP；README。

**為甚麼**
- 擁有人要求（D-035）。魔塔的數字是確定的，學生可以在試玩前準確預測（LO1），也可以用計算核對 AI 的建議（LO3）。

**怎樣測試**（本機示範模式，`ggedu-demo`，port 5174）
- `npm run build` 成功；console 沒有錯誤。
- 編輯器：模式切換；拖放、拖回刪除、畫筆、復原；加／刪樓層；拖到樓層按鈕移到 2F；勇者攻擊力 +1；果凍怪預測「−40」。
- 試玩（用 `step()` 走完預設魔塔，AGENTS 測試第 6 項）：
  - 1F：果凍怪扣 50（1000 → 950）、黃鑰匙、紅寶石（攻 13）、血瓶（1150）、開黃門、上 2F。
  - 2F：石像兵「打不過」（要扣 2970 HP）；黃門「要一條黃鑰匙」；藍鑰匙、藍門、到出口 → TOWER CLEAR。
  - 摘要：戰鬥 1、打不過 1（石像兵）、開門 2、鎖住 1、物件 5。
- 鍵盤：方向鍵逐格走（按住連續走）。
- 結果畫面：每層地圖、路線、停留、紅色 ×；播放路線；再玩一次；回到設計。
- 同學試玩：暱稱視窗；沒有重來；結束試玩 → 「試玩結束」。
- 比較版本：第 1 版（自己試通關）對第 2 版（石像兵防禦力 12 → 10，改了 1 項）；差距；同學留言。
- 作品平台：發佈魔塔。換另一個測試暱稱試玩：石像兵可以打（扣 990 HP）、結束、留言。之後設計者看到「同學試玩了 1 次・留言 1」，比較版本有這次試玩和留言。
- 「打倒魔王」：魔王扣 550 → 通關；預測傷害關掉時地圖上沒有數字。
- 2D 平台：編輯器、自己試、比較版本（不計魔塔）照常。

**已知問題／未做**
- **雲端未實測**：魔塔草稿（`drafts.design.tower`）、雲端發佈和試玩、`entryModes`。只在本機示範模式測試過；要用雲端帳戶測試要擁有人同意（不可以自己開測試帳戶）。
- 讚好仍按設計者計算：同一位設計者的平台作品和魔塔顯示同一個讚數（T-023；要改資料庫）。
- 預設魔塔的難度和像素美術未經擁有人試玩。
- GG 仔（`agents/gg-zai.md` §2）未包括魔塔的變數；課程仍用平台模式。
- 金幣、商店、經驗值、暗牆未做（D-035 第一版範圍外）。

**下一步**
- 擁有人試玩魔塔模式，決定預設魔塔的難度、怪物數值和美術。
- 擁有人同意後，在雲端測試魔塔（草稿換電腦、發佈、同學試玩、比較版本）。
- 視乎需要：讚好按作品分開（改 `supabase/schema.sql`）；課程是否用魔塔（要一併改課程、評估和 ethics 申請）。

## 2026-12-05 — Claude：魔塔模式的資料整理和擁有人的決定（D-035，未開發）

**做了甚麼**
- 擁有人要求網站分兩個模式：「2D 平台」和「魔塔」（魔塔 Maker）。上網整理魔塔的規則（戰鬥公式、三色門和鑰匙、常見物件、資源管理的玩法）。
- 擁有人三個選擇：多層；預測傷害由學生設定；打不過不准開打。
- 文件：DECISIONS D-035、ROADMAP「魔塔模式」。沒有改代碼。

**下一步**
- 開始開發前確認每層大小、通關條件、層數上限、模式切換的做法和魔塔模式的固定要求（D-035「待定」）。

## 2026-12-05 — Claude：網上版接上 Supabase（擁有人決定）

**做了甚麼**
- 擁有人決定現在接上（D-034 補充）。在擁有人的 Chrome：
  - GitHub repository variables：`VITE_SUPABASE_URL`（Claude 加）、`VITE_SUPABASE_ANON_KEY`（publishable key，由擁有人自己貼上）。
  - Actions →「Deploy to GitHub Pages」→ Run workflow（#5，成功）。
- 文件：`.github/workflows/deploy.yml` 註解、AGENTS 規則 8、DECISIONS D-034 補充、PLATFORM_SETUP「已完成」、ROADMAP、README。

**怎樣測試**
- 變數頁有兩個變數；key 以 `sb_publishable_` 開頭，長度和本機 `.env.local` 的一樣（沒有印出 key）。
- 網上版 https://matt0820hk.github.io/GG-Sanbox/ ：打開見「用 Google 登入」，沒有開發用的匿名登入按鈕。擁有人用老師的 Google 帳戶登入 → 直接入設計室（已有暱稱，不再問）→ 作品平台頂部「雲端」「老師・老師帳戶」，見到「雲端測試關」（小虎・第 2 版，試玩 1・讚 1・留言 1）和自己的作品卡；console 沒有錯誤。

**已知問題／未做**
- 現在任何有 Google 帳戶的人都可以在網上版登入、取暱稱、看作品和留下資料。ethics 批准前不要把網址給學生。
- Supabase 匿名登入仍然開啟（為了本機用多個測試帳戶）。網上版沒有匿名按鈕，但知道 publishable key 的人可以直接呼叫 API 匿名登入；不用再在本機測試多個帳戶時應關掉。
- Google 帳戶選擇：擁有人 Chrome 有幾個 Google 帳戶，記不起上次用哪一個；可在 Supabase **Authentication → Users** 查（老師帳戶是唯一的 Google 用戶）。
- 學生使用前：ethics 批准、Google Auth Platform 改為 In production、關掉匿名登入、刪除測試帳戶；學校 IT（18 歲以下 Google 帳戶）。

**下一步**
- 擁有人處理 ethics 申請和學校 IT；之後用一個學生測試帳戶在網上版登入一次。

## 2026-11-30 — Claude：Supabase 和 Google 登入設定好；v0.11 改為不分班、暱稱（D-034）；雲端實測

**做了甚麼**
- 與擁有人在其 Chrome 設定（帳戶、密碼、條款、Client secret 由擁有人自己處理）：
  - Supabase 組織 `GGEdu`、project `GG-Sanbox`（Singapore，免費方案；關掉「自動開放新表」，開啟「新表自動 RLS」）；執行 `schema.sql`；Google 登入；URL Configuration；匿名登入（只為測試）。
  - Google Cloud project `GGEdu`（`ggedu-516216`）、Google Auth Platform（External，Testing）、OAuth client「GGEdu web」。
  - 本機 `.env.local`（Project URL＋publishable key，不 commit）。**GitHub repository variables 未設定**：網上版仍是本機示範模式，要擁有人決定幾時接上（D-034）。
- 擁有人指出不需要分班（作品公開互相學習）→ D-034、T-022：
  - `supabase/schema.sql` 重寫：取消 `classes`、`members`；新表 `profiles`（暱稱、角色）；其他表拿走 `class_code`；`set_nickname`、`rename_nickname`（老師）、`my_nickname`；讀取要已取暱稱。資料庫上用一次性 SQL 刪除舊的分班表（只有測試資料，`drafts` 保留）再執行新 schema。
  - `src/platform/store.js`：`auth.profile`、`chooseNickname`、`renameNickname`、`exportPlatform`、`NICK_RE`；拿走所有班別代碼（包括本機模式和 `?class=`）。
  - `LoginScene`：只有一格暱稱（提示不要用真名、之後不可以自己改）。`PlatformScene`：頂部顯示暱稱（老師加「・老師帳戶」）、「大家的作品」、字眼改為暱稱。`EditScene`：歡迎視窗和換位試玩問暱稱（同一規則，換位試玩不分大小寫比較設計者）。`teacherPanel`：拿走班別代碼；老師帳戶可改暱稱、匯出全部數據。
- 修正（雲端才出現）：剛發佈就顯示「你之後改過設計」——Postgres jsonb 重排了設計的鍵，`designSnapshot` 比較字串時當成不同；比較版本的分組也受影響。`config.designSnapshot` 先排序鍵。
- `.claude/launch.json` 加 `ggedu-demo`（port 5174，`--mode demo`，配合不 commit 的 `.env.demo.local` 在本機試本機示範模式）。
- 文件：DECISIONS D-034、T-022；AGENTS（規則 8、代碼表）；DESIGN_SPEC §1.3、§3、§5 字眼；PLATFORM_SETUP 重寫（已完成項目、不分班、老師改暱稱、Google Testing 狀態擋不住其他帳戶、ethics 範本）；ROADMAP；README。

**怎樣測試**（真正的 Supabase；學生＝內置瀏覽器的匿名測試帳戶，老師＝擁有人 Chrome 的 Google 帳戶）
- Google 登入成功（擁有人自己完成 Google 同意畫面）。
- 暱稱：「ab cd」「hi!」被拒（前端提示）；「跳跳虎」「老師」成功。SQL 檢查暱稱規則：中文、日文、Café、Pixel_7、a-b 可以；空格、符號、13 字不可以。
- 跳跳虎發佈 → 老師見到卡片，「讚」要試玩後才可按 → 試玩（`finishRun('clear')`）→ 結果畫面讚好＋兩格留言 → 卡片「試玩 1・通關 1・已試玩・讚 1・留言 1」→ 跳跳虎重新整理見到同樣數字和留言內容 → 老師隱藏 → 跳跳虎見「留言 0」→ 跳跳虎的比較版本見到老師在雲端的試玩。
- 老師在教師面板把「跳跳虎」改為「小虎」：卡片、讚好、留言跟着改；學生重新載入後頂部顯示「小虎」，作品仍是自己的。
- 存取規則（SQL 模擬身份，所有嘗試都會撤銷）：學生冒認老師發佈／留言、讚好自己的作品 → 被 RLS 拒絕；學生改 `profiles`、刪除作品 → 沒有權限；學生呼叫 `rename_nickname` → `not_teacher`；學生取消老師隱藏的留言 → 0 行；學生看到的 profiles 只有自己；登入但未取暱稱 → 作品和試玩 0 行；未登入 → 沒有權限。
- 重新載入後所有 Supabase 請求都是 200；Supabase 程式庫只在雲端模式載入。本機示範模式（port 5174）：歡迎視窗問暱稱（「hi!」被拒）、作品平台沒有班別、console 沒有錯誤、沒有網絡請求。`npm run build` 成功。

**已知問題／未做**
- Google Auth Platform 的測試名單是空的，但另一個 Google 帳戶仍然登入成功：Testing 狀態不能當作門禁（已寫入 PLATFORM_SETUP、AGENTS 規則 8）。
- 網上版未接上 Supabase（等擁有人決定；接上後任何 Google 帳戶都可以登入看作品）。
- 學校 IT（18 歲以下 Google 帳戶）、ethics 申請更新（不分班的公開範圍）仍待擁有人處理。
- 測試資料仍在 Supabase（小虎、老師、一個作品、一則已隱藏留言）；學生使用前要刪除測試帳戶並關掉匿名登入。

**下一步**
- 擁有人決定網上版幾時接上 Supabase；之後在網上版用 Google 登入再試一次。

## 2026-11-29 — Claude：沙盒 v0.11 Google 登入、讚好、引導式留言（D-033）

**做了甚麼**（擁有人：一位學生上傳後另一位看不到；要讚好和留言；用 Google 登入。四個選擇都用建議方案）
- 看不到的原因：網站未設定 Supabase，是本機示範模式（只在同一部電腦）。不是 bug。
- `supabase/schema.sql` 重寫（T-021）：`classes`、`members`、`drafts`、`designs`、`sessions`、`likes`、`comments`；按帳戶的 row-level security（只讀自己班、只可用自己名義新增、讚好和留言要試玩過、只刪自己的、只有老師可隱藏）；`join_class` 等函數。
- 新依賴 `@supabase/supabase-js`（只在雲端模式載入）。`src/platform/store.js` 重寫：Google 登入、加入班別、雲端草稿（`loadMyDesign`，`config.saveDesign` 加 `savedAt` 和 `onDesignSaved`）、按帳戶的上載清單（試玩／讚好／留言）、讚好、留言、隱藏、匯出。本機示範模式的讚好和留言存在瀏覽器。
- 新增 `src/scenes/LoginScene.js`（雲端模式：用 Google 登入 → 輸入班別代碼和編號 → 載入設計）；`BootScene` 雲端模式先到登入。
- `PlatformScene`：卡片加「讚 N」「留言 N」；作品頁（留言列表、留言欄、老師隱藏、刪除自己的）；頂部顯示編號和登出。`EndScene`：讚和兩格留言取代「一句意見」。`comparePanel`：每版「同學留言：看 N 則」。`EditScene.toggleCompare` 同時取回留言。`main.js`：雲端模式所有試玩都上載。`teacherPanel`：雲端顯示帳戶的班別和編號，老師帳戶才可匯出全班。`telemetry.js`：移除 `setSessionFeedback`；appVersion 0.11.0。圖示：logout、brand-google、eye、eye-off、trash、message、send、heart（實心）。
- 文件：DECISIONS D-033、T-021；AGENTS（規則 8、代碼表）；DESIGN_SPEC §1.3、§5；PLATFORM_SETUP 重寫（Supabase、Google Cloud、學校 IT、老師帳戶、數據、ethics 範本）；ROADMAP；README；課程 v2.4；`.env.example`。

**怎樣測試**（內置瀏覽器，本機示範模式）
- build 成功；Supabase 程式庫是獨立 chunk，本機模式沒有任何 supabase 網絡請求，console 沒有錯誤。
- S01 發佈 → 改為 S02：卡片「讚」不可按（提示試玩後才可以）；作品頁提示先試玩 → 試玩 → 結果畫面按讚、填兩格留言 → 回到平台：卡片「試玩 1・通關 1・已試玩・讚 1・留言 1」。
- 作品頁留言欄再加一則；教師面板打開（本機當老師）→ 隱藏一則：老師見「已隱藏（只有老師看到）」，作者見「老師已隱藏」。
- 改回 S01：作品頁只見未隱藏的一則；自己試第 1 版、改飛行怪速度、自己試第 2 版 → 比較版本：「改了 1 項」，第 1 版「同學留言：看 1 則」，內容正確。
- 測試後還原 localStorage（只剩原本的設計）。

**已知問題／未做**
- 雲端模式當時未測試；2026-11-30 已在真正的 Supabase 測試（見上一條，並改為不分班 D-034）。
- 學校 Google 帳戶可能不准 18 歲以下學生登入第三方網站，要問學校 IT。
- 數據現在可識別（Google 帳戶），ethics 申請要更新。

**下一步**
- 擁有人建立 Supabase 和 Google 登入 → Claude 在真正的 Supabase 測試 → push。

## 2026-11-29 — Claude：放上 GitHub，網站上線（GitHub Pages）

**做了甚麼**（擁有人要求 push 上 GitHub）
- 擁有人選擇：Public repository（免費 Pages 需要）、名稱「GG Sanbox」（GitHub 轉為 `GG-Sanbox`）、commit 作者用 GitHub 私人電郵。
- 在擁有人的 Chrome（擁有人自己用 Google 登入 GitHub）建立 https://github.com/matt0820hk/GG-Sanbox （空白，不加 README）。
- 本機 git：分支改名 `main`；作者只設在這個 repository 的本機設定（`matt0820hk`，GitHub no-reply 電郵），沒有改全域設定；第一個 commit `e12bdd0`（54 個檔案，v0.10）；remote `origin`。
- push：Claude 的 shell 不能彈出登入視窗，改在擁有人的終端機執行，擁有人在 Git Credential Manager 授權一次（之後 push 不用再登入）。
- Settings → Pages → Source 設為 GitHub Actions。
- 文件：ROADMAP（部署、repository 完成）、AGENTS（repository、網站網址、push 即部署）、README（網上版網址）、PLATFORM_SETUP（第 1–2 步已完成）。
- 擁有人要求之後自動更新網站：AGENTS 加規則 12——每完成一項工作、build 和測試通過、寫好 DEVLOG 後，直接 commit 並 push 到 `main`；build 或測試失敗、會令學生已存的設計或數據失效、上課或收集數據期間、涉及 Supabase 變數時，先問擁有人。

**怎樣測試**
- push 前檢查全部 54 個檔案：沒有密碼、key、姓名或電郵；`.env*`（除 `.env.example`）及 `.claude/settings.local.json` 已被 ignore。
- 第一次 workflow run #1：build、deploy 都成功。打開 https://matt0820hk.github.io/GG-Sanbox/ ：載入正常，顯示歡迎視窗（輸入編號）和設計室／作品平台分頁。

**已知問題／未做**
- 網站未設定 Supabase 變數，作品平台是本機示範模式（符合 AGENTS 規則 8，ethics 批准前不設定）。
- repository 名稱是「Sanbox」（擁有人所寫）；如要改名，可在 Settings → General 改，網址會跟着改，要同時更新以上文件。

**下一步**
- ethics 申請寫入雲端儲存；批准後做 `docs/PLATFORM_SETUP.md` 第 3–4 步並在真正的 Supabase 上測試。

## 2026-11-29 — Claude：沙盒 v0.10 作品平台（分頁）＋GitHub Pages／Supabase

**做了甚麼**（擁有人要求做一個分頁平台讓同學互相試玩；選擇「GitHub Pages＋雲端」，D-032）
- 新增 `src/platform/store.js`（T-020）：本機示範／雲端（Supabase REST，用 fetch，不加依賴）兩種模式；班別代碼（`?class=`）；發佈、列出同學最新版本及試玩次數、待上載清單（失敗自動再送）、一句意見、取回自己作品的平台試玩、教師匯出全班。
- 新增 `src/scenes/PlatformScene.js`（作品平台分頁）和 `src/ui/tabs.js`（設計室／作品平台分頁）；編輯器頂部以分頁取代「GGEdu 測試室」標誌。
- `src/state.js`：`run.design`（正在玩的設計）、`startPlatformPlay`、`commitVersion`（試玩和發佈共用版本號）、`switchTab`；`backToEdit` 由平台試玩回到作品平台。`PlayScene` 改讀 `state.run.design`。
- `EndScene`：平台試玩顯示「作品平台・S01 的作品」、一句意見欄、「回到作品平台」。`telemetry.js`：`session.platformEntry`、`feedback`（新增欄位）、`setSessionFeedback`；appVersion 0.10.0。
- 「比較版本」：雲端模式先取回平台試玩，與本機記錄去重；統計欄加「同學意見：看 N 句」彈出清單（`compare.js` 的 `versionStats.feedback`）。
- 教師面板：作品平台模式、班別代碼、匯出全班平台數據。`overlay.modal` 加 `maxLength`。圖示：cloud、cloud-upload、device-desktop、layout-grid、refresh。
- 部署：`vite.config.js`（`base: './'`）、`.github/workflows/deploy.yml`、`.env.example`、`.gitignore`（.env、.claude/settings.local.json）、`supabase/schema.sql`（兩個表、班別代碼 header 的 row-level security、只可讀和新增）、`docs/PLATFORM_SETUP.md`（擁有人步驟及 ethics 描述範本）。
- 文件：DECISIONS D-032、T-020、T-004 補充；DESIGN_SPEC §1.3、§5；AGENTS（代碼表、規則 8、運行）；ROADMAP；課程 v2.3（§12）；README。

**怎樣測試**（內置瀏覽器＋本機模擬 Supabase 伺服器：實作用到的 REST 部份，並模擬班別代碼的存取規則）
- 本機示範：分頁切換、我的作品卡、發佈、列出；本機模式不會排入上載清單、不連網。
- 雲端（模擬）：S01 發佈「跳跳試驗場」第 1 版 → 改成 S02，作品平台見到 S01 的卡 → 試玩（說明視窗）→ 頂部「作品平台・S01 的作品」→ 通關 → 結果畫面輸入意見 → 回到作品平台：伺服器收到 1 個試玩（designer S01、tester S02、第 1 版、clear、意見、13 個事件、路線），待上載清單清空，卡片顯示「你已試玩這個版本」；另一班別代碼讀不到。
- S01 改飛行怪速度、發佈第 2 版 → S02 試玩並留意見 → 清除本機記錄後以 S01 打開比較版本：只靠雲端數據顯示兩版、「改了 1 項：飛行怪速度」、同學試玩各 1 次、「同學意見：看 1 句」彈出「S02：飛行怪快了很多」。
- 斷網：指向不存在的伺服器時上載失敗、留在清單；恢復後再送成功。
- production build：相對路徑（./assets/…）；開發用的伺服器覆寫不在 build 內。測試後已還原 localStorage（預設設計 v1、未輸入編號）。

**已知問題／未做**
- **未在真正的 Supabase 上測試**（要擁有人開 project；特別要確認 `x-ggedu-class` header 的存取規則和 CORS）。
- 平台列表一次讀取全班試玩的三個欄位，人數多時可改為資料庫統計（30 人沒有問題）。
- 課堂流程（課程 §6）暫不改；換位試玩保留。
- git 未 commit；GitHub repository 未建立。

**下一步**
- 擁有人：建立 GitHub repository、push、開啟 Pages；ethics 申請寫入雲端儲存；批准後設定 Supabase 並實地測試。

## 2026-11-29 — Claude：沙盒 v0.9 規則卡 v2（如果／效果、和／或、變身、大小）

**做了甚麼**（擁有人意見：規則卡太封閉；不明白「當」和「如果」的分別；要像 Clickteam 左邊條件、右邊動作，兩邊可加多項，左邊可選 and／or；要預了學生更有創意，例如變身、以格為單位變大）
- `src/rules/vocab.js` 重寫為 v2（D-031）：`CONDITIONS`（一刻 13 種、狀態 12 種）、`EFFECTS`（主角 12 種、小怪 5 種、畫面 3 種、分數／能量 1 種）；規則 `{ match, if: [], then: [] }`；`ruleWarning`（兩個一刻用「和」）；`migrateRule`（v1 → v2）。每卡 1–4 條件、1–4 效果，最多 12 張。
- `src/rules/engine.js` 重寫：一刻＋每格畫面的狀態檢查，條件「變成成立」時觸發；按鍵、走到第 N 格、每隔 N 秒；效果連鎖最多 3 層；分數／能量計數器；`resizeKeepFeet`。修正：「每隔 N 秒」原本在開局即觸發（create 時的時鐘與 update 不同），改為第一格畫面才開始計時。
- `src/scenes/PlayScene.js`：主角改變 `pmod`（樣子、大小、速度、跳躍、攻擊）及 `setPlayerLook`、`setPlayerSize`（以腳底為準；上方有地面時延後並提示「這裏太窄」）、`resetPlayerMods`（重生時重設）、`teleportPlayer`、`bouncePlayer`、`ruleDamage`；無敵（碰到小怪打倒牠）；新按鍵 ↓/S、Q、K；新一刻 jump、heart，hurt 帶死因，defeat 帶小怪種類；HUD 顯示分數／能量（有規則用到時）；近戰範圍和子彈位置跟大小放大。
- `src/textures.js`：`PLAYER_LOOKS`（金色戰甲、紅色疾風、紫色暗影，原創換色）＋對應動畫。
- `src/design/ops.js`：`updateRule`（enabled／once／match）、`add/set/removeCondition`、`add/set/removeEffect`，全部經同一個驗證＋復原流程。
- `src/ui/rulesPanel.js` 重寫：如果清單（分組選單「發生的一刻／現在的狀態」，「一刻／狀態」小標籤，按連接詞切換和／或）、就／同時清單、＋ 加條件／＋ 加效果、移除按鈕、提示、白話句子。CSS 加 `.rule-side`、`.rule-kw.match`、`.rule-tag`、`.rule-rm`、`.rule-more`、`.rule-warn`；面板闊 440px。
- `src/config.js`、`src/compare.js`：載入和比較時轉換舊規則；比較時新加的停用卡標「停用中」。`src/telemetry.js`：schema 3、appVersion 0.9.0。`EditScene`：地圖標示位置線、生成點、傳送點。`EndScene`：死因「規則卡」。
- 文件：DESIGN_SPEC §4.3（重寫）、§5（schema 3、`rule_fired.actions`、死因 `rule`、擊倒方式 `star`）；DECISIONS D-031、T-019；AGENTS 代碼表＋規則 11；gg-zai.md v1.2；課程 v2.2（§4 例子、§12）；ROADMAP（同學作品平台待決定）。

**怎樣測試**（內置瀏覽器；面板隱藏，約 2–3 fps，所以多用直接呼叫遊戲函數）
- 詞彙：每個條件和效果的預設值都通過驗證；白話句子逐一檢查；v1 規則（走到第 N 格＋已取得 KEY＋回滿血；每隔 10 秒＋寶物數＋小怪速度）轉換正確。
- 操作層：加／改／移除條件和效果、切換和／或；移除最後一個條件被拒；不合法數值被拒；復原 3 步回到原狀。
- 面板：真實點擊「和」→「或」、＋ 加條件、改選單；分組選單 13＋12 項。
- 試玩：「按下 Q 鍵 和 主角在空中」→ 地上按不觸發、空中按觸發（變金色戰甲、2 格高、射擊；碰撞框 56 高）；收集寶物 → 能量 +1，能量 ≥ 2 → 無敵＋提示（只一次）；「每隔 10 秒 或 主角被飛行怪弄傷」→ 被飛行怪傷觸發、被尖刺傷不觸發、開局不觸發、10 秒後觸發；走到第 12 格 → 傳送到第 40 格地面＋地面怪 3 倍大；變 2 格高後死亡 → 重生回 1 格高，再由「主角重生」規則變紅色疾風；假天花板下變 3 格高 → 等待＋提示，移走天花板後自動變大並站穩；無敵時碰地面怪 → 打倒（by: star）；通關冒煙測試 → clear、8/8、結果畫面正常。
- 版本比較：舊格式規則與新格式規則比較，文字正確。build 成功；重新載入後 console 沒有新錯誤（列出的錯誤是編輯途中熱更新的舊版本）。
- 測試後已把 localStorage 還原為測試前的狀態（預設設計 v1、沒有規則、沒有試玩記錄、未輸入編號）。

**已知問題**
- 傳送在路線圖上會畫成一條直線（同一條命的路線不分段）。
- 變大的地面怪如上方有地面，可能被卡住（未做空間檢查）。
- 一刻條件只在那一刻成立，兩個一刻用「和」幾乎不會觸發（面板會提示，但不禁止）。
- 詞彙仍待擁有人確認。

**下一步**
- 擁有人審閱 v0.9 詞彙；決定同學作品平台的數據放哪裏（ROADMAP）。

## 2026-11-29 — Claude：沙盒 v0.8 版本比較

**做了甚麼**
- 新增 `src/compare.js`（T-017）：`versionGroups`、`diffDesigns`（設定、物件移動／加入／移走、地形按種類合併、規則卡加／刪／改／啟用停用；每項附改動格子）、`versionStats`（通關、平均死亡、時間、最遠、停留、寶物、最常死因）。
- 新增 `src/ui/comparePanel.js`：編輯器頂部「比較版本」按鈕打開；兩個版本下拉、「全部試玩／只計同學試玩」篩選（兩版都有同學試玩時預設後者）、改動清單（多於一項會提示「每次只改一項」）、兩版地圖（所有試玩路線、停留、死亡，改動位置橙框）、統計及中性差距；少於 2 次試玩時提示數據只作參考；未有兩版試玩時顯示做法。Esc 關閉；打開時停用編輯器鍵盤。
- 新增 `src/ui/mapCanvas.js`（T-018）：共用地圖繪圖（HTML canvas，2 倍像素）。`EndScene` 改用它（功能不變）。
- CSS：`.compare-panel`、`.cmp-*`、`.end-map`。

**怎樣測試**（內置瀏覽器，面板顯示中）
- 未有試玩：顯示做法說明。
- 用腳本做 3 個版本的試玩（第 1 版自己試＋同學試；第 2 版只移動一個寶物，同學試 2 次；第 3 版改了飛行怪速度和主角血量，同學試＋自己試）。
- 第 2 → 3 版：「改了 2 項」＋提示；預設「只計同學試玩」；統計和差距正確（修正：差距原本用未四捨五入的平均值，出現「20 → 13 格（−6）」，改為用顯示的數值計算）。
- 第 1 → 2 版：「寶物：第 43 格 → 第 47 格」，兩張地圖都框出新舊位置；切換「全部試玩」後次數正確。
- `diffDesigns` 直接測試：平台＋1 格、地面改尖刺 3 格（顯示「其中 3 格原本是地面」）、加／停用／刪規則卡。
- 結果畫面（改用 canvas 後）：地圖、圖例、播放路線正常。console 無錯誤；build 成功。
- 測試後把設計還原為原狀（預設設計、v1），清除試玩記錄和測試編號。

**已知問題／限制**
- 只計這部電腦上的試玩（localStorage）。如學生換電腦，記錄不會跟着走；教師可用教師面板匯出。
- 統計是簡單平均，沒有統計檢定（課堂用，不是研究分析）。

**下一步**
- 沙盒：只試一段、試玩摘要（ROADMAP）。

## 2026-11-29 — Claude：沙盒 v0.7 路線記錄

**做了甚麼**
- `src/telemetry.js`：`routeStart` / `sample` / `routeEnd`；資料在 `session.route.segments`（每條命一段，`[t, x, y]`）。取樣規則見 T-016。摘要加 `furthestCol`、`highestRow`、`stops`。匯出的 `appVersion` 改為 0.7.0（之前一直停在 0.4.0）。
- 新增 `src/route.js`：`findStops`（半格內 ≥ 2 秒）、`routeStats`。
- `PlayScene`：關卡開始和重生時開新一段；每幀 `sample()`（在 telemetry 內節流）；死亡時結束該段；通關時記最後位置。
- `EndScene`：「路線及死亡地圖」——每條命一種顏色、起點圓點、停留白圈、死亡紅格；「播放路線」按鈕（3–12 秒重播，白點＝試玩者，顯示時間）；統計加「最遠 第 N 格」。舊記錄（無路線）照舊只顯示死亡地圖。
- CSS：`.lg-route`、`.lg-stop`、`.end-map-tools`、`.end-replay-time`。

**怎樣測試**（內置瀏覽器）
- 用假時鐘直接測 `Telemetry`：行走時每 0.2 秒一點；站着每秒一點；站 3 秒找到 1 處停留（3.1 秒）；重生開新一段；3000 點後 `truncated: true`。
- 真實物理試玩（模擬按住右鍵、跳）：3 條命、2 次死亡（深坑、地面怪），各段 `end` 為 death／death／clear；地圖上三種顏色的跳躍弧線正確；播放路線中途顯示「00:06 / 00:14」，死亡按時間出現，播完回復全圖。
- 開始時站 3 秒再走：`stops: 1`。刪走 `route` 的舊記錄：沒有播放按鈕、圖例沒有路線。console 無錯誤；build 成功。測試數據已清除（設計未改動）。
- 注意：瀏覽器分頁在背景時（內置瀏覽器面板隱藏）遊戲幀數會被節流，路線點會很疏；測試要在面板顯示時做。

**已知問題／限制**
- 取樣間隔大（例如電腦很慢）時，線段可能穿過平台；正常 60 fps 下不會。
- 編輯器內未顯示上次試玩路線（如有需要，可以之後加「在編輯畫面疊上次路線」）。

**下一步**
- 沙盒：只試一段、版本比較、試玩摘要（ROADMAP）。

## 2026-11-29 — Claude：沙盒 v0.6 規則卡（進階玩法）

**做了甚麼**
- 擁有人選擇「規則卡」作進階玩法（D-030）。
- 新增 `src/rules/vocab.js`（全部詞彙：10 個事件、8 個條件、7 個動作；`defaultRule`、`cleanRule`、`validateRule`、`ruleToText`）、`src/rules/engine.js`（試玩時觸發、`rule_fired` 記錄、生成上限 8 隻）、`src/ui/rulesPanel.js`（右側面板，藥丸形下拉、啟用／只一次切換、白話預覽）。
- `design/ops.js`：`listRules`、`addRule`、`updateRule`（支援 `{event}`／`{cond}`／`{action}` 捷徑，自動清除無用欄位）、`removeRule`；復原和 `describe()` 包括規則。
- 設計資料加入 `rules`（`config.js` 載入時丟棄無效規則；設計快照包括規則，改規則會令版本 +1）；telemetry session 加入 `rules`。
- `PlayScene` 在各事件呼叫 `rules.fire()`，每幀 `rules.update()`；`enemies.js` 支援「停住」（藍色、動畫暫停）和「速度」倍數。
- `EditScene`：頂部「規則卡」按鈕（顯示張數）、面板開關、地圖上標示觸發線和生成位置。

**怎樣測試**（內置瀏覽器）
- 介面：新增規則卡 → 改事件為「主角走到第 N 格」（地圖出現第 20 格虛線及標籤）→ 條件改為不設 → 動作改為生成小怪；預覽句子正確。
- 操作層加兩張卡（收集寶物 → 提示，每次；受傷 → 小怪停住）。試玩：走到第 21 格生成 1 隻飛行怪；收集寶物顯示「提示：做得好」；受傷後 8 隻小怪停住；`rule_fired` 三條記錄齊全；session 含 3 張規則。
- 驗證：不合法的秒數被拒；給「受傷」事件加 `col` 會被清除。重新載入後規則仍在。console 無錯誤；build 成功。

**已知問題／限制**
- 設定一個沒有改變的值仍會推入一步復原（無害）。
- 未有 Blockly 檢視；未有規則卡工作紙。

**下一步**
- ~~擁有人審閱詞彙~~：擁有人確認詞彙可以（同日）。規則卡工作紙待決定。
- 沙盒：路線記錄（Session 2 前）。

## 2026-11-29 — Claude：沙盒 v0.5（動作、清晰文字、拖放、設計操作層）

**做了甚麼**
- **動作（D-026）**：`textures.js` 新增 `FRAMES`（由像素圖衍生的動畫幀）及 `ANIMS`；主角待機／行走／跳躍、無人機、爬行機械、寶物、急救箱、檢查點、尖刺、出口門都會動。`PlayScene`、`EditScene`、`enemies.js` 播放動畫；出口門改為 staticSprite。
- **清晰文字（D-027）**：移除像素字體及 `@fontsource/dotgothic16`；HUD、提示（toast）、編輯器標籤（`worldLabel` + `syncLabels` 每幀定位）、結果畫面卡全部改為 HTML。
- **拖放（D-028）**：`EditScene` 重寫拖放：工具列 → 畫面放置（document 層級 pointer 事件、拖曳影像、可否放置以顏色顯示）；畫面物件拖曳移動、拖回工具列刪除；按一下工具列物件作畫筆。寶物工具顯示 n/8。
- **設計操作層（T-015）**：新增 `src/design/ops.js`，所有修改經此驗證、記錄（含 source）及復原；`window.__ggedu.design` 可供測試，日後供積木系統和 MCP 使用。
- 修正：試玩最後的提示會留在結果畫面標題上（場景關閉時清除 toast）。

**怎樣測試**（內置瀏覽器 1280×780）
- 真實滑鼠：由工具列拖飛行怪到畫面（F 3→4，記錄 place）；把它拖回工具列（F 4→3，提示「已刪除飛行怪」）。
- 編輯器所有物件的動畫在播放（treasure-shine、flyer-fly、walker-walk、heart-pulse、player-idle、spikes-glint、door-locked）。
- 操作層：血量設 9 被拒；未知變數被拒；在出口門上放寶物被拒；第 9 個寶物被拒；畫筆一筆畫 5 格地面，復原一次全部還原；`describe()` 輸出摘要。
- 試玩：主角行走／待機／跳躍動畫切換；HTML HUD 正常；死亡後通關，結果卡正常，無殘留提示。console 無錯誤；`npm run build` 成功。

**已知問題／限制**
- 觸控裝置未測試（拖放用 pointer 事件，理論上支援）。
- 畫面上的地面／平台方塊不能拖曳（用擦除或畫筆修改）。
- 欄號尺仍是畫布文字（裝飾用）。

**下一步**
- 擁有人試用拖放和動作。
- 路線記錄（Session 2 前）。
- 進階玩法（規則卡／積木）與 MCP：等擁有人決定（D-029）。

## 2026-11-29 — Claude：課程 v2、GG 仔 agent 規格、沙盒 v0.4（單關、像素風測試室、dark mode 藥丸形）

**做了甚麼**
- 擁有人與 GPT 寫成課程 v1；擁有人決定：AILit／Pintrich／MDA／ADDIE、單關無 Boss、個人學習單位、評估設計交 Claude、要有科技產品（不接受純紙上試走）。見 DECISIONS D-018 至 D-025。
- 新增 `course/`：`…_v1.md`（擁有人原檔副本）及 `…_v2.md`（Claude 整合：四項學習成果、個人＋兩人一組流程、沙盒在課程中的用法、設計紀錄、情境題 A／B＋評分準則、對話編碼、評估設計 EQ1–EQ4、ADDIE 時間表、沙盒修改計劃、成品清單、Project Contract 英文草稿）。
- 新增 `agents/gg-zai.md`：GG 仔作為「有能力的合作者」的獨立規格（系統指令、示範／撤架模式、回覆格式、知識庫、四種假設、示例、私隱、上線前測試清單）。
- 沙盒 v0.4：
  - 封存 `src/learning/*`、`src/ui/coachPanel.js`、`src/ui/loopUI.js`、`src/missions.js`、`src/boss.js` → `archive/v0.3-learning-layer/`（附 README）。
  - 單關：`levels.js` 只剩第 1 關；`SKELETON` 為 P、D；碰出口門（有 KEY）即 STAGE CLEAR；`config.js` 移除 boss，舊存檔只取 `levels[1]`；`state.js` 簡化（`startPlay(game, mode)`）；`telemetry.js` summary 移除 bossHits，匯出不再含學習日誌。
  - `EditScene` 重寫：無任務／循環／教練；所有物件和工具開放；頂部列（品牌、關卡、設計版本、復原、自己試、同學試玩）。
  - `bubbles.js`：主角泡泡分「生存」「攻擊」藥丸分頁；修正隱藏列在 `replaceChildren` 顯示為 "null" 的錯誤。
  - 視覺：`textures.js` 改為文字像素圖（測試員、無人機、爬行機械、數據晶體、急救箱、信標、警示紋尖刺、防爆門、金屬地台、格柵平台、背景網格）；`PlayScene` 加 `drawChamber()`（網格、每 5 格亮線、欄號尺）、像素字 HUD；`EndScene` 改為 STAGE CLEAR／GAME OVER＋死亡地圖（彩色圖例）；`main.js` 啟用 `pixelArt`、先載入 DotGothic16；`style.css` 全面改為 dark mode 藥丸形。
  - 依賴：`@fontsource/dotgothic16`（OFL）。

**怎樣測試**（內置瀏覽器 1280×780）
- `npm run build` 成功；console 無錯誤。
- 歡迎對話框（dark）→ 輸入編號 → 設計模式；精靈以 4 倍放大逐一檢查。
- 自己試：集齊 8 個寶物 → KEY → 出口門 → STAGE CLEAR（outcome clear，maxTreasures 8）；結果畫面按鈕正常。
- 泡泡：主角兩個分頁；揀射擊後出現「射擊間隔」；飛行怪 5 列；沒有 "null"。
- 同學試玩：拒絕與設計者相同的編號；沒有「重新開始」；死亡後 GAME OVER，死亡地圖顯示紅點，只有「試玩完畢，回到設計」。

**已知問題／限制**
- DotGothic16 未必包含所有繁體字，缺字會以系統字體顯示（字形略有不同）。
- 像素字在非整數縮放下邊緣可能不均勻。
- 路線記錄、只試一段、版本比較、試玩摘要尚未做（DESIGN_SPEC §7）。
- GG 仔未接任何 AI 平台。

**下一步**
- 擁有人審閱課程 v2 及 `agents/gg-zai.md`，並試玩 v0.4 的新風格。
- 沙盒：路線記錄（Session 2 前）。

## 2026-11-28 — Claude：暫停開發，重新對齊教學主軸（未改代碼）
- 擁有人試用 v0.3 後認為：工具「唔係好有用」，而且**沒有以教 AI 素養為主軸**；暫時不要考慮用哪個 AI 模型；要先對齊，再設計。
- Claude 的初步診斷（待擁有人確認）：
  1. AI 只是側邊的輔助面板，遊戲機制沙盒和 SRL 流程佔了中心。
  2. 「防外判」的設計令 AI 永遠不給答案，反而拿走了 AI 素養要練習的選擇（何時、怎樣用 AI；怎樣核對 AI；誰負責決定）。學生沒有機會「管理」AI。
  3. 規則引擎的回答固定、永遠「正確」，學生沒有需要評估或質疑的 AI 輸出。原 proposal 的 Agency Bursts（質疑 AI、要求理由、自行修正）需要一個真的會給建議、甚至會出錯的 AI。
- 在對齊之前不再加新功能。下一步：與擁有人逐項對齊——核心學習成果（可觀察的 AI 素養行為）、AI 在工具中的角色、遊戲機制的角色、「有用」對誰而言。

## 2026-11-28 — Claude：v0.3 五步循環、AI 夥伴「GG 仔」（離線規則引擎）、預測校準

**做了甚麼**
- 新增 `src/learning/journal.js`（學習日誌：每個任務的循環狀態＋事件記錄）、`src/learning/coach.js`（AI 夥伴規則引擎與知識庫）、`src/ui/coachPanel.js`（AI 夥伴面板）、`src/ui/loopUI.js`（步驟列與各張卡、設計日誌）。
- `EditScene`：頂部列改為五步循環步驟列＋「日誌」；進入任務自動開「先想」；AI 夥伴在「先想」前鎖住；改設定後按任務撤架程度主動質疑；四張提問卡；未問 AI 就試玩會提示（可跳過、記錄）；同學試玩前預測、回來後由同學評分→預測 vs 結果→AI 問落差→我定→回看；「再改一次」回到再問；任務完成後選單顯示 ✓。
- `missions.js`：每個任務加入 `scaffold`、`focusLevel`、`idea`、`defaultTopic`。
- `state.js`：`pendingPeer`（同學試玩完回到設計時觸發評分）。`PlayScene`／`EndScene`：同學試玩不可重來。
- `telemetry.js` 匯出加入 `learning`；教師面板「清除」一併清除學習日誌。
- `textures.js` 新增 AI 夥伴頭像；`icons.js` 新增圖示。

**為甚麼**
- 擁有人指出 v0.2 看不到「質疑、AI 意見、SRL、後設認知」——這是整個 project 的核心。決定見 `docs/DECISIONS.md` D-014 至 D-017、T-012。

**怎樣測試**（內置瀏覽器 1280×780，真實滑鼠＋腳本）
- 歡迎→先想卡（空白提交有錯誤提示）→完成後步驟列 ✓先想、AI 解鎖並以學生的目標問候。
- 改血量為 1 → GG 仔即時問「一擊即死：你估……」；用自己的說話回答（記錄在 replies）；「質疑我的設計」按設定給出問題。
- 同學試玩：預測卡（S07）→ 試玩死 3 次 Game Over → 結果畫面只有「填寫感受」→ 評分卡 → 結果卡（死亡 估 2／真 3 準；挫敗 估 2／真 5 有落差；最多死在尖刺；同學意見）→ GG 仔指出「挫敗感」落差並問原因 → 我定（保留）→ 回看 → 步驟全部 ✓；設計日誌顯示準確度；任務選單任務 1 有 ✓。
- 任務 2：先想自動開啟；未完成先想時按自己試會再開先想；未問 AI 試玩出現提示，「直接試」記錄 `skip_ask`；「再改一次」回到再問（iteration 2）。
- 無 console 錯誤；`npm run build` 成功。

**已知問題／限制**
- 修正了：AI 訊息用了與面板相同的 CSS class `coach`，令訊息蓋住面板（改為 `from-coach`／`from-me`）。
- 修正了：落差問題原本只看死亡次數；現在會指出所有估錯的項目。
- AI 夥伴是規則引擎，回答固定、不能自由對話；問題字眼由 Claude 草擬，未經擁有人審閱。
- 若在「落差問題」未回答時重新載入頁面，會直接打開「我定」卡（不影響數據）。
- 預測未包括通關時間和最難部份；準確度未有趨勢圖。

**下一步**
- 擁有人試用整個循環，修改 GG 仔的問題字眼和卡片文字。
- 擁有人決定生成式 AI 平台 → v0.4。

## 2026-11-28 — Claude：v0.2 遊戲內設計介面（maker 式）

**做了甚麼**
- 新增 `src/scenes/EditScene.js`：遊戲內編輯器。關卡以縮小鏡頭顯示在上下兩條 HTML 工具列之間；點擊物件開設定泡泡；地圖工具（畫地面／平台／尖刺／寶物／檢查點／補血／小怪、擦除、拖曳移動）；機制預覽（路徑、範圍、子彈、隨機）；復原（Ctrl+Z）；試玩前檢查（8 件寶物、起點、門、Boss）；首次開啟輸入設計者編號；「點我設定…」提示。
- 新增 `src/missions.js`（任務 1–4＋自由設計，各自解鎖的泡泡和工具）、`src/ui/bubbles.js`（`ROW_UI`＋`BUBBLES`）、`src/ui/overlay.js`（HTML overlay、`h()`、toast、modal）、`src/ui/icons.js`（Tabler 圖示）、`src/ui/teacherPanel.js`（隱藏教師面板，`?teacher` 或 Ctrl+Shift+T）。
- 刪除 `src/ui/panel.js`（學生參數面板）；`config.js` 移除 `SCHEMA`，設計加入 `levels`、`lastPlayed`；飛行怪預設速度 80→70。
- `state.js`：`startPlay(game, mode, level)`、`restartRun`、`backToEdit`；設計版本在「改過後再試玩」時 +1。
- `telemetry.js`：schema 2（`mode`、`startLevel`、`levels`、outcome `quit`）。
- `PlayScene` 讀學生的地圖；右下角試玩列（自己試／同學試玩・編號、重新開始、回到設計）；E 鍵回到設計。`EndScene` 用 session 內的地圖畫死亡位置，加「再玩一次／回到設計」按鈕。
- `main.js`：ResizeObserver 令畫布跟容器大小；`window.__ggedu` 加入 `startPlay`、`backToEdit`、`restartRun`、`levels`。
- 依賴：`@tabler/icons`（MIT）。

**為甚麼**
- 擁有人：學生面對參數面板會放棄，要求所有設定在遊戲畫面內完成（D-010）；敵人同類一齊改（D-011）。

**怎樣測試**（內置瀏覽器，1280×780）
- 真實滑鼠操作：輸入編號→點主角開泡泡→揀一擊即死（提示及頭上標籤更新）→任務選單切換→點飛行怪→揀波浪及隨機（預覽更新）→任務 3 擦寶物（7/8 紅色）→放寶物（8/8）→第 9 件被擋→拖曳起點→復原→任務 4 點 Boss 泡泡。
- 腳本：自己試由第 2 關開始；E 回到設計（outcome quit）；同學試玩拒絕與設計者相同的編號；S07 開始、版本 v1→v2；移動過的寶物在遊戲中出現；完整通關到結果畫面；R／E 鍵無錯誤；自由設計可切換第 2 關、工具全部解鎖；教師面板開關。
- `npm run build` 成功。

**已知問題／限制**
- 修正了：在試玩中按 R／E 時，場景即時停止後同一格畫面仍讀取已銷毀的物件（PlayScene.update 加守衛）。
- 復原紀錄只在同一任務內有效（切換任務即清空）。
- 同學試玩未有預測表和評分表（v0.3）。
- 試玩只支援鍵盤；未有觸控按鈕。
- 預設地圖和數值未經真人試玩。
- 測試時不要用 `import('/src/state.js')`：Vite 熱更新後會得到第二個模組實例（見 AGENTS.md）。

**下一步**
- 擁有人親自試用 v0.2，回饋泡泡文字、圖示、任務目標字眼。
- v0.3：五步循環流程、同學試玩前的預測表、試玩後的評分表、預測校準。

## 2026-11-28 — Claude：介面方向轉為遊戲內設計（未改代碼）
- 擁有人指出：學生面對參數面板會放棄，要求所有設定在遊戲介面內完成（maker 式）。
- 已記錄為 `docs/DECISIONS.md` D-010；草案寫入 `docs/DESIGN_SPEC.md` §6.1；`docs/ROADMAP.md` 的 v0.2 改為遊戲內設計介面（併入原地圖編輯器），五步循環移到 v0.3。
- 代碼未改。v0.1 的遊戲核心（PlayScene、enemies、boss、telemetry、config）會保留；要改的是前端：新增設計模式場景、物件泡泡選項、工具列，地圖改為存入設計。
- 待擁有人決定：敵人設定「同類一齊改」還是「逐隻改」；試玩裝置（電腦或平板）。

## 2026-11-28 — Claude：建立專案框架及 v0.1 可玩沙盒

**做了甚麼**
- 建立 Vite＋Phaser 3 專案（`package.json`、`index.html`、`src/style.css`、`.gitignore`、`.claude/launch.json`）。
- 沙盒核心：
  - `src/levels.js`：AT4 兩關 ASCII 地圖（第 1 關 80×17，8 件寶物、7 隻小怪、2 個檢查點、尖刺、補血、門；第 2 關 30×17 Boss 房）。
  - `src/scenes/PlayScene.js`：主角移動／可變跳躍高度、單向平台、寶物→鑰匙→門、血量／無敵時間／擊退、死亡／重生（三種模式）、死後寶物掉回原位、檢查點、補血、三種攻擊（踩頭、近戰、射擊）、生存模式、HUD。
  - `src/enemies.js`：飛行怪（巡邏／波浪／追蹤）、地面怪（巡邏／衝刺／跳躍）、碰撞或子彈攻擊、隨機成份。
  - `src/boss.js`：Boss 狀態機（預告→衝撞／跳起落地震／射擊彈幕／召喚→停頓）、三種弱點、兩種半血階段、三種「主角死後」規則。
  - `src/scenes/EndScene.js`：結果畫面，含每關死亡位置圖（熱點圖原型）。
- `src/config.js`：全部可調變數（`DEFAULT_CONFIG`）及面板 schema。
- `src/ui/panel.js`：左邊設計面板（設計者／試玩者編號、任務 1、2、4 的變數、進階鎖定、套用並重新開始＝新設計版本、重設、匯出 JSON、清除數據、最近一次試玩摘要）。
- `src/telemetry.js`、`src/state.js`：試玩事件記錄、摘要、localStorage、匯出。
- 交接文件：`AGENTS.md`、`CLAUDE.md`、`README.md`、`docs/DESIGN_SPEC.md`、`docs/DECISIONS.md`、`docs/ROADMAP.md`、本日誌。

**為甚麼**
- 擁有人決定以 AT4 平台遊戲為藍本，並內建可玩沙盒（見 `docs/DECISIONS.md` D-006、D-007）。先做最核心、風險最高的可玩部份。

**怎樣測試**（在內置瀏覽器以 `window.__ggedu` 腳本測試，console 無錯誤）
- `npm run build` 成功（Phaser bundle 約 1.2 MB 的 chunk size 警告可忽略）。
- 完整流程：8 件寶物→鑰匙→門開→第 2 關→擊敗 Boss→結果畫面；summary `outcome: clear`、`maxTreasures: 8`。
- 死後寶物掉回原位（8 件重新出現、鑰匙消失）、檢查點重生、命數歸零→Game Over。
- 非預設設定冒煙測試：一擊即死、無限命、原地重生、射擊、追蹤飛行怪＋子彈、會跳地面怪、隨機 60%、Boss 跳躍＋召喚、只在停頓時可打、半血轉換、死後減血 → 無錯誤。
- 不能攻擊 → Boss 房出現 45 秒生存計時。
- 面板：改設定→出現「有未套用的改動」→套用→版本 v2、localStorage 已存、HUD 心數按新血量。
- 鍵盤：→ 移動約 100 px／0.5 秒；空白鍵跳起並落地。

**已知問題／限制**
- 未有任務流程（五步循環）、預測表、評分表、AI 夥伴、自適應規則、地圖編輯器、版本比較、教師總覽。
- 平衡未經真人試玩：地圖難度、Boss 數值都是初步數字。
- 結果畫面的死亡位置是簡單紅點，未做真正熱點圖或版本疊加。
- 只支援鍵盤操作。
- 這個 repo 位於不記錄檔案擁有權的磁碟，git 會報 "dubious ownership"；可用 `git -c safe.directory=E:/7000/GGEdu <指令>`，或由擁有人自行加入全域 safe.directory。

**下一步**（見 `docs/ROADMAP.md` v0.2）
- 五步循環的任務流程畫面＋預測表＋評分表＋預測校準。這是後設認知的核心，應先於 AI 夥伴。
