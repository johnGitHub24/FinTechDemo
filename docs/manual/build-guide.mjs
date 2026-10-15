/**
 * 【職責】把 docs/manual/截圖技術指導手冊.md 轉成同目錄的 .html（單檔、內嵌 CSS，雙擊 file:// 可開）。
 * 【技巧】只轉這一份，不走 docs/tools/generate-docs-html.ps1（那支會從本機 _md/ 重產全部 HTML）；
 * ```mermaid 區塊改成 <div class="mermaid">，由 CDN Mermaid 在瀏覽器渲染；連結與圖片保留相對路徑。
 * 【概念】MD 是唯一真相，HTML 是產物：改 MD 後重跑本腳本，勿手改 HTML。
 * 執行（專案根）：node docs/manual/build-guide.mjs（marked 取自 docs/tools/node_modules，缺了先跑 docs/tools 的 npm install）
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const requireFromTools = createRequire(path.resolve(__dirname, '../tools/package.json'));
const { marked } = requireFromTools('marked');

const src = path.join(__dirname, '截圖技術指導手冊.md');
const out = path.join(__dirname, '截圖技術指導手冊.html');

marked.setOptions({ gfm: true, breaks: false });
const md = fs.readFileSync(src, 'utf8');
const title = (md.match(/^#\s+(.+)$/m) || [, '截圖技術指導手冊'])[1].trim();

const unescape = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const body = marked.parse(md)
  .replace(/<pre><code class="language-mermaid">([\s\S]*?)<\/code><\/pre>/g, (_, code) => `<div class="mermaid">${unescape(code)}</div>`)
  .replace(/<a href="(https?:[^"]+)"/g, '<a href="$1" target="_blank" rel="noopener"');

const html = `<!doctype html>
<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>FinTechDemo · ${title}</title>
<script src="https://cdn.jsdelivr.net/npm/mermaid@10/dist/mermaid.min.js"></script>
<style>
:root{--bg:#f5f7fa;--surface:#fff;--surface2:#eef2f6;--border:#d5dde6;--text:#1f2937;--muted:#5b6b7c;--accent:#0d7377;--warn:#b45309}
*{box-sizing:border-box}body{margin:0;font-family:"Segoe UI","Microsoft JhengHei",sans-serif;background:var(--bg);color:var(--text);line-height:1.75}
header.top{border-bottom:1px solid var(--border);background:linear-gradient(135deg,#e6f3f2 0%,#e8eef5 55%,#f5f7fa 100%);padding:.9rem 1.25rem}
header.top .links a{color:var(--accent);text-decoration:none;margin-right:.85rem;font-size:.85rem}
main{max-width:980px;margin:0 auto;padding:1.25rem 1.5rem 3rem}
h1{font-size:1.6rem;border-bottom:2px solid var(--accent);padding-bottom:.4rem}h2{font-size:1.25rem;color:#0f4c5c;margin-top:2rem}h3{font-size:1.05rem;color:var(--accent)}
blockquote{border-left:3px solid var(--warn);background:var(--surface2);margin:.75rem 0;padding:.5rem .9rem;color:var(--muted)}
table{width:100%;border-collapse:collapse;font-size:.88rem;margin:.85rem 0;background:var(--surface)}th,td{border:1px solid var(--border);padding:.4rem .55rem;vertical-align:top;text-align:left}th{background:var(--surface2);color:var(--accent)}
code{background:#e8eef3;padding:.1rem .35rem;border-radius:4px;font-size:.86em;color:#0f4c5c}
pre{background:#1e293b;color:#e2e8f0;padding:.9rem 1rem;border-radius:8px;overflow-x:auto;font-size:.82rem}pre code{background:transparent;color:inherit;padding:0}
img{max-width:100%;border:1px solid var(--border);border-radius:8px}a{color:var(--accent)}hr{border:none;border-top:1px solid var(--border);margin:1.5rem 0}
.mermaid{background:var(--surface);border:1px solid var(--border);border-radius:8px;padding:.85rem;margin:.85rem 0;text-align:center}
</style></head><body>
<header class="top"><div class="links"><a href="../index.html">學習書櫃</a><a href="操作手冊.html">操作手冊</a><a href="截圖技術指導手冊.md">Markdown 原稿</a></div></header>
<main>
${body}
</main>
<script>mermaid.initialize({ startOnLoad: true, theme: "base", securityLevel: "loose", flowchart: { htmlLabels: true } });</script>
</body></html>
`;
fs.writeFileSync(out, html, 'utf8');
console.log(`GUIDE_OK → ${path.relative(path.resolve(__dirname, '../..'), out)}`);
