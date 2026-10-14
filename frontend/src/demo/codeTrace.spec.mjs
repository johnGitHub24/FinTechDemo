/**
 * 【職責】TRACE-002 前端規格：code-trace.json 與畫面上的 data-trace 一致、純函式輸出正確。
 * 【技巧】純 Node（node:assert），不需瀏覽器或 Vite；npm run test:unit 執行。
 * 掃描 src 下所有 .vue 的靜態 data-trace="..."，每個都必須是 JSON 的 key；JSON 的 action:* 也必須真的被畫面用到。
 * 【概念】後端 TRACE-001 守「key 背後的程式存在」，這裡守「畫面元素對得到 key」；兩邊合起來 hover 才不會指錯。
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const srcDir = path.resolve(__dirname, '..');
const jsonPath = path.resolve(__dirname, '../../public/code-trace.json');

const {
  ACTION_TRACE_KEYS,
  ENTRY_FIRST_LAYER,
  ORDER_STATUSES,
  buildTrace,
  entryKey,
  expectedTraceKeys,
  formatRef,
  layerOf,
  orderTraceKey,
  serviceOfRef
} = await import(pathToFileURL(path.join(__dirname, 'codeTrace.js')).href);

const glossary = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
const { traces } = glossary;
const keys = Object.keys(traces);
const REF_FORMAT = /^com\.fintech\.demo\.[a-z]+(\.[a-z][a-zA-Z0-9]*)*\.[A-Z][A-Za-z0-9]*#[a-z][A-Za-z0-9]*$/;

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`  ok  ${name}`);
}

console.log('TRACE-002 codeTrace.spec');

check('JSON key 與畫面清單完全一致（沒漏、沒多）', () => {
  assert.deepEqual([...keys].sort(), [...expectedTraceKeys()].sort());
});

check('每格 ref 格式為 com.fintech.demo.<svc>...Class#method', () => {
  for (const [key, t] of Object.entries(traces)) {
    assert.ok(t.zh && t.zh.trim(), `${key}: zh 不可空白`);
    assert.ok(t.paths.length > 0, `${key}: 至少一條 path`);
    for (const p of t.paths) {
      for (const ref of p.chain) assert.match(ref, REF_FORMAT, `${key}: ${ref}`);
    }
  }
});

check('第一格分層符合入口種類（HTTP→Controller、KAFKA→Listener、SCHEDULED→Job）', () => {
  for (const [key, t] of Object.entries(traces)) {
    for (const p of t.paths) {
      const want = ENTRY_FIRST_LAYER[p.entry.kind];
      assert.ok(want, `${key}: 未知入口 ${p.entry.kind}`);
      assert.equal(formatRef(p.chain[0]).layer, want, `${key}: ${p.chain[0]}`);
    }
  }
});

check('entry.service 等於第一格所屬服務', () => {
  for (const [key, t] of Object.entries(traces)) {
    for (const p of t.paths) {
      assert.equal(serviceOfRef(p.chain[0]), p.entry.service, `${key}: ${p.chain[0]}`);
    }
  }
});

check('中文字典：用到的入口／類別#方法都有說明，且沒有孤兒', () => {
  const usedEntries = new Set();
  const usedMethods = new Set();
  for (const t of Object.values(traces)) {
    for (const p of t.paths) {
      usedEntries.add(entryKey(p.entry));
      p.chain.forEach((r) => usedMethods.add(r));
    }
  }
  for (const k of usedEntries) assert.ok(glossary.entries?.[k]?.trim(), `entries 缺 "${k}"`);
  for (const r of usedMethods) assert.ok(glossary.methods?.[r]?.trim(), `methods 缺 "${r}"`);
  for (const k of Object.keys(glossary.entries || {})) assert.ok(usedEntries.has(k), `entries 多出沒用到的 "${k}"`);
  for (const r of Object.keys(glossary.methods || {})) assert.ok(usedMethods.has(r), `methods 多出沒用到的 "${r}"`);
});

function vueFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const full = path.join(dir, d.name);
    if (d.isDirectory()) return vueFiles(full);
    return d.name.endsWith('.vue') ? [full] : [];
  });
}

const staticTraces = vueFiles(srcDir).flatMap((file) => {
  const text = fs.readFileSync(file, 'utf8');
  return [...text.matchAll(/(?<![:\w-])data-trace="([^"]+)"/g)].map((m) => ({
    file: path.relative(srcDir, file),
    key: m[1]
  }));
});

check('.vue 裡靜態 data-trace 都存在於 JSON', () => {
  assert.ok(staticTraces.length > 0, '至少要有一個靜態 data-trace');
  for (const { file, key } of staticTraces) {
    assert.ok(traces[key], `${file}: data-trace="${key}" 不在 code-trace.json`);
  }
});

check('每個 action:* 都真的被畫面用到（沒有孤兒 key）', () => {
  const used = new Set(staticTraces.map((s) => s.key));
  for (const k of ACTION_TRACE_KEYS) assert.ok(used.has(k), `${k} 沒有任何 .vue 使用`);
});

check('orderTraceKey：已知狀態對到 key、未知回 null', () => {
  for (const st of ORDER_STATUSES) assert.equal(orderTraceKey(st), `order:${st}`);
  assert.equal(orderTraceKey('FILLED'), null);
  assert.equal(orderTraceKey(undefined), null);
});

check('layerOf 依字尾分層', () => {
  assert.equal(layerOf('OrderController'), 'Controller');
  assert.equal(layerOf('OrderEventConsumer'), 'Listener');
  assert.equal(layerOf('CancelStaleOrdersJob'), 'Job');
  assert.equal(layerOf('RiskClient'), 'Client');
  assert.equal(layerOf('OrderEventPublisher'), 'Publisher');
  assert.equal(layerOf('TradingService'), 'Service');
  assert.equal(layerOf('OrderEntity'), 'Other');
});

check('buildTrace：CANCELLED 列出三個入口，跨服務格子帶服務名', () => {
  const m = buildTrace(traces, 'order:CANCELLED');
  assert.equal(m.key, 'order:CANCELLED');
  assert.deepEqual(m.paths.map((p) => p.kind), ['HTTP', 'SCHEDULED', 'SCHEDULED']);
  assert.equal(m.paths[0].badge, 'DELETE /api/orders/{id}');
  assert.equal(m.paths[2].badge, '排程 fintech.job.cancel-cron');
  const jobPath = m.paths[2];
  assert.equal(jobPath.service, 'job-service');
  assert.equal(jobPath.hops[0].text, 'CancelStaleOrdersJob.run');
  assert.ok(jobPath.hops.some((h) => h.service === 'order-service'), 'job 路徑後半段在 order-service');
});

check('buildTrace：帶字典時入口與每格都有中文；不帶字典時 zh 為空字串', () => {
  const m = buildTrace(traces, 'order:CANCELLED', glossary);
  assert.equal(entryKey(traces['order:CANCELLED'].paths[2].entry), 'job-service SCHEDULED fintech.job.cancel-cron');
  assert.equal(m.paths[2].entryZh, glossary.entries['job-service SCHEDULED fintech.job.cancel-cron']);
  for (const p of m.paths) {
    assert.ok(p.entryZh, `${p.badge} 缺入口中文`);
    for (const h of p.hops) assert.ok(h.zh, `${h.full} 缺中文`);
  }
  assert.equal(buildTrace(traces, 'order:CANCELLED').paths[0].hops[0].zh, '');
});

check('buildTrace：Kafka 入口徽章、查無 key 回 null', () => {
  const m = buildTrace(traces, 'order:ACCEPTED');
  assert.equal(m.paths[1].badge, 'Kafka order-events');
  assert.equal(m.paths[1].hops[0].layer, 'Listener');
  assert.equal(buildTrace(traces, 'order:NOPE'), null);
  assert.equal(buildTrace(null, 'order:PENDING'), null);
});

console.log(`OK TRACE-002 (${passed} checks, ${staticTraces.length} static data-trace)`);
