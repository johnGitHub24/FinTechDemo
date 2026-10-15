/**
 * 【職責】讓前台 `/manual/*` 直接開到 `docs/manual/` 的自動截圖操作手冊（頂欄「操作手冊」按鈕的落點）。
 * 【技巧】
 *   - dev／preview：middleware 只讀 docs/manual，白名單副檔名（html／png／md），擋 `..` 路徑穿越。
 *   - build：closeBundle 把 html／md 與 shots/*.png 複製進 dist/manual（排除 _fail-*.png 失敗截圖）。
 *   - 手冊在 git 只有一份（docs/manual）；前台不複製進 public/，避免兩份漂移。
 * 【概念】Docker 映像 build context 只有 frontend/，拿不到 ../docs → dist 內無手冊，
 *         nginx `/manual/` 回 404，前台按鈕探測失敗會提示改用 Vite :5173。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MANUAL_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../docs/manual');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.png': 'image/png'
};

/** 只放行手冊產物；`_fail-` 是劇本失敗時的除錯截圖，不對外。 */
function isPublishable(rel) {
  const ext = path.extname(rel).toLowerCase();
  if (!MIME[ext]) return false;
  if (path.basename(rel).startsWith('_fail-')) return false;
  return !rel.split(/[\\/]/).includes('..');
}

function manualMiddleware(req, res, next) {
  const url = (req.url || '').split('?')[0];
  if (!url.startsWith('/manual/')) return next();
  let rel;
  try {
    rel = decodeURIComponent(url.slice('/manual/'.length));
  } catch {
    return next();
  }
  const file = path.join(MANUAL_DIR, rel);
  if (!isPublishable(rel) || !file.startsWith(MANUAL_DIR) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('manual not found: ' + rel);
    return;
  }
  res.setHeader('Content-Type', MIME[path.extname(file).toLowerCase()]);
  res.setHeader('Cache-Control', 'no-store');
  fs.createReadStream(file).pipe(res);
}

function copyManual(outDir) {
  if (!fs.existsSync(MANUAL_DIR)) return;
  const target = path.join(outDir, 'manual');
  const walk = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, ent.name);
      const rel = path.relative(MANUAL_DIR, abs);
      if (ent.isDirectory()) {
        if (rel === 'shots') walk(abs);
        continue;
      }
      if (!isPublishable(rel)) continue;
      fs.mkdirSync(path.dirname(path.join(target, rel)), { recursive: true });
      fs.copyFileSync(abs, path.join(target, rel));
    }
  };
  walk(MANUAL_DIR);
}

export default function manualDocs() {
  let outDir = 'dist';
  return {
    name: 'fintech-manual-docs',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use(manualMiddleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(manualMiddleware);
    },
    closeBundle() {
      copyManual(outDir);
    }
  };
}
