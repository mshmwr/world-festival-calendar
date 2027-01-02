#!/usr/bin/env bash
# 部署（網址設定在 js/site-config.js 的 site）
# 用法：先 npm run build && npm test，commit 推送 main 之後執行 bash scripts/deploy.sh
#
# site 是 GitHub Pages 以外的網址（Cloudflare Pages）時：
#   網站本身由 Cloudflare Pages 在推送 main 後自動建置（建置指令 node scripts/make-dist.mjs，輸出目錄 dist），
#   這個腳本只更新舊網址的轉址頁：
#   1. mshmwr/mshmwr.github.io 儲存庫（預設在本專案旁邊的 ../mshmwr.github.io）整個換成轉址頁，
#      含舊專案網址 /world-festival-calendar/ 的轉址頁（本專案改成私人後 gh-pages 會停用，由這裡接手）
#   2. 本專案的 gh-pages 分支（舊網址 /world-festival-calendar/）也換成指向新網址的轉址頁；本專案已是私人時跳過
# site 是 https://mshmwr.github.io/ 時（舊做法）：把公開檔案複製到 mshmwr.github.io 儲存庫根目錄，gh-pages 放轉址頁
set -euo pipefail
cd "$(dirname "$0")/.."
SRC=$(pwd)
ROOT=${ROOT_REPO:-$SRC/../mshmwr.github.io}
[ -d "$ROOT/.git" ] || { echo "找不到 $ROOT（請先 clone mshmwr/mshmwr.github.io，或設定 ROOT_REPO）"; exit 1; }
MSG="同步環球節慶行事曆 $(git rev-parse --short HEAD)"
SITE=$(node -e 'import("./js/site-config.js").then(m => console.log(m.SITE_CONFIG.site))')

push() { for i in 1 2 3 4; do git -C "$1" push -q origin "HEAD:$2" && return 0; sleep $((2**i)); done; return 1; }
commit() { git -C "$1" add -A; if git -C "$1" diff --cached --quiet; then echo "$2沒有變更"; else git -C "$1" commit -q -m "$3"; fi; }

if [[ "$SITE" == https://mshmwr.github.io/ ]]; then
  # 舊做法：根目錄網站放完整網站；ads.txt、robots.txt、apple-touch-icon.png、README.md 等根目錄專用檔案保留
  for d in c m en css js data vendor; do rm -rf "${ROOT:?}/$d"; cp -R "$d" "$ROOT/$d"; done
  cp ./*.html favicon.svg favicon-192.png og.png sitemap.xml "$ROOT/"
  commit "$ROOT" "根目錄網站" "$MSG"; push "$ROOT" main
else
  # 根目錄儲存庫整個換成轉址頁（保留 .git 與 README.md）
  find "${ROOT:?}" -mindepth 1 -maxdepth 1 ! -name .git ! -name README.md -exec rm -rf {} +
  node scripts/make-redirects.mjs "$ROOT"
  node scripts/make-redirects.mjs "$ROOT/world-festival-calendar" world-festival-calendar/
  commit "$ROOT" "根目錄轉址頁" "舊網址轉址頁：搬到 $SITE（$MSG）"; push "$ROOT" main
fi

# 舊專案網址 /world-festival-calendar/ 的轉址頁 → 本專案 gh-pages（本專案沒有 gh-pages 分支時跳過）
if git ls-remote --exit-code -q origin gh-pages >/dev/null 2>&1; then
  WT=$(mktemp -d)
  git fetch -q origin gh-pages
  git worktree add -q -f "$WT" origin/gh-pages
  git -C "$WT" rm -q -r --ignore-unmatch . >/dev/null
  node scripts/make-redirects.mjs "$WT" world-festival-calendar/
  commit "$WT" "gh-pages 轉址頁" "舊網址轉址頁（$MSG）"; push "$WT" gh-pages
  git worktree remove -f "$WT"
fi
echo "部署完成：$SITE"
