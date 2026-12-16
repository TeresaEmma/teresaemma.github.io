# 劍橋自動化 線上簽核系統

公司內部的電子簽核網站：送單、各級主管手寫簽名核准或退回、用印、附件下載、通知與稽核紀錄。

- 網頁：放在 GitHub Pages（免費）
- 資料、登入帳號、附件：放在 Supabase（免費方案，專案名稱 `esign`，東京機房）

## 檔案說明

| 檔案 | 用途 | 放到哪裡 |
|---|---|---|
| `index.html` | 網站本體 | GitHub |
| `config.js` | Supabase 連線網址與公開金鑰 | GitHub |
| `logo.png` | 公司標誌 | GitHub |
| `.nojekyll` | 讓 GitHub Pages 直接提供檔案 | GitHub |
| `supabase/setup.sql` | 建立資料表與權限規則 | 貼到 Supabase 的 SQL Editor 執行一次 |
| `supabase/functions/admin-users/index.ts` | 帳號管理程式（新增、停用、重設密碼） | 部署到 Supabase Edge Functions |
| `人員匯入範本.csv` | 批次匯入同仁的範本 | 只當範本，真正的名單不要上傳 |

`config.js` 裡的 anon 金鑰本來就是給網頁公開使用的，資料安全由資料庫的權限規則保護，所以可以放在 GitHub。**service_role（secret）金鑰絕對不要放進任何檔案。**

## 上線步驟

### 1. 設定 Supabase 資料庫（約 5 分鐘）

1. 登入 [supabase.com](https://supabase.com)，打開專案 **esign**。
2. 左側 **Authentication › Sign In / Providers**，把 **Allow new users to sign up** 關掉並儲存（帳號只由管理員建立）。
3. 左側 **SQL Editor › New query**，把 `supabase/setup.sql` 整份貼上，按 **Run**，看到 `Success` 就完成。

### 2. 部署帳號管理程式（約 5 分鐘）

1. 左側 **Edge Functions › Deploy a new function › Via Editor**。
2. 函式名稱填 `admin-users`（一定要一模一樣）。
3. 把 `supabase/functions/admin-users/index.ts` 整份貼上，按 **Deploy function**。

### 3. 把網站放上 GitHub Pages（約 5 分鐘）

1. 在 GitHub 建立新的儲存庫（repository），例如 `esign`。免費帳號要用 GitHub Pages 必須選 **Public**；程式碼裡沒有密碼或員工資料，公開是安全的。
2. 在儲存庫頁面按 **Add file › Upload files**，把 `index.html`、`config.js`、`logo.png`、`.nojekyll`、`README.md` 和 `supabase` 資料夾拖進去，按 **Commit changes**。
   （`.nojekyll` 是隱藏檔，Windows 檔案總管看不到的話可以略過，不影響使用。）
3. 進入 **Settings › Pages**，Source 選 **Deploy from a branch**，Branch 選 `main`、資料夾 `/ (root)`，按 **Save**。
4. 等 1 到 2 分鐘，頁面上方會出現網址，例如 `https://你的帳號.github.io/esign/`，這就是全公司要用的網址。

### 4. 第一次登入

1. 打開網址，畫面會顯示「第一次使用：建立管理員帳號」，設定 admin 的密碼（至少 8 個字元）。
2. 之後用帳號 `admin` 和這個密碼登入。

### 5. 建立同仁帳號

- **一位一位新增**：到「人員管理」按「新增人員」，填姓名、帳號（工號）、初始密碼。
- **批次匯入**：用 Excel 照 `人員匯入範本.csv` 的格式填好（工號、姓名、初始密碼、職稱、Email），另存為「CSV UTF-8」，到「人員管理」按「選擇 CSV 檔匯入」。初始密碼可以用身分證字號，英文字母大小寫都能登入。**這個檔案含有密碼，匯入後請刪除，不要上傳到 GitHub。**
- 同仁第一次登入時，系統會要求改成自己的密碼（至少 8 個字元）。
- 替副總經理、協理、總經理、董事長、總裁、印章管理設定「固定簽核角色」。

## 日常維護

- **每週備份**：admin 登入 › 人員管理 › 匯出備份，把下載的檔案存在公司電腦。附件檔案在 Supabase 的 Storage（`files`），需要時可在 Supabase 後台下載。
- **忘記密碼**：admin 到人員管理找到同仁，在「重設密碼」填新密碼後儲存，同仁下次登入會被要求改密碼。
- **離職**：勾選「停用」，該帳號立刻無法登入，過去的簽核紀錄會保留。
- **更新網站**：在 GitHub 上傳新版的 `index.html` 覆蓋即可，約 1 分鐘後生效。

## 免費方案的限制

- 資料庫 500 MB、附件空間 1 GB，單一附件上限 20 MB。
- 連續 7 天沒有人使用，Supabase 會暫停專案；登入 Supabase 打開專案按 **Restore** 即可恢復，資料不會消失。
- 每則系統內通知（右上角「通知」）也會寄 Email 給該同仁（送件、待簽核、核准、退回、抽回、重新送出、結案、管理員作廢／刪除／編輯／代簽）。同仁要在「人員管理」填了 Email 才會收到信。
- 寄信使用 Edge Function `send-mail` 經 SMTP 寄出，需在 Supabase › Edge Functions › Secrets 設定 `SMTP_HOST`、`SMTP_PORT`（填 465）、`SMTP_USER`、`SMTP_PASS`，選填 `MAIL_FROM`、`APP_URL`。Gmail 請先開啟兩步驟驗證，再用「應用程式密碼」當 `SMTP_PASS`，每日上限約 500 封。

## 安全說明

- 沒登入的人讀不到任何資料；附件只能在登入後透過 5 分鐘有效的下載連結取得。
- 人員名單與簽核角色只有管理員能修改；帳號的新增、停用、重設密碼都在伺服器端檢查管理員身分。
- 已知限制：簽核流程的判斷在瀏覽器端進行。懂技術的同仁理論上可以直接修改單據資料，但每次修改都會在資料庫留下修改人與時間（`kv.updated_by`、`updated_at`）。若之後要用在具法律效力的文件，建議再把核准動作改成伺服器端檢查。
