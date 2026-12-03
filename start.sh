#!/usr/bin/env bash
# macOS / Linux: ./start.sh   (options: --check --prod --test --reset-db --no-browser --no-install)
exec bash "$(cd "$(dirname "$0")" && pwd)/scripts/launcher.sh" "$@"
