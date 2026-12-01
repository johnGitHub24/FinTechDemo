/**
 * 【職責】Demo 連結與頂欄／快捷面板設定（單一來源）。
 * 【技巧】nav 分 kind=external｜spa｜panel；SPA 用 path，禁止 target=_blank 開需登入頁。
 * 【概念】「總是出問題」常見於：新分頁無 JWT、Audit 非 ADMIN、觀測服務未起卻無提示。
 */
const env = import.meta.env || {};

export const demoLinks = {
  frontend: 'http://localhost:5173',
  login: 'http://localhost:5173/login',
  trade: 'http://localhost:5173/trade',
  portal: 'http://localhost:5173/portal',
  audit: 'http://localhost:5173/portal/audit',
  blueprint: 'http://localhost:5173/blueprint',
  grafana: env.VITE_GRAFANA_URL || 'http://localhost:3000/d/fintechdemo-overview/fintechdemo-overview?orgId=1',
  prometheusUi: env.VITE_PROMETHEUS_URL || 'http://localhost:9090',
  locust: env.VITE_LOCUST_URL || 'http://localhost:8089',
  gatewayHealth: 'http://localhost:8080/actuator/health',
  orderHealth: 'http://localhost:8081/actuator/health',
  orderSwagger: 'http://localhost:8081/swagger-ui/index.html',
  orderOpenApi: 'http://localhost:8081/v3/api-docs',
  orderH2: 'http://localhost:8081/h2-console/',
  orderPrometheus: 'http://localhost:8081/actuator/prometheus',
  riskHealth: 'http://localhost:8082/actuator/health',
  riskCheck: 'http://localhost:5173/demo/risk-check.html',
  jobHealth: 'http://localhost:8083/actuator/health',
  accountHealth: 'http://localhost:8084/actuator/health',
  accountMe: 'http://localhost:5173/demo/account-me.html',
  docsIndex: 'http://127.0.0.1:5500/docs/index.html',
  docsK8sCompleteGuide: 'http://127.0.0.1:5500/docs/guides/k8s-complete-guide.html',
  docsDemoFlow: 'http://127.0.0.1:5500/docs/portals/demo-flow.html',
  docsHandbook: 'http://127.0.0.1:5500/docs/portals/handbook.html',
  docsSwagger: 'http://127.0.0.1:5500/docs/portals/swagger.html',
  docsCodeGraphic: 'http://127.0.0.1:5500/docs/portals/codeGraphic.html',
  docsJavadoc: 'http://127.0.0.1:5500/docs/javadoc/index.html',
  docsTestUnit: 'http://127.0.0.1:5500/docs/portals/test-reports.html#unit',
  docsTestIntegration: 'http://127.0.0.1:5500/docs/portals/test-reports.html#integration',
  // 同源相對路徑：Vite manualDocs 外掛把 /manual/* 對到 docs/manual（換埠／K8s 前台都不必改）
  manual: '/manual/操作手冊.html',
  manualGuide: '/manual/截圖技術指導手冊.html',
  // public/docs/glossary.html（EOS §完整性 C8：頂欄最前）
  glossary: '/docs/glossary.html'
};

const MANUAL_START_HINT =
  'Vite 前台（:5173）才有 /manual；手冊重產：.\\docs\\run-manual.ps1（Docker 前台映像不含手冊）';

/**
 * 頂欄按鈕。
 * kind: external＝先探測再開；spa＝router；panel＝展開 Demo 快捷
 */
export const navDemoButtons = [
  {
    id: 'glossary',
    label: '名詞小辭典',
    kind: 'external',
    href: demoLinks.glossary,
    probe: demoLinks.glossary,
    hint: '本倉專有名詞白話表（連結列最前）',
    startHint: 'npm run dev（Vite）後開 /docs/glossary.html；權威 docs/名詞小辭典.md'
  },
  {
    id: 'manual',
    label: '操作手冊',
    kind: 'external',
    href: demoLinks.manual,
    probe: demoLinks.manual,
    hint: '自動截圖操作手冊（新分頁）：每一步怎麼點、看哪裡',
    startHint: MANUAL_START_HINT
  },
  {
    id: 'grafana',
    label: 'Grafana',
    kind: 'external',
    href: demoLinks.grafana,
    probe: 'http://localhost:3000/login',
    hint: '需 docker compose --profile monitoring',
    startHint: '.\\開啟Demo.cmd（Loop：含 monitoring）'
  },
  {
    id: 'prometheus',
    label: 'Prometheus',
    kind: 'external',
    href: demoLinks.prometheusUi,
    probe: 'http://localhost:9090/-/healthy',
    hint: '需 monitoring（ensure 會拉起）',
    startHint: '.\\開啟Demo.cmd'
  },
  {
    id: 'locust',
    label: '壓測 UI',
    kind: 'external',
    href: demoLinks.locust,
    probe: 'http://localhost:8089/',
    hint: 'Locust Web UI',
    startHint: '.\\開啟Demo.cmd'
  },
  {
    id: 'k8s',
    label: 'K8s 教學',
    kind: 'external',
    href: demoLinks.docsK8sCompleteGuide,
    probe: demoLinks.docsK8sCompleteGuide,
    hint: 'K8s 完整教學 HTML（三條路線·兩套大樓·一鍵跑通）',
    startHint: '.\\docs\\tools\\serve-docs.ps1 或 .\\開啟Demo.cmd'
  },
  {
    id: 'docker',
    label: 'Docker',
    kind: 'panel',
    panelTab: 'docker',
    hint: '展開 Demo 面板 → Docker／Redis 指令分頁'
  },
  {
    id: 'demo',
    label: 'Demo 快捷',
    kind: 'panel',
    panelTab: 'links',
    hint: '展開下方快捷面板（Trade／Health／Docs）'
  }
];

export const loginDemoGroups = [
  {
    title: '前端頁面',
    items: [
      { label: 'Trade', spaPath: '/trade', needLogin: true },
      { label: 'Portal', spaPath: '/portal', needLogin: true },
      { label: 'Audit', spaPath: '/portal/audit', needLogin: true, needAdmin: true },
      { label: '藍圖', spaPath: '/blueprint' },
      { label: 'Docker／Redis', panelTab: 'docker', hint: '切到本面板 Docker 分頁' },
      { label: '藍圖·K8s', spaPath: '/blueprint#k8s-intellij' },
      { label: '藍圖·K8s 驗證', spaPath: '/blueprint#k8s-verify' }
    ]
  },
  {
    title: 'Order ★ :8081',
    items: [
      { label: 'Health', href: demoLinks.orderHealth },
      { label: 'Swagger', href: demoLinks.orderSwagger },
      { label: 'OpenAPI', href: demoLinks.orderOpenApi },
      { label: 'H2 Console', href: demoLinks.orderH2 },
      { label: 'Prometheus', href: demoLinks.orderPrometheus }
    ]
  },
  {
    title: 'Risk ★ :8082',
    items: [
      { label: 'Health', href: demoLinks.riskHealth },
      { label: 'Risk Check', href: demoLinks.riskCheck }
    ]
  },
  {
    title: '其他後端',
    items: [
      { label: 'Gateway', href: demoLinks.gatewayHealth },
      { label: 'Job', href: demoLinks.jobHealth },
      { label: 'Account', href: demoLinks.accountHealth },
      { label: 'Account Me', href: demoLinks.accountMe }
    ]
  },
  {
    title: '觀測／壓測',
    items: [
      {
        label: 'Grafana',
        href: demoLinks.grafana,
        probe: 'http://localhost:3000/login',
        startHint: '.\\開啟Demo.cmd'
      },
      {
        label: 'Prometheus',
        href: demoLinks.prometheusUi,
        probe: 'http://localhost:9090/-/healthy',
        startHint: '.\\開啟Demo.cmd'
      },
      {
        label: 'Locust',
        href: demoLinks.locust,
        probe: 'http://localhost:8089/',
        startHint: '.\\開啟Demo.cmd'
      }
    ]
  },
  {
    title: '學習文件',
    items: [
      { label: '名詞小辭典', href: demoLinks.glossary, probe: demoLinks.glossary, startHint: 'Vite public/docs/glossary.html' },
      { label: '操作手冊', href: demoLinks.manual, probe: demoLinks.manual, startHint: MANUAL_START_HINT },
      {
        label: '截圖技術指導',
        href: demoLinks.manualGuide,
        probe: demoLinks.manualGuide,
        startHint: MANUAL_START_HINT
      },
      {
        label: 'K8s 完整教學',
        href: demoLinks.docsK8sCompleteGuide,
        probe: demoLinks.docsK8sCompleteGuide,
        startHint: '.\\docs\\tools\\serve-docs.ps1 或 .\\開啟Demo.cmd'
      },
      { label: 'Docs', href: demoLinks.docsIndex, probe: demoLinks.docsIndex },
      { label: 'Demo 流程', href: demoLinks.docsDemoFlow },
      { label: '學習手冊', href: demoLinks.docsHandbook },
      { label: 'Swagger 靜態', href: demoLinks.docsSwagger },
      { label: 'codeGraphic', href: demoLinks.docsCodeGraphic },
      {
        label: 'Javadoc',
        href: demoLinks.docsJavadoc,
        probe: demoLinks.docsJavadoc,
        startHint: '.\\開啟Demo.cmd（會跑 serve-docs／aggregateJavadoc）'
      },
      {
        label: '單元測試',
        href: demoLinks.docsTestUnit,
        probe: 'http://127.0.0.1:5500/docs/portals/test-reports.html',
        startHint: '.\\開啟Demo.cmd（缺報表會自動 gradlew test）'
      },
      {
        label: '整合測試',
        href: demoLinks.docsTestIntegration,
        probe: 'http://127.0.0.1:5500/docs/portals/test-reports.html',
        startHint: '.\\開啟Demo.cmd（缺報表會自動 gradlew test）'
      }
    ]
  }
];

export const NEXT_PATH_KEY = 'fintech_demo_next_path';

export const ENSURE_SERVICES_CMD =
  '.\\開啟Demo.cmd';

/** K8s 一鍵（與本機擇一）：先停本機 → kind → port-forward :18080 → Vite */
export const ENSURE_K8S_CMD =
  '.\\開啟K8sDemo.cmd';

/**
 * 是否為 K8s 前台模式（start-k8s-demo 設 VITE_API_TARGET=…:18080）。
 * 【概念】燈號／一鍵確保指令應跟著 API 目標切換，勿在 K8s 下複製 開啟Demo.cmd。
 */
export function isK8sFrontendMode() {
  const t = String(env.VITE_API_TARGET || '');
  return /:18080\b/.test(t);
}

export function getEnsureServicesCmd() {
  return isK8sFrontendMode() ? ENSURE_K8S_CMD : ENSURE_SERVICES_CMD;
}
