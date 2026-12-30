// 全站搜尋：索引的網址都連得到，比對規則（js/search.js 的 searchRank）找得到常見的查詢
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";

const root = new URL("..", import.meta.url).pathname;
let failed = 0;
const fail = msg => { failed++; console.log(`FAIL ${msg}`); };

const ctx = { window: {} };
vm.runInNewContext(readFileSync(join(root, "js/search.js"), "utf8"), ctx);
const { searchRank, searchNorm } = ctx.window;
const load = lang => JSON.parse(readFileSync(join(root, `data/search-${lang}.json`), "utf8")).map(r => ({ r, n: searchNorm(r[0]), a: searchNorm(r[4] || ""), d: searchNorm(r[2]) }));
const IDX = { zh: load("zh"), en: load("en") };
const prefIds = new Set(JSON.parse(readFileSync(join(root, "data/japan.json"), "utf8")).prefectures.map(p => p.id));

for (const [lang, idx] of Object.entries(IDX)) {
  const kinds = new Set();
  for (const { r } of idx) {
    kinds.add(r[1]);
    if (!r[0] || !r[2]) fail(`${lang} 索引缺名稱或說明：${JSON.stringify(r)}`);
    const [path, query = ""] = r[3].split("?");
    const f = join(root, path.endsWith(".html") ? path : join(path, "index.html"));
    if (!existsSync(f)) fail(`${lang} 索引連到不存在的頁面：${r[3]}`);
    const p = new URLSearchParams(query).get("p");
    if (p && !prefIds.has(p)) fail(`${lang} 索引的縣代碼不存在：${r[3]}`);
  }
  for (const k of ["c", "p", "s", "H", "F", "G", "S"]) if (!kinds.has(k)) fail(`${lang} 索引缺少種類 ${k}`);
}

const top = (lang, q) => searchRank(IDX[lang], q)[0]?.r;
const expect = (lang, q, name, url) => {
  const r = top(lang, q);
  if (!r || r[0] !== name || (url && r[3] !== url)) fail(`搜尋「${q}」第一筆應是 ${name}${url ? `（${url}）` : ""}，實際：${JSON.stringify(r)}`);
};
expect("zh", "日本", "日本", "c/jp.html");
expect("zh", "Japan", "日本", "c/jp.html");          // 中文版也能用英文國名搜尋
expect("zh", "臺灣", "台灣", "c/tw.html");          // 臺、台視為同一字
expect("zh", "東京", "東京都", "?c=JP&p=13");
expect("zh", "京都", "京都府", "?c=JP&p=26");
expect("zh", "清水寺", "清水寺・二年坂・三年坂", "?c=JP&p=26");
expect("en", "japan", "Japan", "en/c/jp.html");
expect("en", "Tokyo", "Tokyo", "en/?c=JP&p=13");
expect("en", "日本", "Japan", "en/c/jp.html");
expect("en", "nebuta", "Aomori Nebuta Festival", "en/e/aomori-nebuta-festival.html");
// 前幾筆裡要有某個結果
const within = (lang, q, name, n = 3) => { if (!searchRank(IDX[lang], q).slice(0, n).some(h => h.r[0] === name)) fail(`搜尋「${q}」前 ${n} 筆應有 ${name}`); };
within("zh", "睡魔", "青森睡魔祭");
within("zh", "潑水", "潑水節（宋干節）");
// 查縣名時，縣排第一，該縣的活動和景點也找得到
expect("zh", "青森", "青森縣", "?c=JP&p=02");
if (!searchRank(IDX.zh, "青森").some(h => h.r[1] === "s" && h.r[2] === "日本・青森縣")) fail("搜尋「青森」應找得到青森縣的景點");
if (searchRank(IDX.zh, "   ").length) fail("空白查詢不應有結果");
if (searchRank(IDX.zh, "沒有這種節日zzz").length) fail("查不到的字不應有結果");

console.log(failed ? `search：${failed} 項失敗` : "search：全部通過");
process.exit(failed ? 1 : 0);
