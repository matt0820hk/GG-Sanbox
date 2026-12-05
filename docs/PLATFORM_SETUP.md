# 作品平台設定（GitHub Pages＋Supabase＋Google 登入）

> 對應決定：D-032（作品平台）、D-033（Google 登入、讚好、留言）、D-034（不分班、暱稱）。
> 代碼：`src/platform/store.js`（資料和登入）、`src/scenes/LoginScene.js`（登入）、`src/scenes/PlatformScene.js`（作品平台）。
> **ethics 批准前只可以用測試資料**（老師自己和測試帳戶），不可以讓學生使用雲端版本（AGENTS 規則 8）。
> 未設定 Supabase 變數時，網站照樣可以用，只是作品平台只在同一部電腦運作（「本機示範」），不用登入，也不會連網。

## 整體做法

| 部份 | 用甚麼 | 放甚麼 |
|---|---|---|
| 網站 | GitHub Pages（免費） | 沙盒本身：https://matt0820hk.github.io/GG-Sanbox/ |
| 登入 | Google 帳戶（經 Supabase Auth） | 學生用 Google 帳戶登入，第一次自己取暱稱；其他人和研究數據只看到暱稱 |
| 資料庫 | Supabase（免費方案，PostgreSQL） | 暱稱、設計草稿、發佈的作品、試玩記錄、讚好、留言 |

**一個平台，不分班**（D-034）：所有登入並取了暱稱的人，都看到全部作品、讚好和留言；未登入甚麼都看不到。

## 已完成

- 第 1–2 步（2026-11-29）：repository https://github.com/matt0820hk/GG-Sanbox （Public），GitHub Pages 已開啟。push 到 `main` 就會自動部署。
- 第 3–4 步和本機的第 5 步（2026-11-30）：
  - Supabase：組織 `GGEdu`、project `GG-Sanbox`（Southeast Asia／Singapore），Project URL `https://jcwwtuatkohoxcyhutig.supabase.co`；`schema.sql` 已執行。
  - Google Cloud：project `GGEdu`（`ggedu-516216`），Google Auth Platform（External，Testing），OAuth client「GGEdu web」。
  - Supabase：Google 登入已開啟；URL Configuration 已設定；匿名登入已開啟（只為測試）。
  - 本機 `.env.local` 已填好（不會 commit）。老師帳戶暱稱「老師」已設為 teacher。
- 第 5 步 2–3（2026-12-05）：GitHub repository variables `VITE_SUPABASE_URL`、`VITE_SUPABASE_ANON_KEY` 已設定（publishable key 由擁有人自己貼上），重新部署後網上版是雲端模式（Google 登入）。**任何有 Google 帳戶的人都可以登入**：ethics 批准前不要把網址給學生。

## 3. 建立 Supabase project

1. 到 supabase.com，用你自己的帳戶建立新 project。**Region 選 Southeast Asia (Singapore)**。資料庫密碼由你自己保管，不需要放進代碼。建立時 **Grant API access to new tables automatically** 可以剔走（`schema.sql` 自己逐個表開放所需權限）。
2. 左邊 **SQL Editor → New query**，貼上 `supabase/schema.sql` 的全部內容，按 **Run**（Supabase 會警告有「destructive operations」：那是重建存取規則，照樣執行）。之後改了 schema，可以再貼一次再 Run（資料會保留）。

## 4. 設定 Google 登入

**A. Google Cloud Console**（console.cloud.google.com，用你自己的 Google 帳戶）
1. 建立新 project，例如「GGEdu」。第一次用 Google Cloud 要自己同意服務條款。
2. **Google Auth Platform** → 開始設定：App name `GGEdu`、support email 填你的電郵（學生登入時 Google 會顯示這個電郵作開發者聯絡）；Audience 選 **External**；同意 User Data Policy。
3. **Publishing status**：現在是「Testing」。注意：實測時測試名單是空的，另一個 Google 帳戶仍然可以登入，**不可以靠 Testing 狀態擋住其他人**。正式給學生用之前改為「In production」（Audience 頁面的 Publish app；如果按不到，先到 Branding 頁面補齊資料）。
4. **Clients → Create client** → Application type **Web application**：
   - Authorized JavaScript origins：`https://matt0820hk.github.io`、`http://localhost:5173`
   - Authorized redirect URIs：`https://<你的 project ref>.supabase.co/auth/v1/callback`（Supabase 的 Google 設定頁會顯示這條 Callback URL，照抄）
5. 建立後複製 **Client ID** 和 **Client secret**（secret 只顯示一次，建議 Download JSON，不要放進 GGEdu 資料夾）。Client secret 只貼到下一步的 Supabase，不要放進代碼或 GitHub。

**B. Supabase**
1. **Authentication → Sign In / Providers → Google**：開啟，貼上 Client ID 和 Client secret，Save。
2. **Authentication → URL Configuration**：
   - Site URL：`https://matt0820hk.github.io/GG-Sanbox/`
   - Redirect URLs 加：`https://matt0820hk.github.io/GG-Sanbox/`、`http://localhost:5173/`
3. （只在測試時）**Authentication → Sign In / Providers** 開啟 **Allow anonymous sign-ins**：本機開發版（`npm run dev`）的登入頁會多一個「開發測試：匿名登入」按鈕，方便用多個測試帳戶試讚好和留言。**學生使用前要關掉**（匿名帳戶取了暱稱也可以看全部作品）。

**C. 學校的 Google 帳戶（要問學校 IT）**
- 學校的 Google Workspace for Education 通常限制 18 歲以下學生登入第三方網站。請學校 IT 在 Admin console 把 GGEdu 設為信任的應用程式（用第 A4 步的 Client ID），否則學生登入時會被拒絕。
- 正式使用前，用一個學生測試帳戶實際登入一次確認。

## 5. 把網站接上 Supabase

1. Supabase **Project Settings → API Keys**：複製 **Project URL** 和 **Publishable key**（`sb_publishable_…`；舊名 anon key）。這條 key 本來就是公開用的，安全靠 `schema.sql` 的存取規則。**不要**複製 secret key（`sb_secret_…`／`service_role`）。
2. GitHub repository → **Settings → Secrets and variables → Actions → Variables** → New repository variable，加兩個：
   - `VITE_SUPABASE_URL`＝Project URL
   - `VITE_SUPABASE_ANON_KEY`＝Publishable key
3. Repository → **Actions** →「Deploy to GitHub Pages」→ **Run workflow**（或 push 一次）。完成後打開網站：會先見到「用 Google 登入」。**設定之後，任何有 Google 帳戶的人都可以登入看作品**；ethics 批准前要考慮清楚才做（D-034）。
4. 本機開發：把 `.env.example` 複製成 `.env.local`，填上同樣兩個值（`.env.local` 不會被 commit）。想在本機試「本機示範」模式：`npx vite --mode demo` 加一個 `.env.demo.local`，兩個變數留空。

## 6. 老師帳戶

1. 用你的 Google 帳戶登入網站，取一個暱稱，例如「老師」。
2. Supabase SQL Editor：
   ```sql
   update public.profiles set role = 'teacher' where lower(nickname) = lower('老師');
   ```
3. 重新載入網站：作品平台頂部顯示「老師・老師帳戶」；每則留言多了「隱藏」按鈕；教師面板（網址加 `?teacher` 或按 Ctrl+Shift+T）可以**改暱稱**和匯出全部數據。

## 7. 給學生

- 網址：`https://matt0820hk.github.io/GG-Sanbox/`（不用班別代碼）。
- 第一次：用 Google 帳戶登入 → 自己取一個暱稱（1–12 字：中文、日文、英文字母、數字、`_`、`-`；不可以和別人重複；**不要用真實姓名**）→ 開始設計。之後在任何電腦登入，設計都會回來。
- 學生不可以自己改暱稱。用了真名或不恰當的暱稱：老師在教師面板「改暱稱」（或 SQL：`select public.rename_nickname('舊', '新');`）；他的作品、試玩、讚好和留言會一併改。
- 共用電腦：用完在作品平台按「登出」，這部電腦不會留下該學生的設計和記錄。

## 8. 數據

- **存甚麼**：
  - Supabase Auth：Google 帳戶的電郵和名稱（Google 提供，用來登入）。
  - GGEdu 的表：暱稱和角色（`profiles`）、設計草稿、發佈的作品、所有試玩記錄（自己試、換位試玩、平台試玩：事件、路線、摘要）、讚好、留言（「我玩到…／我建議…」，各最多 40 字）。這些表沒有電郵或姓名。
- **誰看到甚麼**：所有登入並取了暱稱的人，看到全部作品、試玩次數、讚好和留言（隱藏的留言只有老師和作者看到）；看不到電郵或姓名。只可以用自己的名義新增，只可以刪除自己的讚好和留言；只有老師帳戶可以隱藏留言和改暱稱。
- **暱稱對應帳戶**（只在 Supabase，不在網站）：
  ```sql
  select p.nickname, p.role, p.created_at, u.email
  from public.profiles p join auth.users u on u.id = p.user_id order by p.created_at;
  ```
- **按場次分開**：沒有班別；需要時用 `created_at`（工作坊日期）分開。
- **匯出**：教師面板「匯出全部平台數據（JSON）」（不含電郵）；或 Supabase **Table Editor** 匯出 CSV。
- **刪除**：刪除一位學生的全部資料：**Authentication → Users** 刪除該帳戶（會一併刪除他的暱稱、草稿、作品、試玩、讚好、留言）。研究完結後刪除整個 project。
- **測試資料**：學生使用前，刪除所有測試帳戶（Authentication → Users），並關掉匿名登入。
- **網絡不穩**：試玩記錄、讚好和留言先存在學生電腦的「待上載」清單，連得上時自動再送（作品平台會顯示未上載的數目）。

## 給 ethics 申請的描述（可修改後使用）

> 學生以 Google 帳戶登入網頁沙盒，第一次登入時自己取一個暱稱（指示不要用真實姓名；研究者可以更改不恰當的暱稱）。登入只用作身份驗證：Google 帳戶的電郵存放在 Supabase 的登入系統（新加坡區域），只有研究者可以查看暱稱與帳戶的對應；平台上的其他使用者和匯出的研究數據只顯示暱稱。系統記錄學生的遊戲設計、試玩記錄（遊戲事件、角色路線、用時）、對其他人作品的讚好和簡短留言（「我玩到…／我建議…」）。所有已登入的使用者都可以看到已發佈的作品、讚好和留言（不分班別）；未登入的人看不到任何內容。研究者可以隱藏不恰當的留言。研究者可以按學生要求刪除其全部資料，並會在研究完結後刪除全部資料。
