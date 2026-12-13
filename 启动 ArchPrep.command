#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
url="http://127.0.0.1:${PORT:-4317}"
archprep_is_up() {
  /usr/bin/curl --noproxy '*' -fsS --max-time 1 "$url/api/health" 2>/dev/null | /usr/bin/grep -q '"app":"ArchPrep"'
}
if archprep_is_up; then
  /usr/bin/open "$url"
  exit
fi
if [[ ! -f dist/index.html ]]; then
  npm run build
fi
(
  for n in {1..40}; do
    if archprep_is_up; then
      /usr/bin/open "$url"
      exit
    fi
    sleep 0.25
  done
) &
echo 'ArchPrep 正在启动。学习时请保留此窗口，按 Ctrl+C 可停止服务。'
exec node server/index.mjs
