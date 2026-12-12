# GGEdu：遊戲設計中的 AI 素養工作坊

HKU MSc(TDLL) TDLL7000 Capstone（Development & Evaluation Project）的產品。
**課程先行，工具輔助**：一個 6 小時的 AI 素養工作坊，學生設計單關 2D 平台遊戲的機制，帶着自己的目標和觀察問 AI 夥伴「G-Bot」，找出 AI 建議背後的假設，再用試玩證據決定採用、修改或擱置。

## 內容

| 部份 | 位置 |
|---|---|
| 課程設計（現行 v2） | `course/TDLL7000_AI_Literacy_Game_Design_Course_v2.md` |
| AI 夥伴 G-Bot（agent 規格及系統指令） | `agents/gg-zai.md` |
| 試玩沙盒（網頁，v0.14：2D 平台和魔塔兩個模式；中文／英文；右邊 G-Bot 對話欄） | `src/` |
| 作品平台設定（GitHub Pages＋Supabase＋Google 登入；G-Bot 的 AI） | `docs/PLATFORM_SETUP.md`、`supabase/` |
| 開發文件 | `docs/`（DEVLOG、DECISIONS、DESIGN_SPEC、ROADMAP） |
| 給接手 AI 的指引 | `AGENTS.md`（先讀） |

## 試玩沙盒

網上版：https://matt0820hk.github.io/GG-Sanbox/ （push 到 `main` 自動更新）。網上版已接上雲端（2026-12-05）：要用 Google 登入並自己取暱稱，所有登入的人共用一個作品平台（讚好、留言，不分班）。沒有設定 Supabase 變數的 build（例如 `npx vite --mode demo`）是本機示範模式。

本機開發：

```bash
npm install
npm run dev
```

打開 http://localhost:5173 。
- 設計：點擊物件打開設定；工具列改地圖；滾輪或 ← → 捲動；Ctrl+Z 復原。
- 試玩：← → / A D 移動，↑ / W / 空白鍵 跳，滑鼠左鍵向準星攻擊（主角是近戰或射擊時，滑鼠變成準星），R 重新開始（只限自己試），E 回到設計。
- 魔塔模式（設計室頂部切換「2D 平台｜魔塔」）：物件拖到地圖，點擊勇者或怪物改數值；「＋ 新怪物」設計自己的怪物（造型、顏色、名字、數值）；試玩用方向鍵或 W A S D 逐格走，碰到怪物自動戰鬥，打不過會停下。規則見 `docs/DESIGN_SPEC.md` §8。
- 教師／研究面板（匯出數據；雲端老師帳戶可改暱稱）：網址加 `?teacher`，或按 Ctrl+Shift+T。
- 介面語言：遊戲下面的「中文｜EN」（試玩中不能切換）。加新介面文字後跑 `npm run check:i18n`。
- G-Bot（右邊對話欄，可以收起）：「問我」只問問題，幫你想清楚；「幫我改」用你的話直接改遊戲（每次一項），列出改動，可以一按復原，最後寫出（示範）或反問（撤架）要驗證的假設——老師在教師面板揀。本機要用真 AI：把 `AI_API_KEY`、`AI_BASE_URL`、`AI_MODEL` 放進 `.env.local`（見 `.env.example`）；沒有 key 時是測試用的假 AI。雲端設定見 `docs/PLATFORM_SETUP.md` §9。
- 兩個分頁：設計室、作品平台（發佈自己的作品，試玩同學的作品）。未設定雲端時，作品平台只在這部電腦運作。

視覺：遊戲畫面為日系像素風「測試室」；外層介面為 dark mode 藥丸形。所有美術原創。
