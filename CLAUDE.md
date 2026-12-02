# FinTechDemo — 專案規則（薄）

繼承：EngineeringOS eos-minimal @ **0.1.29**  
公版：`EngineeringOS/eos-minimal/` · `knowledge/apply-workspace.md`  
權威：[FinTechDemo-SPEC.md](FinTechDemo-SPEC.md)（[`docs/guides/spec.html`](docs/guides/spec.html)）

## 目錄分工

| 目錄 | 用途 | 其他專案？ |
|------|------|------------|
| `scripts/` | **Pure** — JDK 21 → check／bootRun | 可對齊 |
| `demo/` | LOOP／pipeline／doctor（腳本目錄見 `demo/README.md`） | 否 |
| `docs/tools/` | 文件伺服／HTML | 否 |
| 隱藏檔 `.*` | 本機 only | **不上 git**（僅 `.gitignore`） |

## 與公版差異

- Ports：Gateway `8080` · order `8081` · risk `8082` · job `8083` · account `8084` · Vue `5173`
- 業務 MS ≥3：order／risk／account；Gateway；Kafka＋Redis（demo）
- Frontend：Vue 3；DB：H2
- **Compose／Kafka／kind 前先開 Docker Desktop**（SPEC §3.1）
- Pure：`.\scripts\check.ps1` → `.\gradlew.bat :order-service:bootRun`
- Demo：`.\開啟Demo.cmd`（本機）／`.\開啟K8sDemo.cmd`（kind；擇一）；腳本指南 `docs/portals/demo-scripts.html`
- optional-frontend：yes
- **機密＝`.env`：** 根目錄 `env.example`（進 git）＋`scripts/init-env.ps1`；`bootRun`／`demo\*.ps1`（經 `platform-env.ps1`）自動產生並載入；各服務 yml 以 `${APP_JWT_SECRET}`／`${FINTECH_JOB_TOKEN}`／`${DEMO_USER_PASSWORD}` 引用且無預設；compose 讀 `.env`、K8s 由 `start-k8s-demo.ps1` 建 Secret `fintech-secrets`；測試以根 `build.gradle` 的 `testEnv` 注入假值（EOS `security.md` §機密與 `.env` SOP）

## 本專案專屬

- 學習入口：[docs/index.html](docs/index.html) · `.\docs\tools\serve-docs.ps1`
- 地圖／Loop：[learning-map](docs/portals/learning-map.html) · [loop-guide](docs/portals/loop-guide.html)
- **工程規範（SDD／TDD／Harness 三道門）**：[HTML](docs/guides/engineering-norms.html) · 手冊 [第 10 章](docs/portals/handbook.html#ch-norms)
- 黃金對照：`eos-minimal/knowledge/golden-project.md`

## 註解

- comment_verbosity: **detailed**

## Git Remote

- `johnGitHub24`；規範見 eos `專案上船-GitHub.md`
