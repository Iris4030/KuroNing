#!/bin/zsh
# Double-click on macOS. Reuses the existing preview or starts this checkout.
set -eu
preview_dir=${0:A:h}
cd "$preview_dir"
preview_url='http://127.0.0.1:1420/desktop-review.html?breed=test-boy'
preview_log="${TMPDIR:-/tmp}/kuroning-preview-${UID}.log"
preview_node=''
for candidate in /opt/homebrew/bin/node /usr/local/bin/node "$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node" "$(command -v node || true)"; do
  # Embedded app runtimes may reject Vite's native modules on macOS.
  if [[ -x "$candidate" && "$candidate" != *.app/Contents/Resources/* ]]; then preview_node="$candidate";break;fi
done
if [[ -z "$preview_node" || ! -f node_modules/vite/bin/vite.js ]]; then
  print '未找到 Node 或本地依赖，请在仓库中安装依赖后再打开。'
  read '?按回车关闭…'
  exit 1
fi
if ! curl -fsS --max-time 2 'http://127.0.0.1:1420/desktop-review.html' 2>/dev/null | /usr/bin/grep -q '/src/boyDesktopReview.ts'; then
  nohup "$preview_node" node_modules/vite/bin/vite.js --host 127.0.0.1 --port 1420 >"$preview_log" 2>&1 < /dev/null &
  disown
  for attempt in {1..30}; do
    if curl -fsS --max-time 1 'http://127.0.0.1:1420/desktop-review.html' 2>/dev/null | /usr/bin/grep -q '/src/boyDesktopReview.ts'; then break;fi
    sleep .25
  done
fi
if ! curl -fsS --max-time 2 'http://127.0.0.1:1420/desktop-review.html' 2>/dev/null | /usr/bin/grep -q '/src/boyDesktopReview.ts'; then
  print "预览没有启动成功，请查看：$preview_log"
  read '?按回车关闭…'
  exit 1
fi
print "本地预览已就绪：$preview_url"
if [[ "${KURO_PREVIEW_NO_OPEN:-0}" != 1 ]]; then open "$preview_url";fi
