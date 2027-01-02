// 舊網址的轉址頁：網站搬到 SITE（js/site-config.js 的 site）之後，舊網址的每一頁都轉到新網址的同一頁。
// node scripts/make-redirects.mjs <輸出資料夾> [舊網址底下的路徑]
//   舊網址取 js/site-config.js 的 oldSites 第一個（https://mshmwr.github.io/）。
//   路徑留空 = 舊網址根目錄（部署到 mshmwr/mshmwr.github.io 儲存庫）；
//   "world-festival-calendar/" = 更早的專案網址（部署到本專案 gh-pages 分支，或根目錄儲存庫的同名資料夾）。
// 每頁只有 canonical、meta refresh 與保留查詢參數的 location.replace。GitHub Pages 不能設 301 轉址，這是能做到最接近的方式。
import { readdirSync, statSync, mkdirSync, writeFileSync, copyFileSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { SITE, pageUrl } from "./build-pages.mjs";
import { SITE_CONFIG } from "../js/site-config.js";

const root = new URL("..", import.meta.url).pathname;
const [out, prefix = ""] = process.argv.slice(2);
if (!out) { console.error("用法：node scripts/make-redirects.mjs <輸出資料夾> [舊網址底下的路徑]"); process.exit(1); }
const OLD = (SITE_CONFIG.oldSites || [])[0];
if (!OLD) throw new Error("js/site-config.js 的 oldSites 沒有舊網址");
const OLD_BASE = OLD + prefix;
if (OLD_BASE === SITE) throw new Error("舊網址和新網址相同，不需要轉址頁");
const pages = [];
const walk = d => readdirSync(join(root, d)).forEach(f => {
  const p = d ? `${d}/${f}` : f;
  if (statSync(join(root, p)).isDirectory()) walk(p); else if (f.endsWith(".html")) pages.push(p);
});
for (const f of readdirSync(root)) if (f.endsWith(".html") && !f.startsWith("google")) pages.push(f);
for (const d of ["c", "m", "en"]) walk(d);
const esc = s => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
for (const p of pages) {
  const to = pageUrl(p);
  const html = `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><title>環球節慶行事曆已搬家</title>
<link rel="canonical" href="${esc(to)}"><meta http-equiv="refresh" content="0; url=${esc(to)}">
<script>location.replace(${JSON.stringify(to)}+location.search+location.hash)</script></head>
<body><p>環球節慶行事曆已搬到新網址：<a href="${esc(to)}">${esc(to)}</a></p></body></html>\n`;
  mkdirSync(dirname(join(out, p)), { recursive: true });
  writeFileSync(join(out, p), html);
}
// 舊網址的 sitemap：Search Console 舊資源提交的 sitemap.xml 要能擷取，Google 才會回頭爬舊網址、看到轉址，
// 把排名移到新網址。網址是舊網址的同一批頁面（舊網址一律帶 .html）。
const locs = [...readFileSync(join(root, "sitemap.xml"), "utf8").matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
if (!locs.length || locs.some(u => !u.startsWith(SITE))) throw new Error("sitemap.xml 讀不到新網址，請先執行 npm run build");
const byUrl = new Map(pages.map(p => [pageUrl(p), p.replace(/(^|\/)index\.html$/, "$1")]));
writeFileSync(join(out, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${locs.map(u => { if (!byUrl.has(u)) throw new Error(`sitemap 網址找不到對應頁面：${u}`); return `  <url><loc>${OLD_BASE}${byUrl.get(u)}</loc></url>`; }).join("\n")}
</urlset>
`);
// Search Console 舊資源的擁有權驗證檔，保留在原位置
for (const f of readdirSync(root)) if (/^google[0-9a-f]+\.html$/.test(f)) copyFileSync(join(root, f), join(out, f));
if (!prefix) writeFileSync(join(out, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${OLD}sitemap.xml\n`);
writeFileSync(join(out, ".nojekyll"), "");
console.log(`已產生 ${pages.length} 個轉址頁（${OLD_BASE} → ${SITE}）、舊網址 sitemap ${locs.length} 個網址`);
