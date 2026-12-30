// 全站搜尋：頁首的搜尋框，搜節日、國家、日本都道府縣、城市與景點，點結果就前往該頁。
// 索引 data/search-zh.json、data/search-en.json 由 scripts/build-pages.mjs 產生，第一次點搜尋框才下載。
// 每筆是 [名稱, 種類, 說明, 網址（相對網站根目錄）, 別名]；比對規則在 searchRank，tests/search.mjs 會測。
(function () {
  if (typeof document === "undefined") return; // tests/search.mjs 在 Node 裡只測比對規則
  const script = document.currentScript;
  const box = document.querySelector(".site-search");
  if (!box || !script) return;
  const root = new URL("../", script.src);
  const EN = document.documentElement.lang.startsWith("en");
  const KIND = EN
    ? { c: "Country", p: "Prefecture", s: "Sight / city", H: "Holiday", F: "Festival", G: "Sports", S: "Season" }
    : { c: "國家", p: "都道府縣", s: "景點・城市", H: "國定假日", F: "祭典活動", G: "體育賽事", S: "旅遊季節" };
  const T = EN
    ? { none: q => `No results for "${q}". Try a country, city or festival name.`, more: n => `Showing the top results of ${n}. Type more to narrow it down.`, count: n => `${n} results`, fail: "Search couldn't load. Please reload the page." }
    : { none: q => `找不到「${q}」，可以試試國家、城市或節日名稱。`, more: n => `共 ${n} 筆，顯示最相關的幾筆，多打幾個字可以縮小範圍。`, count: n => `${n} 筆結果`, fail: "搜尋資料讀取失敗，請重新整理頁面。" };
  const MAX = 8;
  const input = box.querySelector("input");
  const pop = box.querySelector(".ss-pop");
  const status = box.querySelector(".ss-status");
  let index = null, loading = null, hits = [], active = -1;

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const load = () => loading || (loading = fetch(new URL(`data/search-${EN ? "en" : "zh"}.json`, root))
    .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(d => { index = d.map(r => ({ r, n: norm(r[0]), a: norm(r[4] || ""), d: norm(r[2]) })); })
    .catch(() => { loading = null; throw new Error("load"); }));

  function render() {
    const q = input.value.trim();
    active = -1;
    input.removeAttribute("aria-activedescendant");
    if (!q) { close(); return; }
    if (!index) { load().then(render, () => show(`<p class="ss-msg">${T.fail}</p>`)); return; }
    const all = window.searchRank(index, q);
    hits = all.slice(0, MAX);
    status.textContent = T.count(all.length);
    if (!hits.length) { show(`<p class="ss-msg">${esc(T.none(q))}</p>`); return; }
    show(`<ul role="listbox" id="ss-list" aria-label="${EN ? "Search results" : "搜尋結果"}">${hits.map((h, i) =>
      `<li role="option" id="ss-o${i}" aria-selected="false"><a href="${esc(new URL(h.r[3], root).href)}" tabindex="-1"><span class="ss-n">${mark(h.r[0], q)}</span><span class="ss-k k-${h.r[1]}">${KIND[h.r[1]]}</span><small>${esc(h.r[2])}</small></a></li>`).join("")}</ul>${all.length > MAX ? `<p class="ss-msg">${T.more(all.length)}</p>` : ""}`);
  }
  // 名稱裡和查詢相同的字加上底色（比對時忽略大小寫與空白，標示只標原文中連續相同的部分）
  function mark(name, q) {
    const i = name.toLowerCase().indexOf(q.toLowerCase());
    return i < 0 ? esc(name) : esc(name.slice(0, i)) + `<mark>${esc(name.slice(i, i + q.length))}</mark>` + esc(name.slice(i + q.length));
  }
  function show(html) { pop.innerHTML = html; pop.hidden = false; input.setAttribute("aria-expanded", "true"); }
  function close() { pop.hidden = true; pop.innerHTML = ""; hits = []; active = -1; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); }
  function move(d) {
    if (!hits.length) return;
    active = (active + d + hits.length) % hits.length;
    pop.querySelectorAll("[role=option]").forEach((li, i) => li.setAttribute("aria-selected", i === active));
    input.setAttribute("aria-activedescendant", `ss-o${active}`);
    pop.querySelector(`#ss-o${active}`).scrollIntoView({ block: "nearest" });
  }

  input.addEventListener("focus", () => { load().catch(() => {}); if (input.value.trim()) render(); });
  input.addEventListener("input", render);
  input.addEventListener("keydown", e => {
    if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
    else if (e.key === "Escape") { close(); }
    else if (e.key === "Enter" && hits.length) { e.preventDefault(); location.href = new URL(hits[Math.max(active, 0)].r[3], root).href; }
  });
  document.addEventListener("click", e => { if (!box.contains(e.target)) close(); });
  document.documentElement.classList.add("ss-ready");
})();

// 比對與排序：名稱完全相同 > 名稱包含 > 別名（另一種語言的名稱）包含 > 說明（所在國家、縣）包含（查詢兩個字以上才比對說明）；
// 同一級裡國家、都道府縣排前面，再來是活動、景點，然後名稱開頭相同的優先，最後名稱短的優先。
// 比對前統一大小寫、去掉空白與「・」，並把「臺」當成「台」。
function norm(s) { return String(s).toLowerCase().replace(/[\s・·]/g, "").replace(/臺/g, "台"); }
window.searchRank = function (index, query) {
  const q = norm(query);
  if (!q) return [];
  const ORDER = { c: 0, p: 1, H: 2, F: 2, G: 2, S: 2, s: 3 };
  const out = [];
  for (const it of index) {
    const sc = it.n === q ? 0 : it.n.includes(q) ? 1 : it.a && it.a.includes(q) ? 2 : q.length > 1 && it.d && it.d.includes(q) ? 3 : -1;
    if (sc < 0) continue;
    out.push({ ...it, sc, o: ORDER[it.r[1]] ?? 4, st: (sc === 2 ? it.a : sc === 3 ? it.d : it.n).startsWith(q) ? 0 : 1 });
  }
  return out.sort((a, b) => a.sc - b.sc || a.o - b.o || a.st - b.st || a.n.length - b.n.length);
};
window.searchNorm = norm;
