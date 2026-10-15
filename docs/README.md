# docs/

> **推版前先看**：[文件完整度.md](文件完整度.md)  
> **瀏覽入口**：[index.html](index.html)（可直接雙擊；Swagger／原始檔頁內預覽需 `.\docs\tools\serve-docs.ps1` → :5500）  
> **操作手冊**：[manual/操作手冊.html](manual/操作手冊.html)（`.\docs\run-manual.ps1` 重產；前台 :5173 導航「操作手冊」按鈕直接開，由 `frontend/vite-manual-docs.js` 提供 `/manual/`）· 技術原理 [manual/截圖技術指導手冊.html](manual/截圖技術指導手冊.html)

| 類型 | 路徑 | 說明 |
|------|------|------|
| 權威規格 | 根目錄 `FinTechDemo-SPEC.md` | 產品／Phase |
| 互動教學 | Vite `/blueprint` | Docker／K8s Mermaid、複製指令 |
| 靜態 HTML | `docs/**/*.html` | 書櫃、k8s-tips、stages |
| 可貼 MD | `docs/architecture/*.md` | Redmine／GitHub |
| 源稿（本機） | `docs/_md/` | gitignore → `generate-docs-html.ps1` |
| 操作手冊 | `docs/manual/` | 劇本 `flows.mjs` → 截圖＋導覽圖＋HTML／MD（產物，勿手改） |

連結一律**相對路徑**（雙擊 `file://` 與 serve 都要能開）；勿寫 `/docs/...` 或 `D:\...`。

勿維護第二份相同指令長文；改 SPA 或 `demo/platform-run.properties`。
