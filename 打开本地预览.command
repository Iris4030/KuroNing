#!/bin/zsh
# Starts the real settings + character preview independently of this chat.
set -eu
preview_dir=${0:A:h}
cd "$preview_dir"
preview_url='http://127.0.0.1:1420/dev/.preview-build/companion-confirmation-preview.html'
preview_log="${TMPDIR:-/tmp}/kuroning-confirmation-preview-${UID}.log"
preview_node=$(command -v node || true)
if [[ -z "$preview_node" ]]; then
  for candidate in /opt/homebrew/bin/node /usr/local/bin/node "$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node"; do
    if [[ -x "$candidate" ]]; then preview_node="$candidate";break;fi
  done
fi
if [[ -n "$preview_node" && -d node_modules/esbuild ]]; then
  "$preview_node" scripts/build-confirmation-preview.mjs
fi
if ! curl -fsS --max-time 2 "$preview_url" >/dev/null 2>&1; then
  nohup /usr/bin/python3 -u scripts/serve-confirmation-preview.py >"$preview_log" 2>&1 </dev/null &
  disown
  for attempt in {1..30}; do
    if curl -fsS --max-time 1 "$preview_url" >/dev/null 2>&1; then break;fi
    sleep .2
  done
fi
if ! curl -fsS --max-time 2 "$preview_url" >/dev/null 2>&1; then
  print "预览启动失败，请查看：$preview_log"
  read '?按回车关闭…'
  exit 1
fi
print "完整预览：$preview_url"
if [[ "${KURO_PREVIEW_NO_OPEN:-0}" != 1 ]]; then open "$preview_url";fi
