// 檢查 scripts/build-pages.mjs 產生的靜態頁面是最新的，而且每頁都有搜尋引擎需要的基本標記
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join, dirname, normalize } from "node:path";
import { build, SITE, SUPPORT_URL } from "../scripts/build-pages.mjs";
import { withAds, affLink, SITE_CONFIG } from "../js/site-config.js";

const root = new URL("..", import.meta.url).pathname;
let failed = 0;
const fail = (where, msg) => { failed++; console.log(`FAIL ${where}：${msg}`); };

const files = build();
for (const [p, s] of Object.entries(files)) {
  const f = join(root, p);
  if (!existsSync(f)) fail(p, "檔案不存在，請執行 node scripts/build-pages.mjs");
  else if (readFileSync(f, "utf8") !== s) fail(p, "內容不是最新的，改過 data/ 後請執行 node scripts/build-pages.mjs");
}
for (const dir of ["c", "m", "en/c", "en/m", "en/e"]) for (const f of readdirSync(join(root, dir))) if (!files[`${dir}/${f}`]) fail(`${dir}/${f}`, "多出來的舊檔案，請執行 node scripts/build-pages.mjs");

const titles = new Map(), descs = new Map();
for (const [p, s] of Object.entries(files)) {
  if (!p.endsWith(".html")) continue;
  const title = s.match(/<title>([^<]+)<\/title>/)?.[1];
  const desc = s.match(/<meta name="description" content="([^"]+)">/)?.[1];
  const canon = s.match(/<link rel="canonical" href="([^"]+)">/)?.[1];
  if (!title) fail(p, "缺少 <title>");
  if (!desc) fail(p, "缺少 meta description");
  else if (desc.length > (p.startsWith("en/") ? 160 : 120)) fail(p, `meta description 太長（${desc.length} 字）`);
  if (canon !== SITE + (p.endsWith("index.html") ? p.slice(0, -"index.html".length) : p)) fail(p, `canonical 不正確：${canon}`);
  if ((s.match(/<h1[\s>]/g) || []).length !== 1) fail(p, "應該剛好有一個 <h1>");
  if (!s.includes('property="og:image"')) fail(p, "缺少 og:image");
  if (!s.includes('http-equiv="Content-Security-Policy"')) fail(p, "缺少內容安全政策（CSP）");
  for (const m of s.matchAll(/<script type="application\/ld\+json">([^<]+)<\/script>/g)) {
    try { JSON.parse(m[1]); } catch { fail(p, "JSON-LD 不是合法的 JSON"); }
  }
  // 月份頁要有常見問題，而且頁面上的問答和 FAQPage 結構化資料一致
  if (p.startsWith("m/")) {
    const faq = [...s.matchAll(/<script type="application\/ld\+json">([^<]+)<\/script>/g)].map(m => JSON.parse(m[1])).find(o => o["@type"] === "FAQPage");
    const shown = [...(s.match(/<section class="faq">[\s\S]*?<\/section>/)?.[0] || "").matchAll(/<h3>([^<]+)<\/h3>/g)].map(m => m[1]);
    if (!faq || faq.mainEntity.length < 3) fail(p, "缺少常見問題（FAQPage）");
    else if (faq.mainEntity.map(q => q.name.replace(/&/g, "&amp;")).join("|") !== shown.join("|")) fail(p, "常見問題的頁面內容和結構化資料不一致");
  }
  // 有設定贊助帳號時，每一頁都要有贊助按鈕
  if (SUPPORT_URL && !s.includes(`href="${SUPPORT_URL}"`)) fail(p, "缺少贊助按鈕");
  if (titles.has(title)) fail(p, `標題和 ${titles.get(title)} 重複`); else titles.set(title, p);
  if (descs.has(desc)) fail(p, `說明和 ${descs.get(desc)} 重複`); else descs.set(desc, p);
  // 空的 href 或只有 ?參數 會連回頁面自己，回首頁要寫 ./
  if (/href="(\?[^"]*)?"/.test(s)) fail(p, "有連回本頁的空連結（href=\"\" 或 href=\"?…\"），回首頁請用 ./");
  // 站內連結都要指到存在的檔案
  for (const [, href] of s.matchAll(/href="([^"#?]*)(?:[#?][^"]*)?"/g)) {
    if (!href || /^(https?:|mailto:)/.test(href)) continue;
    const target = normalize(join(dirname(p), href));
    const f = join(root, target.endsWith("/") || target === "." ? join(target, "index.html") : target);
    if (!existsSync(f)) fail(p, `連結指到不存在的檔案：${href}`);
  }
}
const locs = [...files["sitemap.xml"].matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
// 設成 noindex 的頁面（英文活動頁）不放進 sitemap
const noindex = p => files[p].includes('<meta name="robots" content="noindex');
const pages = Object.keys(files).filter(p => p.endsWith(".html") && p !== "index.html" && !noindex(p));
for (const p of Object.keys(files).filter(p => p.endsWith(".html") && noindex(p))) if (locs.includes(SITE + p)) fail("sitemap.xml", `noindex 的頁面不該列入：${p}`);
if (locs.length !== pages.length + 1) fail("sitemap.xml", `應有 ${pages.length + 1} 個網址，實際 ${locs.length} 個`);
if (!existsSync(join(root, "og.png"))) fail("og.png", "分享圖不存在，請執行 node scripts/make-og.mjs");

// 廣告 CSP 開關：主頁的 CSP 寫在 index.html 裡，要能來回切換不留痕跡（靜態頁每次由固定字串重新產生）
for (const [p, csp] of [["index.html"], ["m/1.html"]].map(([p]) => [p, files[p].match(/Content-Security-Policy" content="([^"]*)"/)[1]])) {
  const on = withAds(csp, true);
  if ((p === "index.html" && withAds(on, false) !== withAds(csp, false)) || withAds(on, true) !== on || !on.includes("pagead2.googlesyndication.com") || !/frame-src [^;]*doubleclick/.test(on)) fail("site-config.js", `廣告 CSP 切換結果不正確：${on}`);
}
{ const k = "https://www.kkday.com/zh-tw/product/2257?a=1&b=2", l = affLink(k);
  if (!l.sponsored || !l.href.startsWith(SITE_CONFIG.affiliate["kkday.com"] + "?u=") || new URL(l.href).searchParams.get("u") !== k) fail("site-config.js", `KKday 聯盟連結格式不正確：${l.href}`); }
if (affLink("not a url").href !== "not a url" || affLink("https://www.liontravel.com/x").sponsored) fail("site-config.js", "非聯盟網域的連結不應被修改");
if (failed) { console.log(`\n${failed} 項靜態頁面檢查未通過`); process.exit(1); }
console.log(`PASS 靜態頁面：${pages.length} 頁、sitemap ${locs.length} 個網址，內容為最新`);
