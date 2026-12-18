#!/usr/bin/env bash
# 部署：網站放在使用者網站 mshmwr/mshmwr.github.io 的根目錄（https://mshmwr.github.io/）。
#   1. 把公開檔案複製到 mshmwr.github.io 儲存庫（預設在本專案旁邊的 ../mshmwr.github.io），commit 並推送
#   2. 本專案的 gh-pages 分支（舊網址 /world-festival-calendar/）只放轉址頁
# 用法：先 npm run build && npm test，commit 推送 main 之後執行 bash scripts/deploy.sh
set -euo pipefail
cd "$(dirname "$0")/.."
SRC=$(pwd)
ROOT=${ROOT_REPO:-$SRC/../mshmwr.github.io}
[ -d "$ROOT/.git" ] || { echo "找不到 $ROOT（請先 clone mshmwr/mshmwr.github.io，或設定 ROOT_REPO）"; exit 1; }
MSG="同步環球節慶行事曆 $(git rev-parse --short HEAD)"

# 1. 根目錄網站：資料夾整個換新，根目錄檔案逐一覆蓋；ads.txt、robots.txt、apple-touch-icon.png、README.md 等根目錄專用檔案保留
for d in c m en css js data vendor; do rm -rf "${ROOT:?}/$d"; cp -R "$d" "$ROOT/$d"; done
cp ./*.html favicon.svg favicon-192.png og.png sitemap.xml "$ROOT/"
git -C "$ROOT" add -A
if git -C "$ROOT" diff --cached --quiet; then echo "根目錄網站沒有變更"; else git -C "$ROOT" commit -q -m "$MSG"; fi
for i in 1 2 3 4; do git -C "$ROOT" push -q origin HEAD:main && break; sleep $((2**i)); done

# 2. 舊網址轉址頁 → gh-pages
WT=$(mktemp -d)
git fetch -q origin gh-pages
git worktree add -q -f "$WT" origin/gh-pages
git -C "$WT" rm -q -r --ignore-unmatch . >/dev/null
node scripts/make-redirects.mjs "$WT"
git -C "$WT" add -A
if git -C "$WT" diff --cached --quiet; then echo "轉址頁沒有變更"; else git -C "$WT" commit -q -m "舊網址轉址頁（$MSG）"; fi
for i in 1 2 3 4; do git -C "$WT" push -q origin HEAD:gh-pages && break; sleep $((2**i)); done
git worktree remove -f "$WT"
echo "部署完成：https://mshmwr.github.io/"
