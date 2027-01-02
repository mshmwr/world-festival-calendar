// Cloudflare Pages 的建置指令：把要公開的檔案複製到 dist/（建置輸出目錄設成 dist）。
// 原始碼、測試、說明文件、CLAUDE.md、worker/、Search Console 舊網址的驗證檔都不會公開。
// 用法：node scripts/make-dist.mjs（只用 Node.js 內建功能，不需要安裝套件）
import { cpSync, rmSync, mkdirSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const out = join(root, "dist");
const DIRS = ["c", "m", "en", "css", "js", "data", "vendor"];
const FILES = ["favicon.svg", "favicon-192.png", "og.png", "sitemap.xml", "robots.txt", "ads.txt"];
rmSync(out, { recursive: true, force: true });
mkdirSync(out);
for (const d of DIRS) cpSync(join(root, d), join(out, d), { recursive: true });
// data/schema 是資料格式說明，不用公開
rmSync(join(out, "data", "schema"), { recursive: true, force: true });
for (const f of readdirSync(root)) if (f.endsWith(".html") && !/^google[0-9a-f]+\.html$/.test(f)) cpSync(join(root, f), join(out, f));
for (const f of FILES) if (existsSync(join(root, f))) cpSync(join(root, f), join(out, f));
console.log(`已把公開檔案複製到 dist/`);
