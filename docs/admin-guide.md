# 管理介面使用指南

網址：<https://www.wenxuanxu.uk/admin/>

管理介面是一個以 GitHub API 直接讀寫倉庫的輕量 CMS；沒有伺服器、沒有資料庫、沒有月費服務。所有公開內容都以 commit 形式寫入 `WenxuanXu-source.github.io`，再由 GitHub Actions 自動建置與部署。

---

## 一、登入

1. 前往 GitHub → Settings → Developer settings → **Fine-grained personal access tokens** → Generate new token。
2. **Repository access** 選 *Only select repositories*，只勾選 `WenxuanXu-source.github.io`。
3. **Repository permissions** 只給 **Contents: Read and write**（Metadata 會自動為 Read）。
4. 將 token 貼入登入框。系統會先驗證 `/user` 與倉庫寫入權限，通過後才保存。
5. Token 只存於**本分頁的 sessionStorage**，關閉分頁或按 Sign out 即清除；不會寫入 localStorage、原始碼或設定檔。登入後不會再顯示完整 token。

> 安全限制：GitHub Pages 沒有伺服器端認證。此介面是「可信任的個人工具」，不是傳統的伺服器 CMS。請勿在公用電腦登入，也不要將 token 貼給他人。

---

## 二、介面概覽

| 欄目 | 用途 |
| --- | --- |
| Dashboard | 統計、近期文章、捷徑、連線狀態、待處理排程 |
| Posts | 全部文章、草稿、排程；搜尋與篩選；新增、編輯、刪除 |
| Collections | 文集 CRUD、文章加入／移出、文集內閱讀次序 |
| Tags | 標籤 CRUD、改名（會同步更新所有文章） |
| Media Library | 圖片與 PDF 上傳、預覽、複製網址、刪除 |
| Front Page | 三個語言版本的首頁獨立編輯 |
| Curriculum Vitae | 三個語言版本的履歷與 PDF 附件 |
| Online Resources | 三個語言版本的資源目錄 |
| Statistics | 內容統計與分析服務入口 |
| Settings | 網站名稱、預設語言／主題、頁尾、預設封面、分析 token |

---

## 三、發佈一篇文章

1. 按 **New post**。
2. 輸入標題；slug 會自動產生，也可手動修改。slug 只允許文字、數字與連字號（可用中文、日文）。
3. 選擇文章語言。**文章不會被自動翻譯**；一種語言一篇文章。讀者切換介面語言時，只會改變導覽與介面文字；正文語言不變，各介面版本仍以未加語言前綴的網址作為 canonical。
4. 手動填寫 **Created** 與 **Published** 日期。系統**不會**預填任何日期；文章可能寫於 2024 年而發表於 2026 年，兩者互相獨立。
5. 選擇一個或多個標籤與文集；可在輸入框直接輸入新標籤，發佈時會自動加入標籤登記表。
6. 選擇 Visibility：Public，或 Unlisted（只有知道網址的人能讀，且不會列入列表、搜尋、RSS、sitemap）。
7. 選擇封面圖（或使用預設封面），填寫摘要（可留空自動生成）。
8. 在 **Markdown / Visual** 之間切換編輯：
   - Markdown 模式以原文為準，支援公式、註腳、表格、程式碼。
   - Visual 模式所見即所得；切換回 Markdown 時會自動轉換。
   - 若轉換可能丟失結構，介面會顯示警告並提供「Restore previous Markdown」。
   - 註腳定義在 Visual 模式下自動保留；其文字請在 Markdown 模式編輯。
9. **Preview** 會以公開文章相同的排版預覽。
10. **Publish** 會 commit 到 `main`，GitHub Actions 約一至兩分鐘內更新網站。

### 草稿與排程

- **Save draft**：儲存在本瀏覽器的 IndexedDB，不會上傳，也不會公開。
- 編輯過程中會自動暫存；分頁關閉前會嘗試再存一次。
- **Schedule**：只把文章以「排程」狀態留在本機。GitHub Pages 是靜態託管，沒有能在瀏覽器關閉後讀取本機資料的排程器，因此**到期時請開啟該草稿並按 Publish**。管理介面會明確提示這一點，不會假裝能自動發佈。
- 公開倉庫在免費方案下是公開的，所以未發表內容**不會**被 commit。請勿手動把草稿檔案放進 `content/posts/`；建置前驗證會阻止這樣做。
- 草稿只存在單一瀏覽器；清除網站資料會失去草稿。可在 **Settings → Local drafts and backups** 匯出 JSON，或下載個別刪除備份，再清除網站資料。請勿把瀏覽器當作唯一備份。

### 更新、下架與刪除

- **Update published**：以目前編輯內容覆蓋公開版本，並自動更新 `updatedAt`。
- **Unpublish**：從倉庫刪除公開檔案，但先在本機保留一份草稿；該網址會失效。
- **Delete essay**：刪除文章；已發表者會先在本機備份，Git 歷史亦保留舊版。
- 下架或刪除時，系統會一併檢查三個語言的首頁精選與所有文集次序，並把該 slug 移除；這會各產生一個 commit。若此步驟因網路問題未完成，頁面只會顯示警告，佈署不會中斷，可到 **Front Page** 或 **Collections** 手動移除。

---

## 四、媒體庫

- 支援 JPG／PNG／WebP／GIF／SVG／PDF。
- 圖片上限 12 MB、PDF 上限 25 MB；不接受執行檔。
- 圖片會盡量在瀏覽器內縮放與重新壓縮（最長邊 2400 px）。
- SVG 會先移除 script、事件屬性與不安全連結。
- 檔案存於 `public/uploads/YYYY/MM/`，公開網址為 `/uploads/…`。
- 刪除檔案前請確認沒有文章仍引用該網址；刪除不會自動改寫引用。
- 上傳後 GitHub Pages 需要重新部署；管理介面預覽會暫時讀取 GitHub raw 檔案。

---

## 五、首頁、履歷與資源

### Front Page

- 三個語言版本完全獨立，內容不必互為翻譯。
- 可編輯：kicker、主標題、簡介（行內 Markdown）、肖像、肖像替代文字、About（Markdown）、研究興趣、精選文章、精選文集、精選資源、欄目次序。
- 未選精選文章時，首頁自動顯示最新文章。
- 空白的欄目會自動省略。
- 儲存後按「Preview saved page」查看已部署版本的實際頁面。

### Curriculum Vitae

- 可自由新增、改名、排序、刪除欄目；沒有固定模板。
- 每欄以 Markdown / Visual 編輯。
- 欄目 id 用於錨點（例如 `/cv/#education`）；改名不會改 id。
- PDF 是獨立附件，可上傳、替換、移除；三個語言可各自使用不同 PDF。
- PDF 區塊提供線上檢視與下載。

### Online Resources

- 三個語言版本的類別與條目各自獨立。
- 類別可新增、改名、說明、排序、刪除（仍有條目時會阻止刪除）。
- 條目欄位：名稱、URL、說明、類別、標籤、語言、圖片、備註、收錄日期、精選。
- 所有變更先在頁面暫存，按 **Save resources** 才 commit。
- 首頁精選資源以資源 id 連結；刪除資源前請先從首頁移除。

---

## 六、標籤與文集

- **Tags**：新增、改名、刪除。改名或刪除會逐篇更新引用該標籤的文章，因此會產生多個 commit；完成後請確認列表。
- **Collections**：建立、改名、說明、刪除；在 Manage 中可加入／移出文章並調整文集內次序。刪除文集不會刪除文章，但會從文章與首頁精選中移除該文集 id。

---

## 七、設定與分析

- 網站名稱、顯示名稱、聯絡電郵、GitHub、預設語言、預設主題、預設封面、三語網站名稱／顯示名稱、三語描述與頁尾文字。
- 預設語言影響首次訪客的根網址；預設主題只影響沒有儲存偏好的訪客。
- **Cloudflare Web Analytics**：填入 token 後才會載入 beacon；留空即完全停用。網站不依賴分析服務。流量數字留在 Cloudflare，管理介面只提供入口，不捏造訪客數據。

---

## 八、錯誤處理

| 訊息 | 意思 | 處理 |
| --- | --- | --- |
| Token was rejected | 401：token 無效、過期或撤銷 | 重新建立 token |
| Does not have the required permission | 403：缺少 Contents 寫入權限 | 修改 token 權限 |
| Repository or file not found | 404：token 看不到倉庫，或檔案已被刪除 | 檢查 token 的 repository access |
| File changed on GitHub | 409／422：檔案 SHA 已變 | 按 Refresh 重新載入再編輯 |
| Rate limit | 429／403：API 次數用盡 | 稍後再試；個人使用一般不應觸及 |
| Network error | 無法連上 GitHub | 檢查網絡後重試 |

發生衝突時不要盲目覆寫；先 Refresh，確認對方變更，再重新套用你的修改。

---

## 九、部署與網域（一次性）

1. GitHub → Settings → Pages → **Source: GitHub Actions**。
2. **Custom domain** 設為 `www.wenxuanxu.uk`，儲存；憑證就緒後勾選 **Enforce HTTPS**。
3. DNS：`www` CNAME → `wenxuanxu-source.github.io`；apex 保留 GitHub Pages 的 A 記錄以轉向 `www`。
4. 推送 `main` 後，Actions 依序執行內容驗證、型別檢查、建置、部署；任何一步失敗都不會上線。CI 以 `Asia/Hong_Kong` 解讀只有日期的 `publishedAt`；若你從其他時區發文，請調整 `deploy.yml` 的 `TZ`。
5. 不要移除 `CNAME`（根目錄與 `public/` 各一份），也不要任意改動 DNS。

若 Pages 仍設為「Deploy from a branch」，第一次 Actions 部署會在 deploy 步驟失敗；把 Source 改為 **GitHub Actions** 後重新執行即可。

---

## 十、安全與備份摘要

- Token 僅存 sessionStorage；登出即清除。
- 文章 HTML 不直接注入頁面；Markdown 渲染停用原始 HTML，並過濾危險連結。
- 管理頁設 `noindex` 與 Content-Security-Policy，並限制 API 連線來源。
- 刪除／下架會在瀏覽器留下本機備份；Git 提交歷史是主要版本紀錄。
- 未發表內容永不 commit；公開倉庫不會看到草稿。
- 網站沒有留言功能，這是刻意設計。
