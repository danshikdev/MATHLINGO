#!/usr/bin/env bash
# Universal launcher: Python backend (FastAPI) + Next.js frontend — macOS and Linux.
# Usage: ./start.sh [--check] [--prod] [--test] [--reset-db] [--no-browser] [--no-install]
# Compatible with the bash 3.2 that ships with macOS.
set -u

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"

APP_NAME="App"; BACKEND_PORT=8000; FRONTEND_PORT=3000; DB_FILE="backend/data/app.db"
if [ -f "$ROOT/scripts/project.env" ]; then
  while IFS='=' read -r k v || [ -n "$k" ]; do
    v="$(printf '%s' "$v" | tr -d '\r')"
    case "$k" in
      APP_NAME) APP_NAME="$v";; BACKEND_PORT) BACKEND_PORT="$v";;
      FRONTEND_PORT) FRONTEND_PORT="$v";; DB_FILE) DB_FILE="$v";;
    esac
  done < "$ROOT/scripts/project.env"
fi

MIN_PY_MAJOR=3; MIN_PY_MINOR=10
MIN_NODE="18.18.0"
PY_FALLBACK="3.12.10"

CHECK=0; PROD=0; TEST=0; RESET_DB=0; NO_BROWSER=0; NO_INSTALL=0
for a in "$@"; do
  case "$a" in
    --check) CHECK=1;; --prod) PROD=1;; --test) TEST=1;; --reset-db) RESET_DB=1;;
    --no-browser) NO_BROWSER=1;; --no-install) NO_INSTALL=1;;
    -h|--help) sed -n '2,4p' "$0"; exit 0;;
    *) echo "Unknown option: $a"; exit 2;;
  esac
done

if [ -t 1 ]; then C='\033[36m'; G='\033[32m'; Y='\033[33m'; R='\033[31m'; D='\033[90m'; N='\033[0m'; else C=; G=; Y=; R=; D=; N=; fi
step() { printf "\n${C}==> %s${N}\n" "$1"; }
ok()   { printf "  ${G}[OK]${N}   %s\n" "$1"; }
info() { printf "  ${D}[..]${N}   %s\n" "$1"; }
warn() { printf "  ${Y}[!]${N}    %s\n" "$1"; }
fail() { printf "  ${R}[X]${N}    %s\n" "$1"; }
die()  { fail "$1"; echo; exit 1; }
has()  { command -v "$1" >/dev/null 2>&1; }

OS="$(uname -s)"
# Homebrew locations are not always on PATH in a double-clicked .command window
for p in /opt/homebrew/bin /usr/local/bin "/Library/Frameworks/Python.framework/Versions/3.12/bin" "$HOME/.local/bin" "$HOME/.local/node/bin"; do
  [ -d "$p" ] && case ":$PATH:" in *":$p:"*) ;; *) PATH="$p:$PATH";; esac
done
export PATH

ver_ge() { # ver_ge 18.19.0 18.18.0 → true
  [ "$(printf '%s\n%s\n' "$2" "$1" | sort -t. -k1,1n -k2,2n -k3,3n | head -n1)" = "$2" ]
}

sha() { # hash of the given files (missing files ignored)
  local f out=""
  for f in "$@"; do
    [ -f "$f" ] || continue
    if has shasum; then out="$out$(shasum -a 256 "$f" | cut -d' ' -f1)"; else out="$out$(sha256sum "$f" | cut -d' ' -f1)"; fi
  done
  echo "$out"
}

# ---------- Python ----------
find_python() {
  local c v
  # 3.12/3.13 first: every backend package has ready-made wheels for them (no compiler needed)
  for c in python3.12 python3.13 python3.11 python3.10 python3.14 python3 python; do
    has "$c" || continue
    v="$("$c" -c 'import sys, venv, sqlite3; print("%d.%d.%d" % sys.version_info[:3])' 2>/dev/null)" || continue
    if [ "${v%%.*}" -eq "$MIN_PY_MAJOR" ] && [ "$(echo "$v" | cut -d. -f2)" -ge "$MIN_PY_MINOR" ]; then
      PY="$c"; PY_VERSION="$v"; return 0
    fi
  done
  return 1
}

install_python() {
  [ "$NO_INSTALL" = 1 ] && die "Python 3.10+ не найден. Установите: https://www.python.org/downloads/"
  if [ "$OS" = "Darwin" ]; then
    if has brew; then
      info "Устанавливаю Python через Homebrew..."; brew install python@3.12 || die "brew install python@3.12 не удался"
    else
      local pkg="/tmp/python-$PY_FALLBACK-macos11.pkg"
      info "Скачиваю официальный установщик Python $PY_FALLBACK..."
      curl -fL --progress-bar -o "$pkg" "https://www.python.org/ftp/python/$PY_FALLBACK/python-$PY_FALLBACK-macos11.pkg" || die "Не удалось скачать Python"
      info "Установка (macOS попросит пароль администратора)..."
      sudo installer -pkg "$pkg" -target / || die "Установка Python не удалась"
    fi
    PATH="/Library/Frameworks/Python.framework/Versions/3.12/bin:/usr/local/bin:$PATH"; export PATH
  else
    if has apt-get; then sudo apt-get update && sudo apt-get install -y python3 python3-venv python3-pip || die "apt не смог установить Python"
    elif has dnf; then sudo dnf install -y python3 python3-pip || die "dnf не смог установить Python"
    else die "Установите Python 3.10+ через пакетный менеджер вашей системы"; fi
  fi
  hash -r
}

# ---------- Node.js ----------
node_version() { has node && node -v 2>/dev/null | sed 's/^v//'; }

install_node() {
  [ "$NO_INSTALL" = 1 ] && die "Node.js $MIN_NODE+ не найден. Установите LTS: https://nodejs.org/"
  if [ "$OS" = "Darwin" ] && has brew; then
    info "Устанавливаю Node.js через Homebrew..."; brew install node || die "brew install node не удался"
  else
    # Official LTS build into ~/.local/node (no admin rights needed)
    local arch ver os tarball dir
    case "$(uname -m)" in arm64|aarch64) arch=arm64;; x86_64|amd64) arch=x64;; *) die "Неизвестная архитектура $(uname -m)";; esac
    if [ "$OS" = "Darwin" ]; then os=darwin; else os=linux; fi
    ver="$(curl -fsSL https://nodejs.org/dist/index.json | tr '{' '\n' | grep '"lts":"' | head -n1 | sed 's/.*"version":"\([^"]*\)".*/\1/')"
    [ -n "$ver" ] || die "Не удалось узнать последнюю LTS-версию Node.js"
    tarball="node-$ver-$os-$arch.tar.gz"; dir="$HOME/.local/node"
    info "Скачиваю Node.js $ver..."
    curl -fL --progress-bar -o "/tmp/$tarball" "https://nodejs.org/dist/$ver/$tarball" || die "Не удалось скачать Node.js"
    rm -rf "$dir"; mkdir -p "$dir"
    tar -xzf "/tmp/$tarball" -C "$dir" --strip-components=1 || die "Не удалось распаковать Node.js"
    PATH="$dir/bin:$PATH"; export PATH
    local rc="$HOME/.zshrc"; [ "$OS" = "Darwin" ] || rc="$HOME/.bashrc"
    grep -q '.local/node/bin' "$rc" 2>/dev/null || echo 'export PATH="$HOME/.local/node/bin:$PATH"' >> "$rc"
  fi
  hash -r
}

port_free() { "$PY" -c "import socket,sys; s=socket.socket(); s.bind(('127.0.0.1', int(sys.argv[1]))); s.close()" "$1" 2>/dev/null; }
free_port() { local p=$1; while [ $p -lt $(( $1 + 50 )) ]; do port_free $p && { echo $p; return; }; p=$((p+1)); done; die "Нет свободного порта рядом с $1"; }

wait_http() { # url seconds pid
  local i=0
  while [ $i -lt $(( $2 * 2 )) ]; do
    kill -0 "$3" 2>/dev/null || return 1
    curl -fs -o /dev/null --max-time 3 "$1" && return 0
    sleep 0.5; i=$((i+1))
  done
  return 1
}

kill_tree() { # kills a process and all its children (npm → next → node)
  local pid=$1 child
  [ -n "$pid" ] || return 0
  for child in $(pgrep -P "$pid" 2>/dev/null); do kill_tree "$child"; done
  kill "$pid" 2>/dev/null
}

# =====================================================================
printf "\n  \033[35m%s — запуск (Python backend + Next.js frontend)\033[0m\n  ${D}Папка: %s${N}\n" "$APP_NAME" "$ROOT"
[ -d "$BACKEND/app" ] || die "Не найдена папка backend/app"
[ -f "$FRONTEND/package.json" ] || die "Не найден frontend/package.json"

step "1/6 Python (нужен $MIN_PY_MAJOR.$MIN_PY_MINOR+)"
PY=""; PY_VERSION=""
if ! find_python; then
  if [ "$CHECK" = 1 ]; then fail "Python 3.10+ не найден — при обычном запуске будет установлен."
  else
    warn "Python 3.10+ не найден (в macOS по умолчанию бывает 3.9) — устанавливаю."
    install_python
    find_python || die "Python установлен, но не найден. Откройте новое окно терминала и запустите снова."
  fi
fi
[ -n "$PY" ] && ok "Python $PY_VERSION ($PY)"

step "2/6 Node.js (нужен $MIN_NODE+ для Next.js 15)"
NV="$(node_version)"
if [ -z "$NV" ] || ! ver_ge "$NV" "$MIN_NODE"; then
  [ -n "$NV" ] && warn "Найден Node.js $NV — слишком старый." || warn "Node.js не найден."
  if [ "$CHECK" = 1 ]; then fail "При обычном запуске Node.js LTS будет установлен."
  else
    install_node; NV="$(node_version)"
    { [ -n "$NV" ] && ver_ge "$NV" "$MIN_NODE"; } || die "Node.js установлен, но не найден. Откройте новое окно терминала и запустите снова."
  fi
fi
[ -n "$NV" ] && ok "Node.js $NV" && { has npm && ok "npm $(npm -v)" || fail "npm не найден"; }

step "3/6 База данных"
DB_PATH="$ROOT/$DB_FILE"
ok "SQLite — встроен в Python, скачивать ничего не нужно."
if [ "$RESET_DB" = 1 ] && [ -f "$DB_PATH" ]; then rm -f "$DB_PATH" "$DB_PATH-wal" "$DB_PATH-shm"; warn "База удалена (будет создана заново)."; fi
[ -f "$DB_PATH" ] && ok "Файл базы: $DB_PATH" || info "Файл базы будет создан при первом запуске: $DB_PATH"

if [ "$CHECK" = 1 ]; then
  step "Проверка зависимостей проектов"
  [ -x "$BACKEND/.venv/bin/python" ] && ok "backend/.venv есть" || info "backend/.venv будет создан"
  [ -d "$FRONTEND/node_modules" ] && ok "frontend/node_modules есть" || info "frontend/node_modules будет установлен (npm install)"
  echo; ok "Проверка завершена. Для запуска: ./start.sh"; exit 0
fi

step "4/6 Backend: виртуальное окружение и пакеты (pip)"
VENV="$BACKEND/.venv"; VPY="$VENV/bin/python"
if [ -d "$VENV" ] && [ ! -x "$VPY" ]; then warn "Повреждённое .venv — пересоздаю."; rm -rf "$VENV"; fi
if [ ! -x "$VPY" ]; then info "Создаю backend/.venv ..."; "$PY" -m venv "$VENV" || die "Не удалось создать виртуальное окружение (Linux: sudo apt install python3-venv)"; fi
REQ="$BACKEND/requirements.txt"; [ "$TEST" = 1 ] && REQ="$BACKEND/requirements-dev.txt"
H="$(sha "$BACKEND/requirements.txt" "$REQ")"
if [ "$(cat "$VENV/.installed" 2>/dev/null)" != "$H" ]; then
  info "Устанавливаю Python-пакеты (FastAPI, Uvicorn, ...) — первый раз 1-2 минуты."
  "$VPY" -m pip install --disable-pip-version-check -q --upgrade pip
  "$VPY" -m pip install --disable-pip-version-check -q -r "$REQ" || die "pip install завершился с ошибкой (проверьте интернет)."
  echo "$H" > "$VENV/.installed"; ok "Python-пакеты установлены."
else ok "Python-пакеты уже установлены."; fi

step "5/6 Frontend: пакеты (npm install)"
H="$(sha "$FRONTEND/package.json" "$FRONTEND/package-lock.json")"
if [ "$(cat "$FRONTEND/node_modules/.installed" 2>/dev/null)" != "$H" ]; then
  info "Устанавливаю npm-пакеты (Next.js, React, ...) — первый раз 1-3 минуты."
  (cd "$FRONTEND" && npm install --no-audit --no-fund --loglevel=error --fetch-retries=5 --fetch-retry-mintimeout=20000 --fetch-retry-maxtimeout=120000 --fetch-timeout=300000) || die "npm install завершился с ошибкой (проверьте интернет)."
  sha "$FRONTEND/package.json" "$FRONTEND/package-lock.json" > "$FRONTEND/node_modules/.installed"; ok "npm-пакеты установлены."
else ok "npm-пакеты уже установлены."; fi

if [ "$TEST" = 1 ]; then
  step "Тесты"
  (cd "$BACKEND" && "$VPY" -m pytest -q); B=$?
  (cd "$FRONTEND" && npm test); F=$?
  [ $B -eq 0 ] && [ $F -eq 0 ] && { ok "Все тесты прошли."; exit 0; } || die "Есть упавшие тесты."
fi

step "6/6 Запуск"
BP="$(free_port "$BACKEND_PORT")"; FP="$(free_port "$FRONTEND_PORT")"
[ "$BP" != "$BACKEND_PORT" ] && warn "Порт $BACKEND_PORT занят — backend будет на $BP"
[ "$FP" != "$FRONTEND_PORT" ] && warn "Порт $FRONTEND_PORT занят — frontend будет на $FP"
# Both servers listen on 127.0.0.1 only (not reachable from the network)
API="http://127.0.0.1:$BP"; WEB="http://localhost:$FP"; WEB_CHECK="http://127.0.0.1:$FP"
printf '# Generated by scripts/launcher.sh on every start\nNEXT_PUBLIC_API_URL=%s\n' "$API" > "$FRONTEND/.env.local"

BPID=""; FPID=""
cleanup() { local code=$?; trap - INT TERM HUP EXIT; echo; info "Останавливаю..."; kill_tree "$FPID"; kill_tree "$BPID"; exit $code; }
trap cleanup INT TERM HUP EXIT

info "Backend:  $API   (документация API: $API/docs)"
(cd "$BACKEND" && exec "$VPY" -m uvicorn app.main:app --host 127.0.0.1 --port "$BP") & BPID=$!
wait_http "$API/api/health" 60 "$BPID" || die "Backend не запустился — смотрите сообщения выше."
ok "Backend работает, база данных готова."

if [ "$PROD" = 1 ]; then
  info "Сборка frontend (next build)..."
  (cd "$FRONTEND" && npm run build) || die "next build завершился с ошибкой."
  (cd "$FRONTEND" && exec npm run start -- --port "$FP" --hostname 127.0.0.1) & FPID=$!
else
  (cd "$FRONTEND" && exec npm run dev -- --port "$FP" --hostname 127.0.0.1) & FPID=$!
fi
info "Frontend: $WEB  (первая компиляция может занять до минуты)"
wait_http "$WEB_CHECK" 240 "$FPID" || die "Frontend не запустился — смотрите сообщения выше."
ok "Frontend работает."
if [ "$NO_BROWSER" = 0 ]; then
  if has open; then open "$WEB"; elif has xdg-open; then xdg-open "$WEB" >/dev/null 2>&1; fi
fi
printf "\n  ${G}Готово!  Сайт: %s    API: %s/docs${N}\n  ${G}Чтобы остановить — Ctrl+C или закройте окно.${N}\n\n" "$WEB" "$API"
while kill -0 "$BPID" 2>/dev/null && kill -0 "$FPID" 2>/dev/null; do sleep 1; done
fail "Один из серверов остановился."
