/**
 * 【職責】TRACE-003 UI Smoke：真瀏覽器操作交易前台，確認 hover 呼叫鏈 tooltip 與 code-trace.json 一致。
 * 【技巧】先 scrollIntoView 再 hover（CodeTraceTip 捲動即收起，避免 puppeteer 自動捲動把 tooltip 關掉）；
 * 每個 tooltip 比對 key、路徑數、第一格 Class.method 都等於 JSON；建單後改用「取消」走完 PENDING → CANCELLED，只需 order-service＋Vite。
 * 【概念】gradlew check 與 Node 規格證明對照表正確；這裡證明使用者真的看得到、而且看到的是對的（真開埠 ≠ check）。
 * 執行：docs/run-ui-smoke.ps1（首次會在 docs/ui-smoke 安裝 puppeteer）
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=');
const baseUrl = (arg('baseUrl') || process.env.SMOKE_BASE_URL || 'http://localhost:5173').replace(/\/$/, '');
const shotsDir = arg('shots');
const headed = process.argv.includes('--headed') || process.env.SMOKE_HEADED === '1';

const { traces } = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '../../frontend/public/code-trace.json'), 'utf8')
);
const shortRef = (ref) => {
  const [fqcn, method] = ref.split('#');
  return `${fqcn.slice(fqcn.lastIndexOf('.') + 1)}.${method}`;
};

const results = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  headless: !headed,
  args: ['--no-sandbox', '--disable-setuid-sandbox'],
  defaultViewport: { width: 1440, height: 1000 },
  slowMo: headed ? 60 : 0
});

async function step(name, fn) {
  try {
    await fn();
    results.push(`${name}=PASS`);
    console.log(`  ok  ${name}`);
  } catch (e) {
    results.push(`${name}=FAIL`);
    throw new Error(`${name}: ${e.message || e}`);
  }
}

try {
  // 無痕 context：一般 context 在「打字登入」後會跳 Chrome 儲存密碼提示，之後頁面收不到任何滑鼠事件（hover 全失效）
  const page = await (await browser.createBrowserContext()).newPage();
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.error('BROWSER:', msg.text());
  });

  // 【技巧】等元素定位穩定（捲動動畫、剛重繪的列），避免 hover 落在移動中的座標
  async function waitStable(el) {
    let prev = null;
    for (let i = 0; i < 20; i++) {
      const cur = JSON.stringify(await el.boundingBox());
      if (cur === prev) return;
      prev = cur;
      await sleep(100);
    }
  }

  async function hoverAndRead(selector, expectKey, shotName) {
    const el = await page.waitForSelector(selector, { visible: true, timeout: 10000 });
    await el.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await waitStable(el);
    // 【技巧】hover 落空（tooltip 未出現）時先移開滑鼠再重試一次；斷言內容不變，只放寬「觸發時機」
    let shown = false;
    for (let attempt = 1; attempt <= 2 && !shown; attempt++) {
      await el.hover();
      shown = await page
        .waitForSelector(`[data-testid="trace-tip"][data-trace-key="${expectKey}"]`, { visible: true, timeout: 2500 })
        .then(() => true, () => false);
      if (!shown) {
        await page.mouse.move(2, 2);
        await sleep(300);
      }
    }
    if (!shown) throw new Error(`${expectKey}: trace-tip 未出現（已重試 2 次）`);
    const tip = await page.$eval('[data-testid="trace-tip"]', (t) => ({
      paths: t.querySelectorAll('.trace-path').length,
      firstHop: t.querySelector('.trace-chain li code')?.textContent.trim(),
      firstHopZh: t.querySelector('.trace-chain li .trace-hop-zh')?.textContent.trim()
    }));
    if (!tip.firstHopZh) {
      throw new Error(`${expectKey}: 第一格沒有中文說明（code-trace.json methods）`);
    }
    const want = traces[expectKey];
    if (tip.paths !== want.paths.length) {
      throw new Error(`${expectKey}: tooltip 顯示 ${tip.paths} 條路徑，JSON 是 ${want.paths.length}`);
    }
    if (tip.firstHop !== shortRef(want.paths[0].chain[0])) {
      throw new Error(`${expectKey}: 第一格 ${tip.firstHop} ≠ ${shortRef(want.paths[0].chain[0])}`);
    }
    if (shotsDir && shotName) {
      fs.mkdirSync(shotsDir, { recursive: true });
      await page.screenshot({ path: path.join(shotsDir, `${shotName}.png`) });
    }
    await page.mouse.move(2, 2);
    await page.waitForSelector('[data-testid="trace-tip"]', { hidden: true, timeout: 2000 });
  }

  await step('login trader1', async () => {
    await page.goto(`${baseUrl}/login`, { waitUntil: 'networkidle2', timeout: 30000 });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle2' });
    for (const [sel, value] of [['input[autocomplete="username"]', 'trader1'], ['input[autocomplete="current-password"]', 'password']]) {
      // 登入頁預設已帶 trader1／password，直接 type 會接在後面變成 trader1trader1
      await page.$eval(sel, (e) => { e.value = ''; e.dispatchEvent(new Event('input', { bubbles: true })); });
      await page.type(sel, value);
    }
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => !!localStorage.getItem('fintech_demo_token'), { timeout: 15000 });
  });

  await step('open /trade', async () => {
    await page.goto(`${baseUrl}/trade`, { waitUntil: 'networkidle2', timeout: 30000 });
    await page.waitForSelector('[data-testid="state-chip-PENDING"]', { timeout: 15000 });
  });

  for (const st of ['PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED']) {
    await step(`hover chip ${st}`, () =>
      hoverAndRead(`[data-testid="state-chip-${st}"]`, `order:${st}`, `chip-${st}`));
  }

  await step('hover btn-create', () => hoverAndRead('[data-testid="btn-create"]', 'action:create', 'btn-create'));

  let newId = '';
  await step('create PENDING', async () => {
    const before = await page.$$eval('[data-testid="btn-cancel"]', (bs) => bs.length);
    await page.click('[data-testid="btn-create"]');
    await page.waitForFunction(
      (n) => document.querySelectorAll('[data-testid="btn-cancel"]').length > n
        || [...document.querySelectorAll('p.ok')].some((p) => p.textContent.includes('已建立')),
      { timeout: 10000 },
      before
    );
    newId = await page.$$eval('[data-testid="btn-cancel"]', (bs) => {
      const ids = bs.map((b) => Number(b.closest('tr').children[1].textContent.trim()));
      return String(Math.max(...ids));
    });
    if (!newId || newId === '-Infinity') throw new Error('建單後找不到可取消的 PENDING 列');
  });

  const rowOf = (id) => `xpath///tr[td[2][normalize-space()="${id}"]]`;

  await step('hover btn-execute / btn-cancel / status PENDING', async () => {
    const row = await page.waitForSelector(rowOf(newId), { timeout: 5000 });
    await row.evaluate((r) => r.setAttribute('data-smoke-row', 'new'));
    await hoverAndRead('tr[data-smoke-row="new"] [data-testid="btn-execute"]', 'action:execute', 'btn-execute');
    await hoverAndRead('tr[data-smoke-row="new"] [data-testid="btn-cancel"]', 'action:cancel', null);
    await hoverAndRead('tr[data-smoke-row="new"] [data-testid="status-cell"]', 'order:PENDING', null);
  });

  await step(`cancel #${newId} → status CANCELLED`, async () => {
    await page.click('tr[data-smoke-row="new"] [data-testid="btn-cancel"]');
    await page.waitForFunction(
      (id) => [...document.querySelectorAll('[data-testid="status-cell"]')].some((td) =>
        td.closest('tr').children[1].textContent.trim() === id && td.textContent.trim() === 'CANCELLED'),
      { timeout: 10000 },
      newId
    );
    const cells = await page.$$('[data-testid="status-cell"]');
    for (const td of cells) {
      const hit = await td.evaluate((e, id) =>
        e.closest('tr').children[1].textContent.trim() === id && e.textContent.trim() === 'CANCELLED', newId);
      if (hit) {
        await td.evaluate((e) => e.setAttribute('data-smoke-cell', 'cancelled'));
        break;
      }
    }
    await hoverAndRead('[data-smoke-cell="cancelled"]', 'order:CANCELLED', 'status-cancelled');
  });

  await step('toggle off → no tooltip', async () => {
    await page.click('[data-testid="toggle-trace"]');
    const chip = await page.$('[data-testid="state-chip-ACCEPTED"]');
    await chip.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await sleep(200);
    await chip.hover();
    await sleep(600);
    if (await page.$('[data-testid="trace-tip"]')) throw new Error('關閉開關後仍出現 tooltip');
    await page.click('[data-testid="toggle-trace"]');
    const on = await page.evaluate(() => localStorage.getItem('fintech.codeTrace.enabled'));
    if (on !== 'true') throw new Error(`開關未還原（localStorage=${on}）`);
  });

  console.log('ALL_UI_SMOKE_OK');
  console.log('劇情: ' + results.join('; '));
} catch (err) {
  console.error('UI_SMOKE_FAILED:', err.message || err);
  if (results.length) console.error('劇情: ' + results.join('; '));
  process.exitCode = 1;
} finally {
  await browser.close();
}
