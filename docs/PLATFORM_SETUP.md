# 作品平台設定（GitHub Pages＋Supabase）

> 對應決定：D-032。代碼：`src/platform/store.js`（資料）、`src/scenes/PlatformScene.js`（分頁）。
> **未有 ethics 批准前，不要做第 3 步（填入 Supabase 變數）。** 未填變數時，網站照樣可以用，只是作品平台只在同一部電腦運作（「本機示範」），不會連網。

## 整體做法

| 部份 | 用甚麼 | 放甚麼 |
|---|---|---|
| 網站 | GitHub Pages（免費，靜態網站） | 沙盒本身，學生用網址打開 |
| 資料庫 | Supabase（免費方案，PostgreSQL） | 發佈的作品、平台上的試玩記錄、一句意見 |

GitHub 不做資料庫：學生要寫入就要每人有帳戶，或者在網頁放一條有寫入權限的 token（任何人都可以拿來改或刪）；公開 repo 亦等於公開研究數據。

> **第 1–2 步已完成（2026-11-29）**：repository https://github.com/matt0820hk/GG-Sanbox （Public），網站 https://matt0820hk.github.io/GG-Sanbox/ 。下一步是 ethics 批准後的第 3 步。

## 1. 把代碼放上 GitHub（一次）

1. 在 GitHub 建立一個新的 repository（例如 `ggedu`）。可以設為 Public（GitHub Pages 免費方案需要 public repo；代碼內沒有學生數據，也沒有密碼）。
2. 在本機 `E:\7000\GGEdu` 把代碼 commit，然後 push 到該 repository 的 `main` 分支。（可以叫 Claude 代做 commit；push 要用你自己的 GitHub 帳戶。）

## 2. 開啟 GitHub Pages（一次）

1. Repository → **Settings → Pages** → Source 選 **GitHub Actions**。
2. 之後每次 push 到 `main`，`.github/workflows/deploy.yml` 會自動 build 並發佈。在 **Actions** 分頁看進度，完成後網址會是 `https://<你的帳戶>.github.io/<repository 名稱>/`。

此時網站已經可以用（本機示範模式）。

## 3. 設定 Supabase（ethics 批准之後）

1. 到 supabase.com 用你自己的帳戶建立新 project。**Region 選 Southeast Asia (Singapore)**。資料庫密碼由你自己保管，不需要放進代碼。
2. 左邊 **SQL Editor → New query**，貼上 `supabase/schema.sql` 的全部內容，按 **Run**。這會建立兩個表（`designs`、`sessions`）和存取規則：網頁只可以讀取和新增**同一班別代碼**的資料，不可以修改或刪除。
3. 左邊 **Project Settings → API**（或 Data API）：複製 **Project URL** 和 **anon public key**。anon key 本來就是公開用的，安全靠第 2 步的存取規則。**不要**複製 `service_role` key。
4. GitHub repository → **Settings → Secrets and variables → Actions → Variables** 分頁 → New repository variable，加兩個：
   - `VITE_SUPABASE_URL`＝Project URL
   - `VITE_SUPABASE_ANON_KEY`＝anon public key
5. Repository → **Actions** → 「Deploy to GitHub Pages」→ **Run workflow**（或者 push 一次）。完成後打開網站，「作品平台」頂部會顯示「雲端」。

本機開發想連雲端：把 `.env.example` 複製成 `.env.local`，填上同樣兩個值（`.env.local` 不會被 commit）。

## 4. 每班一個班別代碼

- 班別代碼＝英文字母、數字、`-`，最多 20 個，例如 `4A-k7p2`。它同時是**班別密碼**：只有知道代碼的瀏覽器才看得到該班的作品和數據，所以不要用太易估的代碼。
- 給學生的網址：`https://<帳戶>.github.io/<repo>/?class=4A-k7p2`。打開一次後，該部電腦會記住代碼。
- 老師亦可在教師面板（網址加 `?teacher` 或按 Ctrl+Shift+T）輸入及儲存班別代碼。

## 5. 數據

- **存甚麼**：班別代碼、匿名編號（例如 S01）、作品（設定、地圖、規則卡）、平台上的試玩記錄（事件、路線、摘要）和一句意見（最多 40 字）。沒有姓名、電郵或學生帳戶。
- **匯出**：教師面板「匯出全班平台數據（JSON）」；或在 Supabase **Table Editor** 匯出 CSV。
- **刪除**：在 Supabase **Table Editor** 刪除該班的資料（刪除作品會一併刪除它的試玩記錄）；研究完結後刪除整個 project。
- **網絡不穩**：試玩記錄先存在學生電腦的「待上載」清單，連得上時自動再送（作品平台會顯示未上載的數目）。

## 給 ethics 申請的描述（可修改後使用）

> 學生以老師分配的匿名編號使用網頁沙盒。學生可選擇把自己的遊戲設計發佈到班內的作品平台，同班同學在自己的電腦試玩，試玩記錄（遊戲事件、角色路線、用時）和一句可選的意見會存放在 Supabase 雲端資料庫（新加坡區域）。不收集姓名或其他可識別個人身份的資料。只有持有班別代碼的瀏覽器可讀取該班資料；網頁不能修改或刪除資料。研究者可在研究完結後刪除全部資料。
