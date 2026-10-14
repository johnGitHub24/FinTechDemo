/**
 * 【職責】依 flows.mjs 劇本自動操作真瀏覽器、截圖並加上編號紅框，產出導覽圖與兩份操作手冊（HTML＋Markdown）。
 * 【技巧】新訂單 ID 從 POST /api/orders 的回應取得（不猜列表順序）；狀態變化用 waitForFunction 等條件成立（不寫死 sleep）；
 * 紅框是暫時注入頁面的絕對定位 div，截完就移除，不改前端原始碼；任何一步失敗就存 _fail 截圖並結束，不輸出半套手冊。
 * 【概念】手冊＝可重跑的產物：畫面改版後重跑一次就更新，selector 對不上會直接失敗，手冊不會悄悄過期（真開埠 ≠ check）。
 * 執行：docs/run-manual.ps1（puppeteer 共用 docs/ui-smoke/node_modules）
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { meta, chapters, steps } from './flows.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '../..');
const requireFromSmoke = createRequire(path.resolve(__dirname, '../ui-smoke/package.json'));
const pptrModule = requireFromSmoke('puppeteer');
const puppeteer = pptrModule.default ?? pptrModule;

const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=');
const baseUrl = (arg('baseUrl') || process.env.MANUAL_BASE_URL || 'http://localhost:5173').replace(/\/$/, '');
const headed = process.argv.includes('--headed');
const outDir = __dirname;
const shotsDir = path.join(outDir, 'shots');
const htmlFile = path.join(outDir, '操作手冊.html');
const mdFile = path.join(outDir, '操作手冊.md');

const FORM = '.story-layout > div > div.card:nth-of-type(1)';
const PENDING_CARD = '.story-layout > div > div.card:nth-of-type(2)';
const ALL_CARD = '.story-layout > div > div.card:nth-of-type(3)';

const codeTrace = JSON.parse(fs.readFileSync(path.join(projectRoot, 'frontend/public/code-trace.json'), 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const resolve = (v, s) => (typeof v === 'function' ? v(s) : v);
const nextFrames = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

// ---------- 瀏覽器操作 ----------

/**
 * 【職責】劇本可用的共用動作（登入、下單、成交、取消、找列、hover）。
 * 【技巧】所有動作都等「看得到的結果」才返回，劇本不用自己處理時序。
 */
function createUi(page, state) {
  async function setInput(sel, value) {
    await page.waitForSelector(sel, { visible: true });
    await page.$eval(sel, (el) => {
      el.value = '';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.type(sel, value);
  }

  async function rowAction(id, testid, urlTest) {
    await ui.tagRow(PENDING_CARD, id, `act-${id}`);
    const [resp] = await Promise.all([
      page.waitForResponse((r) => urlTest(r.url(), r.request().method()), { timeout: 15000 }),
      page.click(`tr[data-manual="act-${id}"] [data-testid="${testid}"]`)
    ]);
    if (!resp.ok()) throw new Error(`${testid} #${id} HTTP ${resp.status()}`);
    await page.waitForNetworkIdle({ idleTime: 300, timeout: 10000 }).catch(() => {});
  }

  async function submitOrder({ symbol, side, quantity }) {
    await page.select(`${FORM} .form-row > div:nth-child(1) select`, symbol);
    await page.select(`${FORM} .form-row > div:nth-child(2) select`, side);
    await setInput(`${FORM} .form-row > div:nth-child(3) input`, String(quantity));
    const [resp] = await Promise.all([
      page.waitForResponse((r) => /\/api\/orders$/.test(r.url()) && r.request().method() === 'POST', { timeout: 15000 }),
      page.click('[data-testid="btn-create"]')
    ]);
    return resp;
  }

  const ui = {
    page,
    async goto(p) {
      await page.goto(`${baseUrl}${p}`, { waitUntil: 'networkidle2', timeout: 30000 });
    },
    async logoutToLogin() {
      await ui.goto('/login');
      await page.evaluate(() => {
        localStorage.clear();
        sessionStorage.clear();
        localStorage.setItem('fintech.codeTrace.enabled', 'true');
      });
      await page.reload({ waitUntil: 'networkidle2' });
      await page.waitForSelector('.login-card .login-topo', { visible: true });
      await sleep(1500);
      state.user = '';
    },
    async login(user) {
      await ui.logoutToLogin();
      await setInput('input[autocomplete="username"]', user);
      await setInput('input[autocomplete="current-password"]', 'password');
      await page.click('.login-card > button');
      await page.waitForFunction(() => location.pathname !== '/login' && !!localStorage.getItem('fintech_demo_token'), { timeout: 15000 });
      state.user = user;
    },
    async openTrade() {
      await ui.goto('/trade');
      await page.waitForSelector('[data-testid="btn-create"]', { visible: true });
      await page.waitForFunction((f) => document.querySelectorAll(`${f} select option`).length > 0, { timeout: 10000 }, FORM);
      await page.waitForNetworkIdle({ idleTime: 300, timeout: 10000 }).catch(() => {});
      state.allTotal = await page.$eval(ALL_CARD, (c) => (c.querySelector('p.muted')?.textContent.match(/total (\d+)/) || [])[1]);
    },
    /** 建單成功回傳新訂單 ID，並確認它出現在「進行中」。 */
    async createOrder(order) {
      const resp = await submitOrder(order);
      if (!resp.ok()) throw new Error(`下單失敗 HTTP ${resp.status()}`);
      const { id } = await resp.json();
      await page.waitForSelector(`${FORM} p.ok`, { visible: true });
      await page.waitForFunction(
        (card, oid) => [...document.querySelectorAll(`${card} tbody tr`)].some((tr) => tr.children[1]?.textContent.trim() === oid),
        { timeout: 10000 }, PENDING_CARD, String(id)
      );
      return String(id);
    },
    /** 預期後端驗證失敗：回傳畫面上的紅字。 */
    async createOrderExpectError(order) {
      const resp = await submitOrder(order);
      if (resp.status() !== 400) throw new Error(`預期 400，實際 HTTP ${resp.status()}`);
      const el = await page.waitForSelector(`${FORM} p.error`, { visible: true });
      return el.evaluate((e) => e.textContent.trim());
    },
    execute: (id) => rowAction(id, 'btn-execute', (u, m) => m === 'POST' && u.endsWith(`/api/orders/${id}/execute`)),
    cancel: (id) => rowAction(id, 'btn-cancel', (u, m) => m === 'DELETE' && u.endsWith(`/api/orders/${id}`)),
    async waitStatus(id, status) {
      await page.waitForFunction(
        (card, oid, st) => [...document.querySelectorAll(`${card} tbody tr`)].some((tr) =>
          tr.children[1]?.textContent.trim() === oid && tr.querySelector('[data-testid="status-cell"]')?.textContent.trim() === st),
        { timeout: 15000 }, ALL_CARD, id, status
      );
    },
    /** 在指定表格找到 ID 那一列並標上 data-manual，供 callout selector 使用。 */
    async tagRow(card, id, tag) {
      const ok = await page.evaluate((c, oid, t) => {
        document.querySelectorAll(`[data-manual="${t}"]`).forEach((e) => e.removeAttribute('data-manual'));
        const tr = [...document.querySelectorAll(`${c} tbody tr`)].find((r) => r.children[1]?.textContent.trim() === oid);
        if (tr) tr.setAttribute('data-manual', t);
        return !!tr;
      }, card, id, tag);
      if (!ok) throw new Error(`找不到訂單 #${id} 的列（${card}）`);
    },
    /** 【技巧】捲動後等兩個 animation frame 再 hover：scroll 事件非同步派送，晚到會觸發 CodeTraceTip「捲動即收起」。 */
    async hover(sel, traceKey) {
      const el = await page.waitForSelector(sel, { visible: true });
      await el.evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await nextFrames(page);
      await el.hover();
      await page.waitForSelector(`[data-testid="trace-tip"][data-trace-key="${traceKey}"]`, { visible: true, timeout: 3000 });
      await sleep(250);
    }
  };
  return ui;
}

/**
 * 【職責】在頁面上畫編號紅框（截完即移除）。
 * 【技巧】座標＝getBoundingClientRect＋scroll，用絕對定位疊在最上層、pointer-events:none 不影響 hover。
 * @return missing＝找不到或不可見；outside＝viewport 截圖時超出可視範圍（會被裁掉）
 */
function drawCallouts(items, viewportOnly) {
  document.getElementById('__manual_anno')?.remove();
  const layer = document.createElement('div');
  layer.id = '__manual_anno';
  layer.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;z-index:2147483647;pointer-events:none';
  document.body.appendChild(layer);
  const missing = [];
  const outside = [];
  items.forEach((sel, i) => {
    const el = document.querySelector(sel);
    const r = el?.getBoundingClientRect();
    if (!r || r.width === 0 || r.height === 0) {
      missing.push(sel);
      return;
    }
    if (viewportOnly && (r.top < 0 || r.bottom > window.innerHeight)) outside.push(sel);
    const x = r.left + window.scrollX;
    const y = r.top + window.scrollY;
    const box = document.createElement('div');
    box.style.cssText = `position:absolute;left:${x - 4}px;top:${y - 4}px;width:${r.width + 8}px;height:${r.height + 8}px;`
      + 'border:3px solid #ff3b30;border-radius:8px;box-shadow:0 0 0 2px rgba(255,255,255,.65),0 0 14px rgba(255,59,48,.55)';
    const badge = document.createElement('div');
    badge.textContent = String(i + 1);
    badge.style.cssText = `position:absolute;left:${Math.max(2, x - 16)}px;top:${Math.max(2, y - 16)}px;width:28px;height:28px;`
      + 'border-radius:50%;background:#ff3b30;color:#fff;font:700 15px/28px system-ui,sans-serif;text-align:center;'
      + 'box-shadow:0 1px 4px rgba(0,0,0,.5);border:2px solid #fff';
    layer.append(box, badge);
  });
  return { missing, outside };
}

async function capture(page, step, file) {
  if (!step.keepScroll) {
    await page.mouse.move(2, 2);
    await page.waitForSelector('[data-testid="trace-tip"]', { hidden: true, timeout: 2000 });
  }
  if (step.scrollTo) {
    await page.$eval(step.scrollTo, (e) => {
      e.scrollIntoView({ block: 'start' });
      window.scrollBy(0, -90);
    });
  } else if (!step.keepScroll) {
    await page.evaluate(() => window.scrollTo(0, 0));
  }
  await sleep(150);
  const { missing, outside } = await page.evaluate(drawCallouts, step.callouts.map((c) => c.sel), step.shot !== 'full');
  if (missing.length) throw new Error(`標註元素找不到（畫面改版？）：${missing.join(' | ')}`);
  if (outside.length) throw new Error(`標註元素在截圖範圍外（改 shot: 'full' 或 scrollTo）：${outside.join(' | ')}`);
  await page.screenshot({ path: file, fullPage: step.shot === 'full' });
  await page.evaluate(() => document.getElementById('__manual_anno')?.remove());
}

// ---------- 呼叫鏈（重用 code-trace.json 的中文） ----------

function entryKey(e) {
  const detail = e.kind === 'HTTP' ? `${e.method} ${e.path}`
    : e.kind === 'KAFKA' ? e.topic
      : e.kind === 'SCHEDULED' ? (e.property || e.every) : '';
  return detail ? `${e.service} ${e.kind} ${detail}` : '';
}

function traceInfo(key) {
  const t = codeTrace.traces[key];
  if (!t) throw new Error(`traceKey ${key} 不在 code-trace.json`);
  return {
    zh: t.zh,
    paths: t.paths.map((p) => {
      const k = entryKey(p.entry);
      return {
        entry: k,
        entryZh: codeTrace.entries[k] || '',
        hops: p.chain.map((ref) => {
          const [fqcn, m] = ref.split('#');
          return { short: `${fqcn.slice(fqcn.lastIndexOf('.') + 1)}.${m}`, zh: codeTrace.methods[ref] || '' };
        })
      };
    })
  };
}

// ---------- 輸出：HTML ----------

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const inline = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');
const CIRCLED = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫';

function stepNo(st) {
  const ci = chapters.findIndex((c) => c.id === st.chapter);
  const si = steps.filter((x) => x.chapter === st.chapter).indexOf(st);
  return `${ci + 1}.${si + 1}`;
}

const STATE_LINKS = [
  { st: 'PENDING', step: 'create-pending' },
  { st: 'ACCEPTED', step: 'execute-accepted' },
  { st: 'REJECTED', step: 'execute-rejected' },
  { st: 'CANCELLED', step: 'cancel' }
];

function overviewHtml(results) {
  const rows = chapters.map((c, ci) => {
    const nodes = steps.filter((s) => s.chapter === c.id).map((s) => {
      const r = results[s.id];
      return `<a class="ov-node" href="#step-${s.id}"><img src="shots/${r.file}" alt=""><span><b>${stepNo(s)}</b> ${esc(s.title)}</span></a>`;
    }).join('<span class="ov-arrow">→</span>');
    return `<div class="ov-chapter"><div class="ov-ch-title">${ci + 1}. ${esc(c.title)}</div><div class="ov-steps">${nodes}</div></div>`;
  }).join('<div class="ov-down">↓</div>');
  const sl = (st) => STATE_LINKS.find((x) => x.st === st);
  const sn = (st) => `<a class="st st-${st.toLowerCase()}" href="#step-${sl(st).step}">${st}</a>`;
  const state = `<div class="ov-state"><div class="ov-ch-title">訂單狀態機（點狀態跳到對應步驟）</div>
    <div class="st-grid">${sn('PENDING')}<div class="st-arrows"><span>成交・風控通過 →</span><span>成交・風控拒絕 →</span><span>取消／逾時排程 →</span></div>
    <div class="st-ends">${sn('ACCEPTED')}${sn('REJECTED')}${sn('CANCELLED')}</div></div></div>`;
  return `<section id="overview"><h2>導覽圖</h2><p class="muted">依系統功能順序排列；點任一縮圖跳到該步驟說明。</p>${rows}${state}</section>`;
}

function traceHtml(key) {
  const t = traceInfo(key);
  const paths = t.paths.map((p, i) => `<div class="tr-path"><div class="tr-entry"><span class="tag">${i === 0 ? '主路徑' : `路徑 ${i + 1}`}</span><code>${esc(p.entry)}</code>${p.entryZh ? `<div class="zh">${esc(p.entryZh)}</div>` : ''}</div>
    <ol>${p.hops.map((h) => `<li><code>${esc(h.short)}</code>${h.zh ? `<div class="zh">${esc(h.zh)}</div>` : ''}</li>`).join('')}</ol></div>`).join('');
  return `<details class="trace"><summary>背後程式（hover 呼叫鏈 <code>${esc(key)}</code>）</summary><p>${esc(t.zh)}</p>${paths}</details>`;
}

function stepHtml(st, r, s) {
  const callouts = st.callouts.map((c, i) => `<li><span class="num">${i + 1}</span>${inline(resolve(c.text, s))}</li>`).join('');
  const ops = resolve(st.ops, s).map((o) => `<li>${inline(o)}</li>`).join('');
  const cases = st.cases.length ? st.cases.map((c) => `<span class="case">${esc(c)}</span>`).join(' ') : '<span class="muted">—</span>';
  return `<article class="step" id="step-${st.id}">
  <h3><span class="no">${stepNo(st)}</span>${esc(st.title)}</h3>
  <p class="purpose">${inline(resolve(st.purpose, s))}</p>
  <a class="shot" href="shots/${r.file}" target="_blank"><img src="shots/${r.file}" alt="${esc(st.title)}" loading="lazy"></a>
  <div class="cols">
    <div><h4>畫面標註</h4><ol class="callouts">${callouts}</ol></div>
    <div><h4>操作步驟</h4><ol>${ops}</ol><h4>預期結果</h4><p>${inline(resolve(st.expect, s))}</p>
      <h4>API／驗收案例</h4><p><code>${esc(st.api)}</code></p><p>${cases}</p></div>
  </div>
  ${st.traceKey ? traceHtml(st.traceKey) : ''}
</article>`;
}

function renderHtml(results, s, info) {
  const toc = chapters.map((c, ci) => `<li><a href="#ch-${c.id}">${ci + 1}. ${esc(c.title)}</a><ol>${steps.filter((x) => x.chapter === c.id)
    .map((x) => `<li><a href="#step-${x.id}">${stepNo(x)} ${esc(x.title)}</a></li>`).join('')}</ol></li>`).join('');
  const body = chapters.map((c, ci) => `<section class="chapter" id="ch-${c.id}"><h2>${ci + 1}. ${esc(c.title)}</h2>
    ${steps.filter((x) => x.chapter === c.id).map((x) => stepHtml(x, results[x.id], s)).join('\n')}</section>`).join('\n');
  const accounts = meta.accounts.map((a) => `<tr><td><code>${esc(a.user)}</code></td><td><code>${esc(a.password)}</code></td><td>${esc(a.role)}</td><td>${esc(a.note)}</td></tr>`).join('');
  return `<!doctype html>
<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(meta.title)}</title>
<style>
:root{--bg:#0f1720;--card:#16212d;--line:#26384a;--fg:#e6edf3;--muted:#8b9cb3;--acc:#4da3ff;--red:#ff3b30}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.7 "Microsoft JhengHei","Noto Sans TC",system-ui,sans-serif}
.wrap{max-width:1180px;margin:0 auto;padding:24px}a{color:var(--acc)}code{background:#0b1218;border:1px solid var(--line);border-radius:4px;padding:0 5px;font-size:.88em}
header.cover{border-bottom:1px solid var(--line);margin-bottom:16px}header.cover h1{margin:.2em 0 0}.muted{color:var(--muted)}
nav.toc{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:8px 20px;margin:16px 0}nav.toc ol ol{font-size:.92em}
table.acc{border-collapse:collapse;width:100%;margin:8px 0 20px}table.acc td,table.acc th{border:1px solid var(--line);padding:6px 10px;text-align:left}
#overview{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px 20px;margin:20px 0}
.ov-chapter{border:1px dashed var(--line);border-radius:10px;padding:10px 12px}.ov-ch-title{font-weight:700;margin-bottom:8px}
.ov-steps{display:flex;flex-wrap:wrap;align-items:center;gap:6px}.ov-arrow,.ov-down{color:var(--acc);font-weight:700;font-size:20px}.ov-down{text-align:center;line-height:1.6}
.ov-node{display:flex;flex-direction:column;width:170px;background:#0b1218;border:1px solid var(--line);border-radius:8px;overflow:hidden;text-decoration:none;color:var(--fg);font-size:13px}
.ov-node:hover{border-color:var(--acc)}.ov-node img{width:100%;height:96px;object-fit:cover;object-position:top}.ov-node span{padding:4px 8px}
.ov-state{margin-top:14px;border:1px dashed var(--line);border-radius:10px;padding:10px 12px}
.st-grid{display:flex;align-items:center;gap:14px}.st-arrows{display:flex;flex-direction:column;gap:14px;color:var(--muted);font-size:13px}.st-ends{display:flex;flex-direction:column;gap:8px}
.st{display:inline-block;padding:4px 14px;border-radius:999px;font-weight:700;text-decoration:none;color:#fff}.st-pending{background:#b7791f}.st-accepted{background:#2f855a}.st-rejected{background:#c53030}.st-cancelled{background:#4a5568}
.chapter>h2{border-left:5px solid var(--acc);padding-left:10px;margin-top:40px}
.step{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px 20px;margin:18px 0}
.step h3{margin:0 0 4px}.step .no{display:inline-block;background:var(--acc);color:#04111f;border-radius:6px;padding:0 8px;margin-right:8px;font-size:.9em}
.purpose{color:#c9d6e3}.shot img{width:100%;border:1px solid var(--line);border-radius:8px;display:block}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:20px}@media(max-width:860px){.cols{grid-template-columns:1fr}}
h4{margin:12px 0 4px;color:var(--acc)}ol.callouts{list-style:none;padding-left:0}ol.callouts li{margin:6px 0;display:flex;gap:8px}
.num{flex:none;width:24px;height:24px;border-radius:50%;background:var(--red);color:#fff;font-weight:700;font-size:13px;text-align:center;line-height:24px}
.case{display:inline-block;background:#0b1218;border:1px solid var(--line);border-radius:999px;padding:0 10px;font-size:12px;margin:2px 0}
details.trace{margin-top:10px;background:#0b1218;border:1px solid var(--line);border-radius:8px;padding:8px 12px}details.trace summary{cursor:pointer;font-weight:700}
.tr-path{margin:8px 0}.tr-entry .tag{background:var(--acc);color:#04111f;border-radius:4px;padding:0 6px;margin-right:6px;font-size:12px}.zh{color:var(--muted);font-size:13px}
footer{color:var(--muted);font-size:13px;border-top:1px solid var(--line);margin-top:40px;padding-top:12px}
</style></head><body><div class="wrap">
<header class="cover"><h1>${esc(meta.title)}</h1><p class="muted">${esc(meta.subtitle)}</p>
<p class="muted">產生時間 ${esc(info.when)} · 環境 <code>${esc(baseUrl)}</code> · 截圖由 <code>docs/run-manual.ps1</code> 自動操作瀏覽器取得</p></header>
<h2>帳號</h2><table class="acc"><tr><th>帳號</th><th>密碼</th><th>角色</th><th>說明</th></tr>${accounts}</table>
${overviewHtml(results)}
<nav class="toc"><h2>目錄</h2><ol>${toc}</ol></nav>
${body}
<footer><p>重新產生：先 <code>.\\開啟Demo.cmd</code>（或至少 order／risk／account bootRun＋Vite），再執行 <code>.\\docs\\run-manual.ps1</code>。劇本在 <code>docs/manual/flows.mjs</code>；畫面元素改名時產生會失敗並留下 <code>shots/_fail-*.png</code>。</p>
<p>訂單 ID、餘額等數字是本次執行時抓到的值，每次重跑會不同；要回到種子狀態請重啟服務（H2 記憶體庫）。</p></footer>
</div></body></html>`;
}

// ---------- 輸出：Markdown ----------

function renderMd(results, s, info) {
  const L = [];
  L.push(`# ${meta.title}`, '', `> ${meta.subtitle}`, '', `產生時間 ${info.when} · 環境 \`${baseUrl}\` · 由 \`docs/run-manual.ps1\` 自動截圖產生（HTML 版：[操作手冊.html](操作手冊.html)）`, '');
  L.push('## 帳號', '', '| 帳號 | 密碼 | 角色 | 說明 |', '|------|------|------|------|');
  meta.accounts.forEach((a) => L.push(`| \`${a.user}\` | \`${a.password}\` | ${a.role} | ${a.note} |`));
  L.push('', '## 導覽圖', '', '![導覽圖](shots/00-overview.png)', '', '```mermaid', 'flowchart LR');
  chapters.forEach((c, ci) => {
    L.push(`  subgraph C${ci + 1}["${ci + 1}. ${c.title}"]`);
    const ids = steps.filter((x) => x.chapter === c.id);
    ids.forEach((x) => L.push(`    ${x.id.replace(/-/g, '_')}["${stepNo(x)} ${x.title}"]`));
    if (ids.length > 1) L.push(`    ${ids.map((x) => x.id.replace(/-/g, '_')).join(' --> ')}`);
    L.push('  end');
  });
  L.push(`  ${chapters.map((_, ci) => `C${ci + 1}`).join(' --> ')}`, '```', '');
  L.push('## 目錄', '');
  chapters.forEach((c, ci) => {
    L.push(`${ci + 1}. ${c.title}`);
    steps.filter((x) => x.chapter === c.id).forEach((x) => L.push(`   - [${stepNo(x)} ${x.title}](#${anchor(`${stepNo(x)} ${x.title}`)})`));
  });
  chapters.forEach((c, ci) => {
    L.push('', `## ${ci + 1}. ${c.title}`);
    steps.filter((x) => x.chapter === c.id).forEach((st) => {
      L.push('', `### ${stepNo(st)} ${st.title}`, '', resolve(st.purpose, s), '', `![${st.title}](shots/${results[st.id].file})`, '', '**畫面標註**', '');
      st.callouts.forEach((cl, i) => L.push(`${CIRCLED[i]} ${resolve(cl.text, s)}  `));
      L.push('', '**操作步驟**', '');
      resolve(st.ops, s).forEach((o, i) => L.push(`${i + 1}. ${o}`));
      L.push('', `**預期結果**：${resolve(st.expect, s)}`, '', `**API**：\`${st.api}\`　**驗收案例**：${st.cases.length ? st.cases.map((x) => `\`${x}\``).join(' ') : '—'}`);
      if (st.traceKey) {
        const t = traceInfo(st.traceKey);
        L.push('', '<details><summary>背後程式（hover 呼叫鏈 <code>' + st.traceKey + '</code>）</summary>', '', t.zh, '');
        t.paths.forEach((p, i) => {
          L.push(`- **${i === 0 ? '主路徑' : `路徑 ${i + 1}`}** \`${p.entry}\`${p.entryZh ? ` — ${p.entryZh}` : ''}`);
          p.hops.forEach((h, j) => L.push(`  ${j + 1}. \`${h.short}\`${h.zh ? ` — ${h.zh}` : ''}`));
        });
        L.push('', '</details>');
      }
    });
  });
  L.push('', '---', '', '重新產生：先 `.\\開啟Demo.cmd`，再 `.\\docs\\run-manual.ps1`。劇本：`docs/manual/flows.mjs`。訂單 ID、餘額為執行當下的值。', '');
  return L.join('\n');
}

/** GitHub 標題錨點規則：去標點、每個空白各換成一個 -（不合併，「通過 → X」會變成 --）。 */
function anchor(text) {
  return text.trim().toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').replace(/\s/g, '-');
}

// ---------- 主流程 ----------

const browser = await puppeteer.launch({
  headless: !headed,
  args: ['--no-sandbox', '--disable-setuid-sandbox'],
  defaultViewport: { width: 1440, height: 900 },
  slowMo: headed ? 40 : 0
});
const state = {};
const results = {};
let current = null;
try {
  fs.mkdirSync(shotsDir, { recursive: true });
  for (const f of fs.readdirSync(shotsDir)) if (f.endsWith('.png')) fs.unlinkSync(path.join(shotsDir, f));
  // 無痕 context：一般 context 在「打字登入」後會跳 Chrome 儲存密碼提示，之後頁面收不到任何滑鼠事件（hover 全失效）
  const page = await (await browser.createBrowserContext()).newPage();
  page.on('console', (m) => { if (m.type() === 'error') console.error('  BROWSER:', m.text()); });
  const ui = createUi(page, state);
  let n = 1;
  for (const st of steps) {
    current = { st, page };
    const file = `${String(n).padStart(2, '0')}-${st.id}.png`;
    await st.run({ ui, state });
    await capture(page, st, path.join(shotsDir, file));
    results[st.id] = { file };
    console.log(`  ok  ${stepNo(st)} ${st.title} → shots/${file}`);
    n += 1;
  }
  current = null;

  const info = { when: new Date().toLocaleString('zh-TW', { hour12: false }) };
  fs.writeFileSync(htmlFile, renderHtml(results, state, info), 'utf8');
  const ov = await page.browserContext().newPage();
  await ov.goto(pathToFileURL(htmlFile).href, { waitUntil: 'load' });
  await (await ov.$('#overview')).screenshot({ path: path.join(shotsDir, '00-overview.png') });
  fs.writeFileSync(mdFile, renderMd(results, state, info), 'utf8');
  console.log(`MANUAL_OK ${steps.length} steps → ${path.relative(projectRoot, htmlFile)} ＋ ${path.relative(projectRoot, mdFile)}`);
} catch (err) {
  console.error('MANUAL_FAILED:', current ? `${current.st.id}: ` : '', err.message || err);
  if (current) await current.page.screenshot({ path: path.join(shotsDir, `_fail-${current.st.id}.png`), fullPage: true }).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
}
