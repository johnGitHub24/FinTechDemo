/**
 * 【職責】hover 呼叫鏈的純函式：畫面 key 清單、類別分層、入口徽章、把 code-trace.json 組成 tooltip 內容。
 * 【技巧】不碰 DOM／Vue，Node（codeTrace.spec.mjs）與瀏覽器共用同一份；對照表只從 /code-trace.json 來。
 * 【概念】前端只負責「哪個畫面元素對到哪個 key」；key 背後的程式路徑由後端各模組的反射＋整合測試守住。
 */

/** 與後端 OrderStatus 列舉一致（TRACE-001 由 Java 反射檢查每個狀態都有 trace）。 */
export const ORDER_STATUSES = ['PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED'];

/** 交易前台按鈕：送出 PENDING／成交／取消。 */
export const ACTION_TRACE_KEYS = ['action:create', 'action:execute', 'action:cancel'];

/** 入口種類 → 呼叫鏈第一格應該是哪一層（反了代表對照表寫錯）。 */
export const ENTRY_FIRST_LAYER = { HTTP: 'Controller', KAFKA: 'Listener', SCHEDULED: 'Job' };

const LAYER_RULES = [
  [/Controller$/, 'Controller'],
  [/(Consumer|Listener)$/, 'Listener'],
  [/Job$/, 'Job'],
  [/Client$/, 'Client'],
  [/Publisher$/, 'Publisher'],
  [/Service$/, 'Service']
];

/**
 * 【職責】前台畫面上會出現的全部 trace key（訂單狀態＋按鈕）。
 * 【概念】codeTrace.spec 要求這份清單與 code-trace.json 的 key 完全一致：沒漏、沒多。
 */
export function expectedTraceKeys() {
  return [...ORDER_STATUSES.map((s) => `order:${s}`), ...ACTION_TRACE_KEYS];
}

/** 【職責】訂單狀態 → data-trace key；未知狀態回 null（畫面就不掛 hover）。 */
export function orderTraceKey(status) {
  return ORDER_STATUSES.includes(status) ? `order:${status}` : null;
}

/** 【職責】依類別名稱字尾判斷分層，tooltip 用不同顏色標示。 */
export function layerOf(className) {
  const hit = LAYER_RULES.find(([re]) => re.test(className));
  return hit ? hit[1] : 'Other';
}

/** 【職責】由套件名推回服務名：com.fintech.demo.risk.* → risk-service。 */
export function serviceOfRef(ref) {
  const m = /^com\.fintech\.demo\.([a-z]+)\./.exec(ref);
  return m ? `${m[1]}-service` : '';
}

/**
 * 【職責】把 "完整類別名#方法" 拆成 tooltip 一格。
 * 【技巧】只顯示簡短類別名＋方法，完整名稱留在 full 給 title 屬性。
 */
export function formatRef(ref) {
  const [fqcn, method] = ref.split('#');
  const className = fqcn.slice(fqcn.lastIndexOf('.') + 1);
  return {
    full: ref,
    className,
    method,
    text: `${className}.${method}`,
    layer: layerOf(className),
    service: serviceOfRef(ref)
  };
}

/** 【職責】入口徽章文字：HTTP 方法＋路徑／Kafka topic／排程 property。 */
export function entryBadge(entry) {
  if (entry.kind === 'HTTP') return `${entry.method} ${entry.path}`;
  if (entry.kind === 'KAFKA') return `Kafka ${entry.topic}`;
  if (entry.kind === 'SCHEDULED') return `排程 ${entry.property}`;
  return entry.kind;
}

/**
 * 【職責】入口在 entries 字典的 key：「服務 種類 細節」，如 order-service HTTP POST /api/orders。
 * 【概念】與 Java CodeTraceMap#entryKey 同規則；同一個排程 property 在不同服務是不同入口，所以帶服務名。
 */
export function entryKey(entry) {
  const detail = { HTTP: `${entry.method} ${entry.path}`, KAFKA: entry.topic, SCHEDULED: entry.property }[entry.kind];
  return detail ? `${entry.service} ${entry.kind} ${detail}` : null;
}

/**
 * 【職責】依 key 組出 tooltip 模型；查無 key 回 null。
 * 【技巧】每條 path 一段：徽章（入口種類＋服務）＋入口中文＋依序的 Class.method 格子（各帶中文）；跨服務時格子帶服務名。
 * glossary 為 code-trace.json 的 { entries, methods }；查不到說明時 zh 為空字串（畫面不顯示那一行）。
 * 【概念】同一個狀態可能有多個入口（例如 CANCELLED：使用者取消／order 排程／job-service 遠端觸發），全部列出才不會誤導。
 */
export function buildTrace(traces, key, glossary = {}) {
  const t = traces && traces[key];
  if (!t) return null;
  const entries = glossary.entries || {};
  const methods = glossary.methods || {};
  return {
    key,
    zh: t.zh,
    paths: t.paths.map((p) => ({
      kind: p.entry.kind,
      service: p.entry.service,
      badge: entryBadge(p.entry),
      entryZh: entries[entryKey(p.entry)] || '',
      hops: p.chain.map((ref) => ({ ...formatRef(ref), zh: methods[ref] || '' }))
    }))
  };
}
