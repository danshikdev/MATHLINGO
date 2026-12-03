#!/usr/bin/env bash
# macOS: double-click in Finder (first time: right-click → Open).
cd "$(dirname "$0")" || exit 1
bash scripts/launcher.sh "$@"
echo; read -r -p "Нажмите Enter, чтобы закрыть окно..." _
