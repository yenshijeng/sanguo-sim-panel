# sanguo-sim-panel

LunaTalk「三國立志傳」三欄全接管面板（第一階段：個人生涯、仕官、帶兵）。從修仙面板改寫而來，所有數值由面板計算，AI 只負責敘事。

- `index.html`：面板本體（GitHub Pages：https://yenshijeng.github.io/sanguo-sim-panel/）。直接開網址會進入**展示模式**，可以先看版面與創角。
- `loader/loader.js`：放進角色卡版面規則的載入器原始碼（掛載點 `[[SZ_PANEL]]`，狀態區塊 `[[SZS]]`，事件區塊 ```` ```szs ````，協定 `lizhi/v1`）。
- `loader/rules.json`：由 `tools/build-rules.js` 產生的版面規則。
- `js/data/`：官階（ranks）、五維與特技（stats）、六種出身（origins，對應世界書 401–406）、進階創角（adv）、184–234 年表（timeline）、紀事卷（codex）。
- `js/engine.js`：狀態、事件套用、研習、隱居、升遷、老化與死亡。

第一階段沒有勢力經營與攻城地圖。沒有內建圖片：立繪與兵器坐騎圖由免費生圖服務即時產生，失敗時顯示文字。
