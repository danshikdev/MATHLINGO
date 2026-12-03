#!/usr/bin/env bash
# macOS: double-click in Finder. First time macOS blocks it: System Settings → Privacy & Security → «Open Anyway»,
# or run in Terminal: bash start.sh
cd "$(dirname "$0")" || exit 1
bash scripts/launcher.sh "$@"
echo; read -r -p "Нажмите Enter, чтобы закрыть окно..." _
