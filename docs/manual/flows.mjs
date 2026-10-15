/**
 * 【職責】操作手冊的「劇本」：依系統功能順序列出每一步要做的瀏覽器操作、要框起來的畫面元素、旁白文字。
 * 【技巧】run(ctx) 只描述「使用者做什麼」，共用動作（登入、下單、找列）在 build-manual.mjs 的 ctx.ui；
 * callouts 的 selector 找不到就讓產生失敗（畫面改版時手冊不會悄悄過期）；
 * 旁白可寫成 (s) => 字串，s＝執行期抓到的值（訂單 ID、餘額…），避免手冊寫死會漂移的數字。
 * shot：'viewport'（1440×900，標註超出畫面會失敗）或 'full'（整頁）；scrollTo＝截圖前捲到該元素；
 * keepScroll＝截圖前不捲回頂端、不移開滑鼠（hover 提示一捲動或滑鼠離開就收起；其他步驟會先移開滑鼠避免誤觸提示）。
 * 【概念】劇本是唯一真相：截圖、編號紅框、導覽圖、HTML／Markdown 兩份手冊都由它產生；
 * traceKey 指向 frontend/public/code-trace.json，「背後程式」段落直接重用 hover 呼叫鏈的中文說明。
 */

const FORM = '.story-layout > div > div.card:nth-of-type(1)';
const PENDING_CARD = '.story-layout > div > div.card:nth-of-type(2)';
const ALL_CARD = '.story-layout > div > div.card:nth-of-type(3)';

export const meta = {
  title: 'FinTechDemo 操作手冊',
  subtitle: '交易前台 → 風控成交 → 會員後台 → 管理員審計（自動截圖產生）',
  accounts: [
    { user: 'trader1', password: 'password', role: 'USER', note: '一般交易員；種子帳戶 85000 TWD、AAPL 100 股' },
    { user: 'admin', password: 'password', role: 'ADMIN', note: '全站監察；本人帳戶 100000 TWD、無持倉，多一個「審計」頁' }
  ]
};

export const chapters = [
  { id: 'start', title: '開始之前：登入與系統藍圖' },
  { id: 'trade', title: '交易前台（trader1）：一筆訂單的四種命運' },
  { id: 'portal', title: '會員後台：餘額、持倉、交易歷史' },
  { id: 'admin', title: '管理員（admin）：全站監察與審計' }
];

export const steps = [
  {
    id: 'login',
    chapter: 'start',
    title: '登入頁與服務燈號',
    shot: 'full',
    async run({ ui }) {
      await ui.logoutToLogin();
    },
    callouts: [
      { sel: 'input[autocomplete="username"]', text: '帳號欄：預設帶入 trader1；管理員改填 admin' },
      { sel: '.password-field', text: '密碼欄：兩個種子帳號都是 password；右側眼睛圖示可切換顯示' },
      { sel: '.login-card > button', text: '登入：成功後回到你原本想去的頁面（預設交易前台）' },
      { sel: '.login-topo', text: '服務燈號：Order／Risk／Gateway… 各服務的 health；紅燈代表該服務沒啟動' },
      { sel: '.login-blueprint-link', text: '系統運作藍圖、操作手冊（就是本手冊）：不用登入也能看' }
    ],
    purpose: '所有功能都要先登入（JWT）。登入頁同時是「服務是否就緒」的儀表板：先看燈號，再登入。',
    ops: ['開啟 http://localhost:5173/login', '確認服務燈號為綠色（至少 Order 與 Risk）', '輸入帳號、密碼後按「登入」'],
    expect: '登入成功導向「交易前台」，右上角顯示使用者名稱；燈號紅色時先執行 `.\\開啟Demo.cmd` 或 `.\\demo\\doctor-demo.ps1 -Fix`。',
    cases: ['AUTH-001', 'AUTH-002', 'AUTH-003'],
    api: 'POST /api/auth/login'
  },
  {
    id: 'blueprint',
    chapter: 'start',
    title: '系統運作藍圖（免登入）',
    shot: 'viewport',
    async run({ ui }) {
      await ui.goto('/blueprint');
      await ui.page.waitForSelector('#docker-start', { visible: true });
    },
    callouts: [
      { sel: '.blueprint h1', text: '藍圖頁：說明技術導入與系統怎麼跑' },
      { sel: '#docker-start h2', text: 'Docker／本機服務怎麼開：先開 Docker Desktop，再起服務' },
      { sel: '#docker-start .observe-cmd-row', text: '一鍵 `.\\開啟Demo.cmd`，旁邊「複製」可直接貼到 PowerShell' }
    ],
    purpose: '第一次接觸系統時，先用藍圖理解服務拓撲與啟動方式，再回登入頁操作。',
    ops: ['在登入頁點「系統運作藍圖」', '依目錄跳到想看的區塊', '點「回登入」返回'],
    expect: '不需登入即可瀏覽；頁內指令可一鍵複製。',
    cases: [],
    api: '—（純前端頁面）'
  },
  {
    id: 'trade-overview',
    chapter: 'trade',
    title: '交易前台全貌',
    shot: 'full',
    async run({ ui }) {
      await ui.login('trader1');
      await ui.openTrade();
    },
    callouts: [
      { sel: '.app-nav', text: '導覽列：交易前台／系統運作藍圖／會員後台；右側是登入者與登出' },
      { sel: '[data-testid="nav-manual"]', text: '操作手冊：新分頁開啟本手冊，邊看邊操作' },
      { sel: FORM, text: '下單表單：標的、方向、數量、價格（選標的會自動帶入參考價）' },
      { sel: PENDING_CARD, text: '進行中：只列 PENDING，可對自己的單按「成交」或「取消」' },
      { sel: ALL_CARD, text: '我的訂單（含結果）：所有狀態，與會員後台「交易歷史」同一支 API' },
      { sel: '.story-panel', text: '後端過程面板：每次操作後顯示後端經過哪些服務、目前部署階梯' }
    ],
    purpose: '交易前台是主要工作區：左邊下單與看單，右邊即時解說後端發生什麼事。',
    ops: ['登入 trader1', '導覽列點「交易前台」', '需要對照步驟時點導覽列「操作手冊」（新分頁）'],
    expect: (s) => `看到下單表單與兩張訂單表；本次截圖時全部訂單共 ${s.allTotal ?? '?'} 筆。`,
    cases: ['ORDER-008', 'FLOW-001'],
    api: 'GET /api/market/symbols、GET /api/orders?page=&size=&status='
  },
  {
    id: 'hover-trace',
    chapter: 'trade',
    title: '滑過按鈕看程式進入點（hover 呼叫鏈）',
    shot: 'viewport',
    keepScroll: true,
    traceKey: 'action:create',
    async run({ ui }) {
      await ui.openTrade();
      await ui.hover('[data-testid="btn-create"]', 'action:create');
    },
    callouts: [
      { sel: '[data-testid="btn-create"]', text: '把滑鼠停在「送出 PENDING」上' },
      { sel: '[data-testid="trace-tip"]', text: '跳出呼叫鏈：入口（HTTP 方法＋路徑）＋每一格 類別.方法，每一格都有中文說明' }
    ],
    purpose: '教學用：不用翻程式碼就知道按鈕背後走到哪個 Controller／Service。狀態欄與後端過程面板的狀態 chip 也能滑過。',
    ops: ['在交易前台把滑鼠移到「送出 PENDING」、「成交」、「取消」或任一 Status 欄', '提示框可捲動；滑鼠移開或捲動頁面即收起'],
    expect: '提示框內容與 `frontend/public/code-trace.json` 一致（TRACE-001～003 會擋漂移）。',
    cases: ['TRACE-001', 'TRACE-002', 'TRACE-003'],
    api: '—（對照表 `code-trace.json`）'
  },
  {
    id: 'create-pending',
    chapter: 'trade',
    title: '送出 PENDING 訂單',
    shot: 'viewport',
    scrollTo: FORM,
    traceKey: 'action:create',
    async run({ ui, state }) {
      await ui.openTrade();
      state.pendingId = await ui.createOrder({ symbol: 'AAPL', side: 'BUY', quantity: 10 });
      await ui.tagRow(PENDING_CARD, state.pendingId, 'pending-new');
    },
    callouts: [
      { sel: `${FORM} .form-row`, text: '選 AAPL、BUY、數量 10（價格自動帶參考價）' },
      { sel: '[data-testid="btn-create"]', text: '按「送出 PENDING」' },
      { sel: `${FORM} p.ok`, text: '成功訊息「已建立 PENDING 訂單」' },
      { sel: 'tr[data-manual="pending-new"]', text: (s) => `新訂單 #${s.pendingId} 出現在「進行中」，狀態 PENDING` }
    ],
    purpose: '下單只會建立 PENDING 訂單（尚未成交），讓使用者確認後再按「成交」。',
    ops: ['標的選 AAPL、方向 BUY、數量 10', '按「送出 PENDING」'],
    expect: (s) => `出現綠色「已建立 PENDING 訂單」，進行中列表多一筆 #${s.pendingId}。clientOrderId 重複會回 422。`,
    cases: ['ORDER-001', 'ORDER-002'],
    api: 'POST /api/orders'
  },
  {
    id: 'execute-accepted',
    chapter: 'trade',
    title: '成交：風控通過 → ACCEPTED',
    shot: 'full',
    traceKey: 'order:ACCEPTED',
    async run({ ui, state }) {
      await ui.execute(state.pendingId);
      await ui.waitStatus(state.pendingId, 'ACCEPTED');
      await ui.tagRow(ALL_CARD, state.pendingId, 'accepted');
    },
    callouts: [
      { sel: 'tr[data-manual="accepted"] [data-testid="status-cell"]', text: (s) => `#${s.pendingId} 狀態變 ACCEPTED，並從「進行中」移除` },
      { sel: '.story-panel .story-meta', text: '後端過程面板記下這次動作：execute、訂單編號、結果狀態' },
      { sel: '.story-panel .flow-list', text: '逐步列出 Order → Risk → Account 各服務做了什麼' }
    ],
    purpose: '按「成交」時 order-service 同步呼叫 risk-service 檢查；通過就扣現金、更新持倉並改為 ACCEPTED。',
    ops: (s) => [`在「進行中」找到 #${s.pendingId}`, '按「成交」'],
    expect: '狀態 ACCEPTED；會員後台的現金減少、AAPL 持倉增加。',
    cases: ['ORDER-005', 'RISK-001', 'LEDGER-001', 'FLOW-004'],
    api: 'POST /api/orders/{id}/execute'
  },
  {
    id: 'execute-rejected',
    chapter: 'trade',
    title: '成交：風控拒絕 → REJECTED',
    shot: 'full',
    traceKey: 'order:REJECTED',
    async run({ ui, state }) {
      await ui.openTrade();
      state.rejectedId = await ui.createOrder({ symbol: 'AAPL', side: 'BUY', quantity: 500 });
      await ui.execute(state.rejectedId);
      await ui.waitStatus(state.rejectedId, 'REJECTED');
      await ui.tagRow(ALL_CARD, state.rejectedId, 'rejected');
    },
    callouts: [
      { sel: 'tr[data-manual="rejected"]', text: (s) => `#${s.rejectedId}：AAPL 買 500 股，名目金額約 75000，超過單筆上限 50000` },
      { sel: 'tr[data-manual="rejected"] [data-testid="status-cell"]', text: '狀態 REJECTED（終態，不能再成交或取消）' },
      { sel: '.story-panel .flow-list', text: '後端過程面板：Risk 那一格轉紅，原因 notional exceeds max 50000' }
    ],
    purpose: '風控規則：名目金額不可超過上限（預設 50000），買單還不能超過現金；不通過就 REJECTED，不扣錢。',
    ops: ['下單 AAPL、BUY、數量 500', '在「進行中」對這筆按「成交」'],
    expect: '狀態 REJECTED，現金與持倉不變。',
    cases: ['ORDER-006', 'RISK-003', 'RISK-002'],
    api: 'POST /api/orders/{id}/execute'
  },
  {
    id: 'cancel',
    chapter: 'trade',
    title: '取消 PENDING → CANCELLED',
    shot: 'full',
    traceKey: 'order:CANCELLED',
    async run({ ui, state }) {
      await ui.openTrade();
      state.cancelId = await ui.createOrder({ symbol: 'TSLA', side: 'BUY', quantity: 2 });
      await ui.cancel(state.cancelId);
      await ui.waitStatus(state.cancelId, 'CANCELLED');
      await ui.tagRow(ALL_CARD, state.cancelId, 'cancelled');
    },
    callouts: [
      { sel: 'tr[data-manual="cancelled"] [data-testid="status-cell"]', text: (s) => `#${s.cancelId} 狀態 CANCELLED` },
      { sel: '.story-panel .story-meta', text: '後端過程面板記下 cancel 動作' }
    ],
    purpose: '尚未成交的訂單可以撤回。只有 PENDING 能取消；超過 30 分鐘仍 PENDING 也會被排程自動取消。',
    ops: ['下單 TSLA、BUY、數量 2', '在「進行中」對這筆按紅色「取消」'],
    expect: '狀態 CANCELLED；已 ACCEPTED／REJECTED 的單再取消會回 422。',
    cases: ['ORDER-007', 'STALE-001', 'FLOW-005'],
    api: 'DELETE /api/orders/{id}'
  },
  {
    id: 'validation-error',
    chapter: 'trade',
    title: '輸入錯誤時的提示',
    shot: 'viewport',
    scrollTo: FORM,
    async run({ ui, state }) {
      await ui.openTrade();
      state.validationError = await ui.createOrderExpectError({ symbol: 'AAPL', side: 'BUY', quantity: 0 });
    },
    callouts: [
      { sel: `${FORM} .form-row > div:nth-child(3)`, text: '數量填 0' },
      { sel: `${FORM} p.error`, text: (s) => `後端驗證失敗，紅字顯示「${s.validationError}」` }
    ],
    purpose: '欄位驗證在後端（Bean Validation）：前端只顯示後端回的訊息，訊息文字可在 DTO 或 ValidationMessages.properties 自訂。',
    ops: ['數量改成 0', '按「送出 PENDING」'],
    expect: (s) => `不建單，紅字「${s.validationError}」（HTTP 400）。`,
    cases: ['ORDER-003', 'ORDER-004', 'ORDER-012'],
    api: 'POST /api/orders（400）'
  },
  {
    id: 'portal-trader',
    chapter: 'portal',
    title: '會員後台（trader1）',
    shot: 'full',
    async run({ ui, state }) {
      await ui.goto('/portal');
      await ui.page.waitForSelector('[data-testid="status-cell"]', { visible: true });
      Object.assign(state, await ui.page.evaluate(() => {
        const cards = [...document.querySelectorAll('.story-layout > div > div.card')];
        const aapl = [...cards[1].querySelectorAll('tbody tr')].find((tr) => tr.children[0].textContent.trim() === 'AAPL');
        return {
          cash: cards[0].querySelector('p')?.textContent.trim(),
          aaplQty: aapl ? aapl.children[1].textContent.trim() : '0'
        };
      }));
    },
    callouts: [
      { sel: '.story-layout > div > div.card:nth-of-type(1)', text: (s) => `餘額：目前 ${s.cash}（種子 85000，每次成交會變）` },
      { sel: '.story-layout > div > div.card:nth-of-type(2)', text: (s) => `持倉：AAPL ${s.aaplQty} 股（種子 100 股＋已成交買單）` },
      { sel: '.story-layout > div > div.card:nth-of-type(3)', text: '交易歷史：與交易前台「我的訂單（含結果）」同一支 API，可換頁' }
    ],
    purpose: '對帳用：確認剛才的成交真的反映在現金與持倉，被拒絕／取消的單不影響帳戶。',
    ops: ['導覽列點「會員後台」'],
    expect: '餘額、持倉、歷史都是登入者自己的帳。',
    cases: ['ACCOUNT-001', 'LEDGER-004', 'ORDER-008'],
    api: 'GET /api/accounts/me、GET /api/positions、GET /api/orders'
  },
  {
    id: 'admin-trade',
    chapter: 'admin',
    title: '管理員的交易前台：全站訂單',
    shot: 'full',
    async run({ ui, state }) {
      await ui.openTrade();
      state.leftPendingId = await ui.createOrder({ symbol: 'TSLA', side: 'BUY', quantity: 1 });
      await ui.login('admin');
      await ui.openTrade();
      await ui.tagRow(PENDING_CARD, state.leftPendingId, 'other-pending');
    },
    callouts: [
      { sel: '.warn-banner', text: 'ADMIN 提示：列表是全站訂單，成交記在下單者帳上' },
      { sel: '.user-chip', text: '右上角標示 admin ·ADMIN；導覽列多出「審計」' },
      { sel: 'tr[data-manual="other-pending"] .owner-chip', text: (s) => `#${s.leftPendingId} 擁有者是 trader1：他人訂單整列淡黃底、擁有者標籤橘色` },
      { sel: 'tr[data-manual="other-pending"] td:last-child', text: '他人的 PENDING 單只顯示「他人訂單」，不能代為成交或取消（admin 自己的 MSFT 單才有按鈕）' }
    ],
    purpose: '角色權限（RBAC）：ADMIN 看得到全站訂單，但只能操作自己的單。',
    ops: ['（腳本先以 trader1 留一筆 PENDING）', '登出，改用 admin／password 登入', '進入交易前台'],
    expect: '看到黃色 ADMIN 提示；他人訂單淡黃底且沒有操作按鈕，admin 本人的種子單（MSFT）可以成交／取消。',
    cases: ['FLOW-002', 'FLOW-007'],
    api: 'GET /api/orders（ADMIN＝全站，含 username）'
  },
  {
    id: 'audit',
    chapter: 'admin',
    title: '審計頁（僅 ADMIN）',
    shot: 'viewport',
    async run({ ui }) {
      await ui.goto('/portal/audit');
      await ui.page.waitForSelector('.audit-time', { visible: true });
    },
    callouts: [
      { sel: 'a[href="/portal/audit"]', text: '導覽列「審計」：只有 ADMIN 看得到' },
      { sel: 'main.page .card table thead', text: '每筆操作的時間、使用者、動作、資源與細節' },
      { sel: 'main.page .card table tbody tr:first-child', text: '最新的操作紀錄（剛才的下單／成交／取消都會留痕）' }
    ],
    purpose: '稽核軌跡：誰在什麼時間對哪筆訂單做了什麼。一般使用者直接打網址也會被導回會員後台。',
    ops: ['以 admin 登入', '導覽列點「審計」'],
    expect: '列出最近 20 筆審計紀錄，時間以本機 yyyy-mm-dd hh:mm:ss 顯示。',
    cases: ['FLOW-002'],
    api: 'GET /api/audit-logs'
  },
  {
    id: 'portal-admin',
    chapter: 'admin',
    title: '管理員的會員後台：本人帳戶 vs 全站歷史',
    shot: 'full',
    async run({ ui }) {
      await ui.goto('/portal');
      await ui.page.waitForSelector('[data-testid="status-cell"]', { visible: true });
    },
    callouts: [
      { sel: '.warn-banner', text: '提示：上方餘額／持倉是 admin 本人，下方歷史是全站' },
      { sel: '.story-layout > div > div.card:nth-of-type(1)', text: 'admin 本人餘額（種子 100000）' },
      { sel: '.story-layout > div > div.card:nth-of-type(2)', text: 'admin 沒有持倉；要對 AAPL 請用 trader1' },
      { sel: '.story-layout > div > div.card:nth-of-type(3)', text: '交易歷史（全站監察）：含 trader1 的訂單' }
    ],
    purpose: '避免 Demo 時對錯帳：ADMIN 的帳戶與全站訂單分開標示。',
    ops: ['以 admin 登入', '導覽列點「會員後台」'],
    expect: 'admin 餘額不受 trader1 成交影響。',
    cases: ['FLOW-007'],
    api: 'GET /api/accounts/me、GET /api/positions、GET /api/orders'
  }
];
