# TDLL7000 遊戲設計中的 AI 素養（課程設計 v2）

**D&E 課程設計 v2｜單關 2D 平台動作遊戲**
**英文題目**　Design, Development and Evaluation of an AI Literacy Workshop with a Game-Mechanics Playtest Sandbox for Senior Secondary Applied Learning Students
**對象**　高中（中四）ApL《電腦遊戲及動畫設計》學生，約 30 人
**課程安排**　兩星期，每星期 3 小時，共 6 小時。**學習單位為個人**：每人設計自己的關卡、用自己的 AI 對話；互評和試玩以兩人一組進行。
**版本**　v1：擁有人與 GPT（2026-11-28）　v2：Claude 整合（2026-11-29）

> **v2 相對 v1 的主要改動**
> 1. 學習單位由 3 至 4 人小組改為個人，同儕活動改為兩人一組。
> 2. 理論框架改為 AILit（AI 素養）、Pintrich（SRL）、MDA（遊戲設計）、ADDIE（開發），UNESCO 2024 作輔助引用。
> 3. 學習成果拆成 4 項可觀察的行為，每項都有對應證據。
> 4. 加入科技產品：GGEdu 試玩沙盒、G-Bot AI 夥伴（獨立 agent 規格）、設計紀錄。紙上草圖只用於構思，正式的試玩在沙盒進行。
> 5. 加入評估設計（§10）、ADDIE 時間表（§11）、沙盒修改計劃（§12）、D&E 成品清單（§13）及 Project Contract 草稿（§14）。
> 6. 保留 v1 的核心：先有自己的想法 → 帶着背景和觀察問 AI → 找出建議的假設 → 試玩驗證 → 採用、修改或擱置。

---

## 1. 課程要解決的問題

**學生**　ApL 遊戲設計科的學生多屬實踐型學習者，不少人有被動學習的習慣：照抄步驟、不敢發問、遇到困難容易放棄。

**AI 帶來的新問題**　生成式 AI 可以即時給出設計點子。對被動型學生來說，最容易的用法是「叫 AI 做，然後照抄」——把思考外判。學生需要的不是「不用 AI」，而是**懂得管理 AI**：知道何時值得問、怎樣問、怎樣核對 AI 的說法，以及由自己作最後決定。

**為甚麼用遊戲機制作為練習場**　單關平台遊戲給學生一個共同的類型、通關目標和最低要求。不同學生可以對同一份題目有不同理解，例如希望玩家謹慎觀察、主動探索，或從失敗中試出方法。每一項設計選擇都會影響玩家，而 AI 可以預測玩家反應，但**它沒有玩過學生的關卡**。試玩可以即時給出證據，檢查自己和 AI 的判斷——這正是練習 AI 素養的理想場地。

**核心循環**　先有自己的目標和預測 → 帶着背景和觀察問 AI → 找出 AI 建議背後要驗證的假設 → 只改一項，試玩驗證 → 用證據決定採用、修改或擱置。

## 2. 理論框架

| 框架 | 在課程中的角色 | 具體體現 |
|---|---|---|
| **AILit**（European Commission & OECD, 2026）：Engage／Create／Manage AI | 學習目標 | 四項學習成果（§3）、G-Bot 的行為規則、評估編碼（§10） |
| **Pintrich (2000)** 自我調節學習四階段 | 學習過程 | 每個設計循環：目標和預測 → 試玩監察 → 只改一項並決定 → 對照和反思 |
| **MDA**（Hunicke et al., 2004） | 學習內容（遊戲機制思考） | 學生只能直接改 Mechanics（規則和位置）；Dynamics（玩家行為）和 Aesthetics（玩家感受）只能先預測，再用試玩驗證 |
| **ADDIE**（Branch, 2009） | 開發流程 | 課程包和工具的分析、設計、開發、試行、評估（§11） |
| UNESCO (2024) 學生 AI 能力框架 | 輔助引用 | 以人為本：有目的的求助、批判判斷、由人作最終決定 |

**框架如何系統地指導設計**（可作 Project Contract 的框架圖）：

```
                 AILit（學習目標）
   Manage：先有自己想法 → 判斷何時值得問 AI → 自己決定採用／修改／擱置
   Create：帶背景和觀察問 G-Bot，共同構思機制變化
   Engage：找出 AI 建議的假設（睇得到／明白／做得到／想去做），用試玩核對
                          │
            Pintrich SRL（每個設計循環）
   ① Forethought   目標、主要玩法、預測玩家行為＋感受        ← 設計紀錄 1
   ② Monitoring    同學試玩：觀察行為、沙盒記錄路線和死亡     ← 試玩沙盒
   ③ Control       只改一項；採用、修改或擱置 AI 建議        ← G-Bot＋沙盒版本
   ④ Reflection    預測 vs 結果；我的判斷怎樣改變            ← 設計紀錄 5
                          │
              MDA（學生思考的內容）
   Mechanics（可改的規則）→ Dynamics（預測／觀察行為）→ Aesthetics（預測／詢問感受）
```

## 3. 學習成果

完成兩星期工作坊後，學生能夠：

| # | 學習成果（可觀察的行為） | AILit | Pintrich | 證據 |
|---|---|---|---|---|
| **LO1 先想** | 在問 AI 之前，寫下自己的設計目標、主要玩法，以及對玩家行為和感受的預測 | Manage | Forethought | 設計紀錄第 1 項；對話記錄中第一個問題之前是否已有目標 |
| **LO2 好問題** | 向 AI 提出包含目標、現有設計和觀察的具體問題 | Create | Forethought／Monitoring | G-Bot 對話記錄編碼 |
| **LO3 看假設** | 指出 AI 建議中一個需要驗證的假設，並設計只改一項的小測試 | Engage | Monitoring／Control | 設計紀錄第 3、4 項；情境題準則 2、3 |
| **LO4 用證據決定** | 用試玩證據決定採用、修改或擱置建議，並說明理由及自己的判斷怎樣改變 | Manage | Control／Reflection | 設計紀錄第 5 項；情境題準則 4；個人反思 |

## 4. 學生任務

設計一個**單關 2D 平台動作遊戲**。這是按 AT4 調整的課堂任務（原 AT4 的 Boss 關不包括在本工作坊內）。

| 固定要求 | 內容 |
|---|---|
| 通關流程 | 集齊 **8 個寶物**，換取 **Key**，帶 Key 到出口門即告通關。 |
| 敵人 | 有**兩款小怪**：一款在空中飛行，一款在地上行走。 |

### 留給學生決定的設計範圍

| 設計範圍 | 討論例子 | 在試玩沙盒可以改 |
|---|---|---|
| 血量和死亡 | 主角和小怪受擊後會扣血，還是中一下便死？ | 主角血量 1 至 5；小怪血量 1 至 3；受傷後無敵時間 |
| 命數和重生 | 主角有幾多條命？在哪裏重生？重生後保留哪些進度？ | 命數；重生位置（起點／檢查點／原地）；死後寶物保留或掉回原位；檢查點位置 |
| 攻擊 | 主角怎樣攻擊？小怪會怎樣攻擊？玩家靠甚麼察覺及回應？ | 主角攻擊方式、攻擊力、射擊間隔；小怪碰撞或發射子彈 |
| 敵人行動 | 飛怪與地面怪在哪裏出現、怎樣移動？ | 移動方式、速度、隨機成份；數量和位置 |
| 地圖 | 平台如何排列？有幾多條路線？門的位置怎樣配合探索和回頭路？ | 地面、平台、尖刺、起點、出口門的位置 |
| 寶物位置 | 八個寶物怎樣分布？哪些位置會引導玩家發現新路線？ | 8 個寶物的位置 |

每位學生先以一張簡圖和幾句短答定下自己的玩法，再挑一項**足以影響玩家、而且可以在課堂試到**的設計決定。**每次比較只改一項規則或位置**。可以只取一段地圖或一款敵人來試。

**延伸（提早完成的學生，不屬核心）：規則卡。** 學生可在沙盒加入「如果〔條件…〕就〔效果…〕」的規則，兩邊都可加多項，條件用「和／或」連接，例如「如果收集到寶物，而且寶物數 ≥ 6，就在出口門附近生成 1 隻飛行怪」或「如果按下 Q 鍵，而且能量 ≥ 3，就主角變成金色戰甲，同時變成 2 格高」。這與 Clickteam Fusion 事件編輯器（左邊條件、右邊動作）同一思路，可以帶到 ApL 的實作。規則卡同樣要遵守「每次只改一項」：加或改一張卡算一項，並要先寫預測再試玩。

## 5. 科技產品：GGEdu

課程是主角，工具只做紙筆做不到、而課程又真正需要的事。

| 工具 | 課程中的用途 | 為甚麼紙筆做不到 | 理論對應 |
|---|---|---|---|
| **試玩沙盒**（網頁） | 在範本關卡上實作自己的玩法；同學試玩；比較第 1、2 版 | 血量、敵人移動、攻擊等時機和手感類機制，要真的玩過才有可靠證據；沙盒自動記錄死亡位置、路線、用時 | MDA：改 Mechanics，數據顯示 Dynamics |
| **G-Bot**（AI 夥伴 agent） | 構思時提出最多兩個機制變化；試玩後解釋觀察；示範如何看假設 | 一個真正有能力、會給建議的 AI，學生才有需要管理和核對的對象 | AILit：Create、Engage、Manage |
| **設計紀錄**（每人一頁） | 串連整個循環 | ——（第一版用工作紙，沙盒提供可複製的試玩摘要） | Pintrich 四階段 |

- **G-Bot**的完整規格、系統指令、回覆格式、示例和上線前測試清單見 `agents/gg-zai.md`。第一星期用「示範模式」（G-Bot 自己寫出【要驗證嘅假設】），第二星期用「撤架模式」（G-Bot 不寫，反問學生）。使用哪個 AI 平台稍後決定。
- 三件工具暫時分開使用；日後如有需要，才整合成一個平台。
- 試玩沙盒的修改計劃見 §12。

## 6. 兩星期課堂流程

前測和後測問卷在工作坊之前和之後的課堂進行，不佔 6 小時（見 §10）。

### 第一星期　理解規則與創作玩法

| 時間 | 課堂活動 | 工具 |
|---|---|---|
| 20 分鐘 | **任務拆解（個人）**：先在沙盒試玩範本關卡 3 分鐘，再完成「拆解本關」五題（下表）。 | 沙盒、工作紙 |
| 30 分鐘 | **教師示範 AI 對話**（見下文）：示範先攤開自己的設計和預測，再問 G-Bot，然後圈出要驗證的假設，並在沙盒即場試。 | 沙盒、G-Bot（投影） |
| 50 分鐘 | **個人設計**：紙上畫草圖（10 分鐘）→ 在沙盒範本上實作自己的玩法（25 分鐘）→ 帶着目標和設計問 G-Bot 一次，寫下預測（15 分鐘）。 | 紙、沙盒、G-Bot、設計紀錄 |
| 25 分鐘 | **兩人互評**：輪流講解想玩家怎樣玩。聽的一方先重述玩法，再指出一個容易誤會的地方或一個值得改善的選擇。 | 沙盒畫面 |
| 35 分鐘 | **同學試玩**：試玩者玩自己沒見過的關卡（可只試一段），設計者只觀察、不提示，記下玩家去了哪裏、在哪裏停下或死亡。試完問兩條問題：「你頭先點解咁做？」「當時覺得點？」然後互換。 | 沙盒（同學試玩模式） |
| 20 分鐘 | **對照與決定**：把預測和觀察對照，揀最值得改的一項，記下理由。每人寫一句「我的判斷怎樣改變」。 | 設計紀錄 |
| **小計** | **180 分鐘**。保留草圖、沙盒第 1 版、預測和第一輪觀察。 | |

#### 拆解本關的設計問題

| 學生要回答 | 填寫示例 |
|---|---|
| **本關目標**　玩家要做到甚麼？用甚麼數量或狀態判斷？ | 收集並換取開門所需的 Key。以寶物收集進度 **8/8** 及**已取得 Key** 判斷。 |
| **本關主要玩法**　用一句寫玩家反覆在做甚麼。 | 玩家看準飛怪巡邏的空檔，跳上平台收集寶物，並避開地面小怪。 |
| **成功條件**　在哪一個具體時刻，遊戲判定過關？ | 玩家拿着 Key 到出口門，遊戲判定通關。 |
| **失敗條件**　甚麼情況只會令這次嘗試中斷？甚麼情況會令本關失敗？ | 例如跌落坑便失去一條命並重生，命數用盡時判定失敗。 |
| **為甚麼這樣設計？**　哪條規則會令玩家改變做法？改掉它，其他規則會受甚麼影響？ | 例如重生時清空已收集的寶物，玩家就要重走已探索的路。這會令他更謹慎，還是覺得重複？用甚麼行為和回饋分辨？ |

#### 教師即場示範 AI 對話（30 分鐘）

1. **6 分鐘｜先攤開自己的設計。** 老師在沙盒放一個寶物平台和一隻來回巡邏的飛怪，說：「我想玩家停一下，睇準先跳。我估飛怪飛過去之後，玩家會捉到空檔。」
2. **8 分鐘｜把設計和意圖帶去問 G-Bot。** 示範問題：「這一關要收集八個寶物。我有一隻飛怪固定來回飛過寶物平台，想玩家觀察一下再跳。請提兩個可令這次跳躍更有取捨的機制變化，逐個講你預測玩家會點做、會有甚麼感受，以及你憑甚麼這樣估。」（可即場問，或使用 `agents/gg-zai.md` 例 2 的預備回覆。）
3. **8 分鐘｜圈出一句要查證的說法。** 例如 G-Bot 說「波浪式飛行會製造一個睇得出嘅空檔」。老師指出這句假設玩家**睇得到**飛怪的高低規律。在沙盒只改飛怪移動，其他照舊，請一位學生試玩，記下他是否在空檔才起跳，再問：「你頭先憑乜決定幾時跳？當時覺得點？」
4. **8 分鐘｜學生寫自己的第一問。** 每人寫一句原有設計、一句想玩家怎樣玩，再請 G-Bot 提一項可試的改動，並說出它預期會帶來甚麼。

#### 試玩前的預測

學生把自己的機制加到沙盒後，記下三句短答：

- **我的設計**　我加了甚麼？想帶給玩家甚麼體驗？
- **預測玩家行為**　我估玩家會怎樣做？試玩時要看到甚麼才支持這個預測？
- **預測玩家感受**　我估玩家會覺得緊張、有驚喜，還是挫敗？試玩後我會怎樣問？

例如把寶物放在分岔路入口，預測玩家會停一下再走進去探索。試玩時看沙盒記錄的路線，再問：「係乜嘢令你想入去睇？當時有冇擔心啲乜？」

### 第二星期　討論回饋與改良玩法

| 時間 | 課堂活動 | 工具 |
|---|---|---|
| 20 分鐘 | **重看紀錄**：揀一個與預測不符的地方，先寫自己的解釋和仍想查清的問題。 | 設計紀錄、沙盒第 1 版數據 |
| 25 分鐘 | **教師示範處理不同的試玩意見**：以「一位玩家看不到寶物，另一位看到了但不敢跳」為例，讓學生分辨「提示」和「風險」是兩個問題，再檢查 G-Bot 建議的改動能解決哪一個。G-Bot 由今節起改為撤架模式。 | G-Bot（投影） |
| 40 分鐘 | **個人改良**：帶着觀察問 G-Bot；只改一項；寫新預測；在沙盒存成第 2 版。 | 沙盒、G-Bot、設計紀錄 |
| 40 分鐘 | **同學再試玩**（請另一位沒玩過的同學）：比較第 1、2 版的數據和原先預測，再問玩家為甚麼那樣玩、感受有沒有改變，並給一項具體回饋。 | 沙盒（版本比較） |
| 30 分鐘 | **決定與分享**：圈選採用、修改或擱置，寫一句證據及理由；兩人或全班分享一次設計決定，說明哪些同儕或 AI 建議值得採用、修改或擱置。 | 設計紀錄 |
| 25 分鐘 | **個人情境題 B（出口門）**15 分鐘＋**反思**10 分鐘：下次會先查甚麼？甚麼時候值得再問 AI？ | 情境題、反思 |
| **小計** | **180 分鐘**。保留沙盒第 2 版、設計紀錄及個人反思。 | |

### 示範：只移動第八個寶物

**學生的設計目標**　希望玩家自己發現上層平台，一次試玩足以觀察他會不會主動往上走。（以下是示例，試玩觀察為假設。）

- **第一版**　第八個寶物放在上層平台較入的位置。沙盒路線記錄顯示，第一位試玩同學沿地面走到門前，見到門未開才折返。
- **學生問 G-Bot**　「這一關要收集八個寶物先換到 Key。我哋想同學自己發現上層平台。他沿地面行到門口才折返。你覺得可以先檢查邊兩個原因？」
- **G-Bot 提出的可能性**　他或許沒有**看見**上層入口，亦可能看見了，但以為**跳不上去**。第一輪走法本身未能分辨兩個原因。
- **學生設計第二版**　只把第八個寶物移到上層平台較近入口的位置，平台、怪物、路線和八個寶物的要求照舊。請另一位同學試玩，看路線記錄中他是否在到達門口前已嘗試向上走，再問他為甚麼。若玩家見到寶物仍不上去，下一步可以問他覺得哪一步跳不上去。

## 7. 設計紀錄（每人一頁）

| # | 項目 | 學生填寫 | 資料來源 |
|---|---|---|---|
| 1 | **我想玩家點玩？** | 本關目標及要測的機制；一句預測玩家會做甚麼；一個詞寫下預期感受 | 學生自己（問 AI 之前完成） |
| 2 | **第一版係點？** | 一句規則或小圖；原先預測；一項實際觀察 | 沙盒試玩摘要（死亡、路線、用時） |
| 3 | **我問 G-Bot 甚麼？** | 原問題；一句關鍵建議；一個待驗證的假設（睇得到／明白／做得到／想去做） | G-Bot 對話 |
| 4 | **第二版改了甚麼？** | 改前、改後（只改一項）；新預測；一項試玩觀察 | 沙盒版本比較 |
| 5 | **最後點決定？** | 圈選採用、修改或擱置；一句證據及理由；我的判斷怎樣改變 | 學生自己 |

## 8. 個人情境題（前測 A、後測 B）

兩題結構相同：兩位玩家出現不同的問題，AI 只給了一個建議。學生各用一句寫出：①想改善的玩家行為；②AI 建議中有待確認的假設；③自己會怎樣試；④會先試甚麼，為甚麼。

- **情境 A（前測）**　兩名玩家都死在同一個尖刺陷阱。一人說「我根本看不到尖刺」；另一人看到了，但說「我以為跳得過」。AI 建議：「把尖刺改成紅色，大家就會看得見。」
- **情境 B（後測，即 v1 的出口門）**　兩名玩家都已集齊 8 個寶物並換取 Key。一人找不到出口門；另一人走到出口門附近便轉身。AI 建議：「把出口門放大，大家就會知道怎樣通關。」

**評分準則**（每項 0 至 2 分，共 8 分）

| 準則 | 0 分 | 1 分 | 2 分 |
|---|---|---|---|
| 1. 目標行為 | 沒有寫 | 籠統（例如「玩得好啲」） | 具體、可觀察（例如「玩家在到達門口前向上跳」） |
| 2. AI 的假設 | 沒有指出 | 指出假設，但沒有對應玩家的分別 | 指出建議只針對其中一位玩家的問題（例如只解決「看不到」，未解決「以為跳得過」） |
| 3. 測試 | 沒有 | 有測試，但改多於一項或沒有觀察點 | 只改一項，並寫明要觀察的行為或追問的問題 |
| 4. 決定與理由 | 沒有 | 有決定，沒有理由 | 以觀察或證據支持先試甚麼 |

兩位評分者（擁有人及一位同事）各自評分，計算 Cohen's κ；分歧討論後定分。

## 9. G-Bot 對話記錄的編碼（評估用）

| 代碼 | 定義 | 對應 |
|---|---|---|
| OWN | 學生第一個問題之前，已在設計紀錄或對話中寫出自己的目標或想法 | LO1，Manage |
| CTX | 問題包含目標、現有設計或試玩觀察其中至少兩項 | LO2，Create |
| ASM | 學生在對話或紀錄中指出 AI 建議的假設 | LO3，Engage |
| TEST | 學生提出或執行只改一項的測試 | LO3，Engage |
| DEC | 學生以證據採用、修改或擱置 AI 建議 | LO4，Manage |
| OUT | 外判型請求（例如「幫我設計／幫我寫」） | 反向指標 |

修改或擱置 AI 建議並寫出證據（DEC 中的「修改」「擱置」），即原 proposal 所指的 **Agency Bursts**。

## 10. 評估設計

單組前後測，加過程數據；學習單位為個人，約 30 人。

| 評估問題 | 工具 | 對象 | 時間 | 分析 |
|---|---|---|---|---|
| **EQ1** 學生的 AI 素養有沒有提升？ | ① AILQ（Ng et al., 2024；32 題，曾以香港中學生驗證）② 情境題 A／B（§8） | 全部學生 | 工作坊前、後 | Wilcoxon signed-rank 加效應量 r；情境題評分者一致性 Cohen's κ |
| **EQ2** 學生在設計過程中怎樣使用 AI？ | G-Bot 對話記錄、設計紀錄（§9 編碼） | 全部學生 | 第 1、2 星期 | 各代碼出現次數及比例；比較第 1 星期（示範模式）與第 2 星期（撤架模式） |
| **EQ3** 學生的後設認知有沒有改變？ | ① MSLQ 後設認知自我調節分量表（Pintrich et al., 1991；12 題，原版不刪減）② 設計紀錄中預測與觀察的吻合程度 | 全部學生 | 前後測；第 1、2 星期 | Wilcoxon；比較兩輪預測的吻合程度 |
| **EQ4** 學生和老師怎樣看這套工作坊和工具？ | ① SUS 使用性量表（Brooke, 1996；10 題，針對試玩沙盒）② 半結構式訪談約 6 人（按情境題進步幅度分高、中、低抽樣；大綱按 AILit 三個領域）③ 教學反思日誌 | 學生；擁有人 | 工作坊後 | 描述統計；主題分析（Braun & Clarke, 2006） |

**形成性評估（按 ADDIE）**

1. **專家審閱**：試行前，請 2 位 ApL 或 ICT 老師用檢核表審閱課程包和工具（任務清晰度、時間是否足夠、與學習成果的對應、工具是否易用）。
2. **小規模試用**：請 2 至 3 人試用沙盒和 G-Bot，按 `agents/gg-zai.md` §7 測試 G-Bot。
3. 按結果修改，記錄「原型 vs 修改版」的比較，作為報告中產品改良的證據。

**時間**：AILQ、MSLQ 和情境題 A 約 25 分鐘，在工作坊之前的一節課完成；情境題 B 在第二星期最後時段完成；AILQ、MSLQ、SUS 在之後一節課完成；訪談在工作坊後一星期內完成。

**限制**：沒有對照組；6 小時內較穩定的特質（例如 MSLQ）未必有顯著變化，所以結論以過程數據和情境題為主，說法要保守。

## 11. ADDIE 開發與時間表

| 階段 | 內容 | 時間 |
|---|---|---|
| Analysis | 學習者、ApL 情境、AT4、AI 素養缺口 | 2026 年 12 月 |
| Design | 本課程設計 v2；G-Bot 規格；沙盒規格 | 2026 年 12 月至 2027 年 1 月 |
| Development | 沙盒修改（§12）；工作紙、教師指引、情境題；G-Bot 上線及測試 | 2027 年 1 月至 3 月 |
| Implementation | 工作坊試行（2 節 × 3 小時） | 2027 年 4 月至 5 月（ethics 3 月 31 日批准後） |
| Evaluation | 形成性：專家審閱、小規模試用（3 月）；總結性：§10 | 2027 年 3 月至 6 月 |

相關死線：1 月 18 日 Project Contract；1 月 23／27 日 Session 2 匯報；2 月 28 日 ethics 交導師；3 月 31 日 ethics 批准；6 月 7 日交海報；6 月 30 日交最終報告及產品。

## 12. 試玩沙盒的修改計劃

| 優先 | 修改 | 目的 | 狀態 |
|---|---|---|---|
| 1 | 改為**單關、沒有 Boss**；出口門即通關 | 配合 D-020 | 本輪完成 |
| 1 | 移走 v0.3 的五步循環閘門和規則版 G-Bot（封存於 `archive/`） | 課程本身帶動循環；G-Bot 獨立成 agent | 本輪完成 |
| 1 | 移走「任務分段解鎖」：所有物件和工具一開始已開放；主角設定分「生存」「攻擊」兩個分頁 | 學生自選要測的設計決定，由課程決定節奏 | 本輪完成 |
| 1 | 視覺改為**日系像素風的「測試室」**；外層介面改為 dark mode 藥丸形 | 有測試感、不過份可愛 | 本輪完成 |
| 1 | 所有角色和物件有動畫；文字改為清晰字體；工具列所有物件可拖到畫面，畫面物件拖回工具列即刪除 | 直觀、易讀 | 本輪完成 |
| 延伸 | **規則卡**（如果〔條件…〕就〔效果…〕，和／或，最多 12 張；包括主角變身和以格為單位變大；試玩時記錄觸發） | 給提早完成的學生（§4）；對應 Clickteam 事件編輯器 | 本輪完成（v0.9 改為 v2） |
| 2 | **路線記錄**：記錄試玩者走過的路線，結果畫面顯示路線、停留（≥ 2 秒）和死亡位置，可播放路線 | 地圖和寶物位置類問題的證據（例如「有冇試過向上走」「喺邊度猶豫」） | 本輪完成 |
| 2 | **只試一段**：由指定位置開始試玩 | 配合「只試有分歧的一段」 | 待做 |
| 2 | **版本比較**：並排顯示兩個版本改了哪些項目（多於一項會提示）、兩版的路線地圖和試玩數據；可只計同學試玩 | 支援「每次只改一項」的比較 | 本輪完成 |
| 2 | **作品平台**（分頁）：發佈自己的設計；同學在自己的電腦試玩（只玩一次），玩完可讚好和留言（「我玩到…／我建議…」）；數據和留言回到設計者的版本比較；老師可隱藏留言。雲端版用學校 Google 帳戶登入，同學只看到編號 | 同學試玩不用換位，全班可互相試玩，回饋有記錄而且具體（第二星期「給一項具體回饋」）；讚好不設排行，避免變成人氣比賽 | 本輪完成（雲端現時只作測試；學生使用要 ethics 批准；之前用換位試玩） |
| 3 | **試玩摘要**：一鍵複製死亡、路線、用時，貼到設計紀錄 | 連接設計紀錄 | 待做 |
| 4 | 視乎需要，把 G-Bot 和設計紀錄整合進平台 | 減少切換工具 | 之後才決定 |

## 13. D&E 成品清單

**課程包**　任務簡介；「拆解本關」工作紙；教師指引（兩次示範腳本、時間表、分組與試玩規則）；G-Bot agent 規格及系統指令（示範／撤架模式）；兩人互評及試玩提示卡；設計紀錄；情境題 A／B 及評分準則；前後測問卷。
**科技產品**　GGEdu 試玩沙盒（網頁）；G-Bot（生成式 AI 平台上的 agent）。

## 14. Project Contract 草稿（英文，供修改）

**Project title**　Design, Development and Evaluation of an AI Literacy Workshop with a Game-Mechanics Playtest Sandbox for Senior Secondary Applied Learning Students

**Keywords**　AI literacy; self-regulated learning; game mechanics design; playtesting; generative AI

**Brief description (≈ 90 words)**　This project designs, develops and evaluates a six-hour workshop that teaches AI literacy to Secondary 4 Applied Learning game-design students, many of whom have passive learning habits. Students design a single-level 2D platformer, consult a generative-AI partner ("GG Zai") with their own goals and observations, identify the assumptions behind its suggestions, and test them in a purpose-built web playtest sandbox. Using playtest evidence, students decide whether to adopt, modify or shelve AI suggestions, practising the "Manage AI" competence instead of outsourcing their thinking.

**Methodology outline (≈ 170 words)**　The workshop package (task brief, worksheets, teacher guide, AI-partner specification, scenario tasks) and the GGEdu playtest sandbox are developed with the ADDIE model. The design is guided by the OECD/EC AI Literacy Framework (Engage, Create and Manage AI), Pintrich's (2000) four-phase model of self-regulated learning, and the MDA game-design framework. Formative evaluation includes an expert review by two teachers and a small pilot before implementation. About 30 students then attend two three-hour sessions. Evaluation combines (1) pre/post AI Literacy Questionnaire (Ng et al., 2024) and parallel scenario tasks scored with a four-criterion rubric by two raters; (2) coded AI-partner transcripts and design records showing how students use AI; (3) the MSLQ Metacognitive Self-Regulation subscale and prediction–observation agreement; and (4) the System Usability Scale, semi-structured interviews with six students and the teacher's reflective log. Quantitative data are analysed with Wilcoxon signed-rank tests and effect sizes; qualitative data with thematic analysis.

**Proposed outcomes (≈ 70 words)**　(1) A ready-to-teach AI literacy workshop package for game-design classes; (2) the GGEdu web playtest sandbox; (3) a reusable AI-partner specification that keeps decisions with students; (4) evidence on whether students learn to state their own goals before asking AI, ask contextual questions, identify assumptions in AI suggestions, and use playtest evidence to adopt, modify or shelve them.

## 15. 參考文獻

（AILit 的正式引用格式待在文獻部份核實。）

- Braun, V., & Clarke, V. (2006). Using thematic analysis in psychology. *Qualitative Research in Psychology, 3*(2), 77–101.
- Branch, R. M. (2009). *Instructional design: The ADDIE approach*. Springer.
- Brooke, J. (1996). SUS: A "quick and dirty" usability scale. In P. W. Jordan, B. Thomas, B. A. Weerdmeester, & I. L. McClelland (Eds.), *Usability evaluation in industry* (pp. 189–194). Taylor & Francis.
- European Commission & OECD. (2026). *Empowering learners for the age of AI: An AI literacy framework for primary and secondary education*. OECD Publishing.
- Hunicke, R., LeBlanc, M., & Zubek, R. (2004). MDA: A formal approach to game design and game research. In *Proceedings of the AAAI Workshop on Challenges in Game AI*.
- Ng, D. T. K., Wu, W., Leung, J. K. L., Chiu, T. K. F., & Chu, S. K. W. (2024). Design and validation of the AI literacy questionnaire: The affective, behavioural, cognitive and ethical approach. *British Journal of Educational Technology, 55*(3), 1082–1104.
- Panadero, E. (2017). A review of self-regulated learning: Six models and four directions for research. *Frontiers in Psychology, 8*, 422.
- Pintrich, P. R. (2000). The role of goal orientation in self-regulated learning. In M. Boekaerts, P. R. Pintrich, & M. Zeidner (Eds.), *Handbook of self-regulation* (pp. 451–502). Academic Press.
- Pintrich, P. R., Smith, D. A. F., Garcia, T., & McKeachie, W. J. (1991). *A manual for the use of the Motivated Strategies for Learning Questionnaire (MSLQ)*. University of Michigan.
- UNESCO. (2024). *AI competency framework for students*. UNESCO.
- Wood, D., Bruner, J. S., & Ross, G. (1976). The role of tutoring in problem solving. *Journal of Child Psychology and Psychiatry, 17*(2), 89–100.

## 16. 版本記錄

- **v1**（2026-11-28）擁有人與 GPT：單關任務、兩星期流程、教師示範、一頁設計紀錄、出口門情境題、教師預設 AI 指令。
- **v2**（2026-11-29）Claude：個人學習單位；AILit／Pintrich／MDA／ADDIE；四項學習成果；GGEdu 科技產品（沙盒、G-Bot、設計紀錄）；情境題 A 及評分準則；對話編碼；評估設計；ADDIE 時間表；沙盒修改計劃；成品清單；Project Contract 草稿。
- **v2.1**（2026-11-29）Claude：§4 加入規則卡作延伸活動；§12 更新沙盒進度（動畫、清晰文字、拖放、規則卡）。
- **v2.2**（2026-11-29）Claude：按擁有人意見，規則卡改為 v2（只有條件和效果兩邊、可加多項、和／或、變身和大小；D-031），更新 §4 例子和 §12。
- **v2.3**（2026-11-29）Claude：§12 加入作品平台（D-032）。課堂流程（§6 的同學試玩）暫不改：雲端設定和 ethics 批准後，再決定以作品平台取代或補充換位試玩。
- **v2.4**（2026-11-29）Claude：§12 作品平台加入 Google 登入、讚好和引導式留言（D-033）。§6 課堂流程仍未改。
