<template>
  <div
    v-if="model"
    ref="tipEl"
    class="trace-tip"
    data-testid="trace-tip"
    :data-trace-key="model.key"
    :style="{ top: `${pos.top}px`, left: `${pos.left}px` }"
    role="tooltip"
    @mouseenter="cancelHide"
    @mouseleave="scheduleHide"
  >
    <div class="trace-tip-title">程式進入點 · <code>{{ model.key }}</code></div>
    <p class="trace-tip-zh">{{ model.zh }}</p>
    <div v-for="(p, i) in model.paths" :key="i" class="trace-path">
      <div class="trace-entry">
        <span class="trace-kind" :class="`kind-${p.kind}`">{{ p.kind }}</span>
        <code>{{ p.badge }}</code>
        <span class="trace-svc">{{ p.service }}</span>
      </div>
      <p v-if="p.entryZh" class="trace-entry-zh">{{ p.entryZh }}</p>
      <ol class="trace-chain">
        <li v-for="h in p.hops" :key="h.full" :class="`layer-${h.layer}`" :title="h.full">
          <span class="trace-layer">{{ h.layer }}</span>
          <code>{{ h.text }}</code>
          <span v-if="h.service !== p.service" class="trace-svc">{{ h.service }}</span>
          <div v-if="h.zh" class="trace-hop-zh">{{ h.zh }}</div>
        </li>
      </ol>
    </div>
  </div>
</template>

<script setup>
/**
 * 【職責】全站唯一的 hover 呼叫鏈 tooltip：滑到任何帶 data-trace 的元素，顯示入口 → Controller／Listener／Job → Service，
 * 入口與每一格下方附中文說明（code-trace.json 的 entries／methods）。
 * 【技巧】document 層 mouseover／mouseout 事件委派（closest('[data-trace]')），各頁面只要加屬性、不必各自綁事件；
 * position: fixed 貼在元素下方並夾在視窗內（下方放不下改放上方）；離開後延遲 150ms 收起，滑鼠可以移進 tooltip 複製類別名；
 * 捲動即收起，避免指到錯的列；表格重繪後原元素已不在 DOM（isConnected=false）也會收起；關閉開關立即收起。
 * 【概念】對照表 code-trace.json 是唯一來源；這裡只負責顯示，不自己推斷程式路徑。
 */
import { nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import { useCodeTraceStore } from '../stores/codeTrace';
import { buildTrace } from '../demo/codeTrace.js';

const store = useCodeTraceStore();
const model = ref(null);
const tipEl = ref(null);
const pos = reactive({ top: 0, left: 0 });
let hideTimer = null;
let currentEl = null;

const TIP_WIDTH = 460;

function cancelHide() {
  if (hideTimer) clearTimeout(hideTimer);
  hideTimer = null;
}

function scheduleHide() {
  cancelHide();
  hideTimer = setTimeout(() => {
    model.value = null;
    currentEl = null;
  }, 150);
}

function hideNow() {
  cancelHide();
  model.value = null;
  currentEl = null;
}

function show(el) {
  const m = buildTrace(store.state.traces, el.dataset.trace, store.state);
  if (!m) return;
  const r = el.getBoundingClientRect();
  pos.left = Math.max(8, Math.min(r.left, window.innerWidth - TIP_WIDTH - 8));
  pos.top = r.bottom + 6;
  model.value = m;
  currentEl = el;
  nextTick(() => {
    const h = tipEl.value?.offsetHeight || 0;
    if (pos.top + h > window.innerHeight - 8) {
      pos.top = Math.max(8, r.top - h - 6);
    }
  });
}

function onOver(ev) {
  if (!store.state.enabled) return;
  const el = ev.target.closest?.('[data-trace]');
  if (!el) {
    if (currentEl && !currentEl.isConnected) scheduleHide();
    return;
  }
  cancelHide();
  if (el !== currentEl) show(el);
}

function onOut(ev) {
  const el = ev.target.closest?.('[data-trace]');
  if (!el || el !== currentEl) return;
  if (el.contains(ev.relatedTarget)) return;
  scheduleHide();
}

/** 頁面（或任何外層容器）捲動才收起；tooltip 自己內部捲動不算，否則捲軸一動就消失。 */
function onScroll(ev) {
  if (tipEl.value && tipEl.value.contains(ev.target)) return;
  hideNow();
}

watch(() => store.state.enabled, (on) => {
  if (!on) hideNow();
});

onMounted(() => {
  store.loadTraces();
  document.addEventListener('mouseover', onOver);
  document.addEventListener('mouseout', onOut);
  window.addEventListener('scroll', onScroll, true);
});

onUnmounted(() => {
  document.removeEventListener('mouseover', onOver);
  document.removeEventListener('mouseout', onOut);
  window.removeEventListener('scroll', onScroll, true);
  cancelHide();
});
</script>
