/**
 * 【職責】hover 呼叫鏈的共用狀態：載入 /code-trace.json、記住「顯示呼叫鏈」開關。
 * 【技巧】與 auth／demoStory 相同 reactive 模組模式；fetch 用 cache: 'no-store'，改了對照表重新整理就生效。
 * 【概念】對照表是靜態檔（Vite public／nginx dist），不經後端 API，也不需要登入。
 */
import { reactive } from 'vue';

const STORAGE_KEY = 'fintech.codeTrace.enabled';

const state = reactive({
  traces: null,
  entries: {},
  methods: {},
  enabled: localStorage.getItem(STORAGE_KEY) !== 'false',
  error: ''
});

let loading = null;

/** 【職責】載入對照表（只載一次；失敗會記錯誤，tooltip 就不出現）。 */
function loadTraces() {
  if (!loading) {
    loading = fetch('/code-trace.json', { cache: 'no-store' })
      .then((r) => {
        if (!r.ok) throw new Error(`code-trace.json HTTP ${r.status}`);
        return r.json();
      })
      .then((json) => {
        state.traces = json.traces || {};
        state.entries = json.entries || {};
        state.methods = json.methods || {};
        state.error = '';
      })
      .catch((e) => {
        state.error = e.message;
        loading = null;
      });
  }
  return loading;
}

/** 【職責】切換開關並存到 localStorage（重新整理後維持）。 */
function setEnabled(on) {
  state.enabled = Boolean(on);
  localStorage.setItem(STORAGE_KEY, String(state.enabled));
}

export function useCodeTraceStore() {
  return { state, loadTraces, setEnabled };
}
