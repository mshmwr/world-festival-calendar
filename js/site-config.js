// 網站營運設定：贊助、Google AdSense、聯盟行銷。瀏覽器（js/components.js）和 scripts/build-pages.mjs 共用。
// 改完執行 npm run build，再 commit 推送。
export const SITE_CONFIG = {
  // 網站的正式網址（結尾要有 /）。canonical、hreflang、sitemap、og:url、結構化資料都用這個網址產生，
  // 換網址只要改這一行，再執行 npm run build。
  site: "https://festivalcal.pages.dev/",
  // 以前用過的網址：build 會把手寫頁面（index.html）裡的舊網址換成 site，
  // scripts/make-redirects.mjs 會替舊網址產生轉址頁
  oldSites: ["https://mshmwr.github.io/"],
  // 贊助按鈕連結；空白就不顯示
  support: "https://ko-fi.com/mshmwr",
  // 公開的聯絡信箱（顯示在「聯絡我們」、「關於本站」、隱私權政策）
  contact: "mshmwr20@gmail.com",
  // 「回報錯誤或建議」表單的後台網址（Cloudflare Worker，程式在 worker/report.js）；空白就不顯示回報按鈕
  reportEndpoint: "https://festival-report.mshmwr20.workers.dev",
  // Google AdSense 發布商 ID，例如 "ca-pub-1234567890123456"；空白就不載入廣告。
  // build 會依這個 ID 產生網站根目錄的 ads.txt。
  adsense: "ca-pub-5782421020035365",
  // Google Analytics 4 評估 ID，例如 "G-ABC123XYZ"；空白就不載入
  ga: "G-2N38R93PEQ",
  // Travelpayouts Drive 腳本網址；只載入首頁，只在需要通過 Travelpayouts 網站驗證時填入。空白就不載入
  // （Drive 會攔截點擊、可能跳出背景視窗，並把頁面內容傳到 Travelpayouts，平常保持空白）
  // 驗證用的值："https://tp-em.com/NjE4MTkw.js?t=618190"
  tpDrive: "",
  // 聯盟行銷：網域 → Travelpayouts 短連結。符合網域的推薦來源連結會改成「短連結?u=原網址」，
  // 由 Travelpayouts 轉址到同一頁並記錄佣金，同時標示為贊助連結。空白就不轉換
  affiliate: {
    "kkday.com": "https://kkday.tpx.lu/cVT6KRHo",
    "klook.com": "https://klook.tpx.lu/cfmlTlgC",
  },
};

const AFF = Object.entries(SITE_CONFIG.affiliate).filter(([, link]) => link);
export const HAS_AFFILIATE = AFF.length > 0;

// 回傳 { href, sponsored }：符合聯盟網域時改走 Travelpayouts 短連結（u 參數帶原網址，轉址後回到同一頁）
export function affLink(url) {
  let u;
  try { u = new URL(url); } catch { return { href: url, sponsored: false }; }
  const host = u.hostname.replace(/^www\./, "");
  const hit = AFF.find(([d]) => host === d || host.endsWith("." + d));
  if (!hit) return { href: url, sponsored: false };
  return { href: `${hit[1]}?u=${encodeURIComponent(url)}`, sponsored: true };
}

export const AFFILIATE_NOTE = "部分行程連結為聯盟行銷連結，透過連結預訂時本站可能獲得佣金，不會影響你的價格，也不影響推薦星等。";

// 啟用 AdSense 時需要加進內容安全政策（CSP）的來源
export const ADS_CSP = {
  "script-src": ["https://pagead2.googlesyndication.com", "https://*.googlesyndication.com", "https://*.google.com", "https://*.doubleclick.net", "https://*.gstatic.com", "https://www.googletagservices.com", "https://adservice.google.com"],
  "frame-src": ["https://*.doubleclick.net", "https://*.googlesyndication.com", "https://*.google.com"],
  "img-src": ["https:"],
  "connect-src": ["https://*.google.com", "https://*.doubleclick.net", "https://*.googlesyndication.com", "https://*.gstatic.com"],
  "style-src": ["'unsafe-inline'"],
};
// 在 CSP 字串上加入（或移除）廣告來源；重複執行結果相同
// 在 CSP 字串上加入（或移除）一組來源；重複執行結果相同。'unsafe-inline' 不會被移除（主頁本來就需要）
function withGroup(csp, group, on) {
  const dirs = csp.split(";").map(s => s.trim()).filter(Boolean).map(s => s.split(/\s+/));
  const all = new Set(Object.values(group).flat().filter(x => x !== "'unsafe-inline'"));
  for (const d of dirs) d.splice(1, d.length, ...d.slice(1).filter(v => !all.has(v)));
  if (on) for (const [k, vs] of Object.entries(group)) {
    let d = dirs.find(x => x[0] === k);
    if (!d) { d = [k, ...(k === "frame-src" ? [] : ["'self'"])]; dirs.splice(dirs.findIndex(x => x[0] === "object-src"), 0, d); }
    for (const v of vs) if (!d.includes(v)) d.push(v);
  }
  return dirs.filter(d => d.length > 1).map(d => d.join(" ")).join("; ");
}
export const withAds = (csp, on = !!SITE_CONFIG.adsense) => withGroup(csp, ADS_CSP, on);
// Google Analytics 4 需要的來源
export const GA_CSP = {
  "script-src": ["https://www.googletagmanager.com"],
  "img-src": ["https://*.google-analytics.com", "https://*.googletagmanager.com"],
  "connect-src": ["https://*.google-analytics.com", "https://*.analytics.google.com", "https://*.googletagmanager.com"],
};
export const withGa = (csp, on = !!SITE_CONFIG.ga) => withGroup(csp, GA_CSP, on);
// 網站的 CSP：依設定加入廣告來源與回報後台網址。connect-src 每次重建，換網址也不會留下舊的
export function cspFor(csp) {
  const base = withGa(withAds(csp, false), false).split("; ").filter(d => !d.startsWith("connect-src"));
  const extra = SITE_CONFIG.reportEndpoint ? [new URL(SITE_CONFIG.reportEndpoint).origin] : [];
  const i = base.findIndex(d => d.startsWith("object-src"));
  base.splice(i < 0 ? base.length : i, 0, ["connect-src", "'self'", ...extra].join(" "));
  return withGa(withAds(base.join("; ")));
}
// Travelpayouts Drive 需要的來源（只用在首頁）
export const TP_CSP = {
  // 主程式以 //tp-em.com 載入；不寫協定才能同時符合正式站（https）與本機測試（http）
  "script-src": ["tp-em.com"],
  "connect-src": ["https://tp-em.com"],
};
export const withTp = (csp, on = !!SITE_CONFIG.tpDrive) => withGroup(csp, TP_CSP, on);
// 外部載入（CSP 不允許行內腳本），效果和 Travelpayouts 給的行內版本相同
export const tpScript = () => SITE_CONFIG.tpDrive ? `<script async src="${SITE_CONFIG.tpDrive}" data-cmp-ab="2"></script>` : "";
// GA：外部檔案 js/ga.js 讀取 data-id 後初始化，不用行內腳本（CSP 不必放寬 'unsafe-inline'）
export const gaScript = (up = "") => SITE_CONFIG.ga
  ? `<script async src="https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(SITE_CONFIG.ga)}"></script><script src="${up}js/ga.js" data-id="${SITE_CONFIG.ga}"></script>` : "";
export const adsenseScript = () => SITE_CONFIG.adsense
  ? `<meta name="google-adsense-account" content="${SITE_CONFIG.adsense}"><script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(SITE_CONFIG.adsense)}" crossorigin="anonymous"></script>` : "";
