// 舊網址（https://mshmwr.github.io/world-festival-calendar/…）的轉址頁：網站已搬到網域根目錄。
// node scripts/make-redirects.mjs <輸出資料夾>：依目前所有 .html 頁面，在輸出資料夾產生同路徑的轉址頁，
// 內容只有 canonical、meta refresh 與保留查詢參數的 location.replace，部署到本專案的 gh-pages 分支。
import { readdirSync, statSync, mkdirSync, writeFileSync, copyFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { SITE } from "./build-pages.mjs";

const root = new URL("..", import.meta.url).pathname;
const out = process.argv[2];
if (!out) { console.error("用法：node scripts/make-redirects.mjs <輸出資料夾>"); process.exit(1); }
const pages = [];
const walk = d => readdirSync(join(root, d)).forEach(f => {
  const p = d ? `${d}/${f}` : f;
  if (statSync(join(root, p)).isDirectory()) walk(p); else if (f.endsWith(".html")) pages.push(p);
});
for (const f of readdirSync(root)) if (f.endsWith(".html") && !f.startsWith("google")) pages.push(f);
for (const d of ["c", "m", "en"]) walk(d);
const esc = s => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
for (const p of pages) {
  const to = SITE + p.replace(/(^|\/)index\.html$/, "$1");
  const html = `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><title>環球節慶行事曆已搬家</title>
<link rel="canonical" href="${esc(to)}"><meta http-equiv="refresh" content="0; url=${esc(to)}">
<script>location.replace(${JSON.stringify(to)}+location.search+location.hash)</script></head>
<body><p>環球節慶行事曆已搬到新網址：<a href="${esc(to)}">${esc(to)}</a></p></body></html>\n`;
  mkdirSync(dirname(join(out, p)), { recursive: true });
  writeFileSync(join(out, p), html);
}
// Search Console 舊資源的擁有權驗證檔，保留在原位置
for (const f of readdirSync(root)) if (/^google[0-9a-f]+\.html$/.test(f)) copyFileSync(join(root, f), join(out, f));
writeFileSync(join(out, ".nojekyll"), "");
console.log(`已產生 ${pages.length} 個轉址頁`);
