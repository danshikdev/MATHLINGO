<#
  Universal launcher: Python backend (FastAPI) + Next.js frontend.
  Windows PowerShell 5.1+ / PowerShell 7. Started by start.bat.

  Parameters:
    -Check      only check what is installed, start nothing
    -Prod       production mode (next build + next start)
    -Test       run backend (pytest) and frontend tests, then exit
    -ResetDb    delete the SQLite database (it is recreated on start)
    -NoBrowser  do not open the browser
    -NoInstall  never install Python/Node automatically, only report
#>
param(
  [switch]$Check,
  [switch]$Prod,
  [switch]$Test,
  [switch]$ResetDb,
  [switch]$NoBrowser,
  [switch]$NoInstall
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'   # Invoke-WebRequest is ~10x faster without the progress bar
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}
try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12 } catch {}

$Root = Split-Path -Parent $PSScriptRoot
$Backend = Join-Path $Root 'backend'
$Frontend = Join-Path $Root 'frontend'

# ---------- project settings (scripts/project.env) ----------
$Cfg = @{ APP_NAME = 'App'; BACKEND_PORT = '8000'; FRONTEND_PORT = '3000'; DB_FILE = 'backend/data/app.db' }
$cfgFile = Join-Path $PSScriptRoot 'project.env'
if (Test-Path $cfgFile) {
  foreach ($line in Get-Content $cfgFile -Encoding UTF8) {
    if ($line -match '^\s*([A-Z_]+)\s*=\s*(.*?)\s*$') { $Cfg[$Matches[1]] = $Matches[2] }
  }
}
$MinPython = [Version]'3.10'
$MinNode = [Version]'18.18'
$PyFallbackVersion = '3.12.10'   # last 3.12 release with an official Windows installer

# ---------- output helpers ----------
function Step($t) { Write-Host ''; Write-Host "==> $t" -ForegroundColor Cyan }
function Ok($t)   { Write-Host "  [OK]   $t" -ForegroundColor Green }
function Info($t) { Write-Host "  [..]   $t" -ForegroundColor Gray }
function Warn($t) { Write-Host "  [!]    $t" -ForegroundColor Yellow }
function Fail($t) { Write-Host "  [X]    $t" -ForegroundColor Red }
function Die($t)  { Fail $t; Write-Host ''; exit 1 }

function Refresh-Path {
  $machine = [Environment]::GetEnvironmentVariable('Path', 'Machine')
  $user = [Environment]::GetEnvironmentVariable('Path', 'User')
  $env:Path = (@($machine, $user) | Where-Object { $_ }) -join ';'
  # common per-user install locations (in case the installer did not update PATH yet)
  $extra = @(
    "$env:LOCALAPPDATA\Programs\Python\Python313", "$env:LOCALAPPDATA\Programs\Python\Python312",
    "$env:LOCALAPPDATA\Programs\Python\Launcher", "$env:ProgramFiles\nodejs", "$env:LOCALAPPDATA\Programs\nodejs"
  )
  foreach ($p in $extra) { if ((Test-Path $p) -and ($env:Path -notlike "*$p*")) { $env:Path = "$p;$env:Path" } }
}

function Has-Command($name) { return [bool](Get-Command $name -ErrorAction SilentlyContinue) }
function Has-Winget { return (Has-Command 'winget') }
function Arch { if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'arm64' } else { 'amd64' } }

function Download($url, $dest) {
  Info "Скачиваю $url"
  Invoke-WebRequest -Uri $url -OutFile $dest -UseBasicParsing
}

# ---------- Python ----------
function Get-PythonVersion([string]$cmdLine) {
  try {
    $parts = $cmdLine -split ' '
    $exe = $parts[0]; $args0 = @(); if ($parts.Length -gt 1) { $args0 = $parts[1..($parts.Length - 1)] }
    $out = & $exe @args0 -c "import sys, venv, sqlite3; print('%d.%d.%d' % sys.version_info[:3])" 2>$null
    if ($LASTEXITCODE -eq 0 -and $out -match '^\d+\.\d+\.\d+$') { return [Version]$out }
  } catch {}
  return $null
}

function Find-Python {
  # Command lines as plain strings (avoids PowerShell flattening nested arrays)
  $candidates = @('py -3.13', 'py -3.12', 'py -3.11', 'py -3.10', 'py -3', 'python', 'python3')
  foreach ($c in $candidates) {
    $exe = ($c -split ' ')[0]
    if (-not (Has-Command $exe)) { continue }
    $v = Get-PythonVersion $c
    if ($v -and $v -ge $MinPython) { return @{ Cmd = [string[]]($c -split ' '); Line = $c; Version = $v } }
  }
  return $null
}

function Install-Python {
  if ($NoInstall) { Die "Python $MinPython+ не найден. Установите с https://www.python.org/downloads/ (галочка 'Add python.exe to PATH')." }
  if (Has-Winget) {
    Info 'Устанавливаю Python 3.12 через winget...'
    winget install -e --id Python.Python.3.12 --scope user --silent --accept-package-agreements --accept-source-agreements
  } else {
    $arch = Arch
    $file = Join-Path $env:TEMP "python-$PyFallbackVersion-$arch.exe"
    Download "https://www.python.org/ftp/python/$PyFallbackVersion/python-$PyFallbackVersion-$arch.exe" $file
    Info 'Запускаю установщик Python (без прав администратора, только для текущего пользователя)...'
    Start-Process -FilePath $file -ArgumentList '/quiet', 'InstallAllUsers=0', 'PrependPath=1', 'Include_launcher=1', 'Include_test=0' -Wait
  }
  Refresh-Path
}

# ---------- Node.js ----------
function Get-NodeVersion {
  if (-not (Has-Command 'node')) { return $null }
  try {
    $out = (& node -v 2>$null)
    if ($out -match '^v(\d+\.\d+\.\d+)') { return [Version]$Matches[1] }
  } catch {}
  return $null
}

function Install-Node {
  if ($NoInstall) { Die "Node.js $MinNode+ не найден. Установите LTS с https://nodejs.org/" }
  if (Has-Winget) {
    Info 'Устанавливаю Node.js LTS через winget (может появиться окно UAC — нажмите «Да»)...'
    winget install -e --id OpenJS.NodeJS.LTS --silent --accept-package-agreements --accept-source-agreements
    Refresh-Path
    if (Get-NodeVersion) { return }
    Warn 'winget не справился — ставлю портативную версию Node.js.'
  }
  # Portable Node.js (zip) into the user profile: no admin rights needed.
  $index = Invoke-RestMethod -Uri 'https://nodejs.org/dist/index.json' -UseBasicParsing
  $lts = $index | Where-Object { $_.lts } | Select-Object -First 1
  $ver = $lts.version
  $arch = if ((Arch) -eq 'arm64') { 'arm64' } else { 'x64' }
  $zip = Join-Path $env:TEMP "node-$ver-win-$arch.zip"
  Download "https://nodejs.org/dist/$ver/node-$ver-win-$arch.zip" $zip
  $dest = Join-Path $env:LOCALAPPDATA 'Programs'
  New-Item -ItemType Directory -Force -Path $dest | Out-Null
  Expand-Archive -Path $zip -DestinationPath $dest -Force
  $nodeDir = Join-Path $dest "node-$ver-win-$arch"
  $target = Join-Path $dest 'nodejs'
  if (Test-Path $target) { Remove-Item $target -Recurse -Force }
  Rename-Item $nodeDir 'nodejs'
  $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
  if ($userPath -notlike "*$target*") { [Environment]::SetEnvironmentVariable('Path', "$target;$userPath", 'User') }
  Refresh-Path
}

# ---------- misc helpers ----------
function File-Hash([string[]]$files) {
  $sb = New-Object Text.StringBuilder
  foreach ($f in $files) { if (Test-Path $f) { [void]$sb.Append((Get-FileHash $f -Algorithm SHA256).Hash) } }
  return $sb.ToString()
}

function Test-PortFree([int]$port) {
  try {
    $l = New-Object Net.Sockets.TcpListener([Net.IPAddress]::Loopback, $port)
    $l.Start(); $l.Stop(); return $true
  } catch { return $false }
}

function Find-FreePort([int]$start) {
  for ($p = $start; $p -lt $start + 50; $p++) { if (Test-PortFree $p) { return $p } }
  Die "Нет свободного порта рядом с $start"
}

function Wait-Http([string]$url, [int]$seconds, $proc) {
  $deadline = (Get-Date).AddSeconds($seconds)
  while ((Get-Date) -lt $deadline) {
    if ($proc -and $proc.HasExited) { return $false }
    try {
      $r = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 3
      if ($r.StatusCode -lt 500) { return $true }
    } catch {}
    Start-Sleep -Milliseconds 700
  }
  return $false
}

function Stop-Tree($proc) {
  # taskkill /T also stops child processes (npm -> next -> node)
  try { if ($proc -and -not $proc.HasExited) { & taskkill /PID $proc.Id /T /F | Out-Null } } catch {}
}

# =====================================================================
Write-Host ''
Write-Host "  $($Cfg.APP_NAME) - запуск (Python backend + Next.js frontend)" -ForegroundColor Magenta
Write-Host "  Папка: $Root" -ForegroundColor DarkGray

if (-not (Test-Path (Join-Path $Backend 'app'))) { Die "Не найдена папка backend\app. Запускайте start.bat из корня проекта." }
if (-not (Test-Path (Join-Path $Frontend 'package.json'))) { Die "Не найдена папка frontend\package.json." }

Refresh-Path

# ---------- 1. Python ----------
Step "1/6 Python (нужен $MinPython+)"
$py = Find-Python
if (-not $py) {
  if ($Check) { Fail 'Python не найден — при обычном запуске будет установлен автоматически.' }
  else {
    Warn 'Python не найден — устанавливаю.'
    Install-Python
    $py = Find-Python
    if (-not $py) { Die 'Python установлен, но не виден в этом окне. Закройте окно и запустите start.bat ещё раз.' }
  }
}
if ($py) { Ok "Python $($py.Version)  ($($py.Line))" }

# ---------- 2. Node.js ----------
Step "2/6 Node.js (нужен $MinNode+ для Next.js 15)"
$nodeV = Get-NodeVersion
if (-not $nodeV -or $nodeV -lt $MinNode) {
  if ($nodeV) { Warn "Найден Node.js $nodeV — слишком старый." } else { Warn 'Node.js не найден.' }
  if ($Check) { Fail 'При обычном запуске Node.js LTS будет установлен автоматически.' }
  else {
    Install-Node
    $nodeV = Get-NodeVersion
    if (-not $nodeV -or $nodeV -lt $MinNode) { Die 'Node.js установлен, но не виден. Закройте окно и запустите start.bat ещё раз.' }
  }
}
if ($nodeV) {
  Ok "Node.js $nodeV"
  if (Has-Command 'npm') { Ok ("npm " + (& npm -v)) } else { Fail 'npm не найден (обычно ставится вместе с Node.js).' }
}

# ---------- 3. Database ----------
Step '3/6 База данных'
$dbPath = Join-Path $Root ($Cfg.DB_FILE -replace '/', '\')
Ok 'SQLite — встроен в Python, скачивать ничего не нужно.'
if ($ResetDb -and (Test-Path $dbPath)) {
  Remove-Item $dbPath -Force
  foreach ($s in '-wal', '-shm') { if (Test-Path "$dbPath$s") { Remove-Item "$dbPath$s" -Force } }
  Warn 'База удалена (будет создана заново с заданиями).'
}
if (Test-Path $dbPath) { Ok "Файл базы: $dbPath" } else { Info "Файл базы будет создан при первом запуске: $dbPath" }

if ($Check) {
  Step 'Проверка зависимостей проектов'
  if (Test-Path (Join-Path $Backend '.venv\Scripts\python.exe')) { Ok 'backend\.venv есть' } else { Info 'backend\.venv будет создан' }
  if (Test-Path (Join-Path $Frontend 'node_modules')) { Ok 'frontend\node_modules есть' } else { Info 'frontend\node_modules будет установлен (npm install)' }
  Write-Host ''; Ok 'Проверка завершена. Для запуска: start.bat'; exit 0
}

# ---------- 4. Backend dependencies ----------
Step '4/6 Backend: виртуальное окружение и пакеты (pip)'
$venv = Join-Path $Backend '.venv'
$venvPy = Join-Path $venv 'Scripts\python.exe'
if ((Test-Path $venv) -and -not (Test-Path $venvPy)) { Warn 'Повреждённое .venv — пересоздаю.'; Remove-Item $venv -Recurse -Force }
if (-not (Test-Path $venvPy)) {
  Info 'Создаю backend\.venv ...'
  $exe = $py.Cmd[0]; $pre = @(); if ($py.Cmd.Length -gt 1) { $pre = $py.Cmd[1..($py.Cmd.Length - 1)] }
  & $exe @pre -m venv $venv
  if ($LASTEXITCODE -ne 0) { Die 'Не удалось создать виртуальное окружение.' }
}
$reqFile = if ($Test) { Join-Path $Backend 'requirements-dev.txt' } else { Join-Path $Backend 'requirements.txt' }
$reqHash = File-Hash @((Join-Path $Backend 'requirements.txt'), $reqFile)
$reqStamp = Join-Path $venv '.installed'
if (-not (Test-Path $reqStamp) -or (Get-Content $reqStamp -Raw).Trim() -ne $reqHash) {
  Info 'Устанавливаю Python-пакеты (FastAPI, Uvicorn, ...) — первый раз 1-2 минуты.'
  & $venvPy -m pip install --disable-pip-version-check -q --upgrade pip
  & $venvPy -m pip install --disable-pip-version-check -q -r $reqFile
  if ($LASTEXITCODE -ne 0) { Die 'pip install завершился с ошибкой (проверьте интернет).' }
  Set-Content -Path $reqStamp -Value $reqHash -Encoding ASCII
  Ok 'Python-пакеты установлены.'
} else { Ok 'Python-пакеты уже установлены.' }

# ---------- 5. Frontend dependencies ----------
Step '5/6 Frontend: пакеты (npm install)'
$nm = Join-Path $Frontend 'node_modules'
$pkgHash = File-Hash @((Join-Path $Frontend 'package.json'), (Join-Path $Frontend 'package-lock.json'))
$pkgStamp = Join-Path $nm '.installed'
if (-not (Test-Path $pkgStamp) -or (Get-Content $pkgStamp -Raw).Trim() -ne $pkgHash) {
  Info 'Устанавливаю npm-пакеты (Next.js, React, ...) — первый раз 1-3 минуты.'
  Push-Location $Frontend
  try { & npm install --no-audit --no-fund --loglevel=error --fetch-retries=5 --fetch-retry-mintimeout=20000 --fetch-retry-maxtimeout=120000 --fetch-timeout=300000 } finally { Pop-Location }
  if ($LASTEXITCODE -ne 0) { Die 'npm install завершился с ошибкой (проверьте интернет).' }
  $pkgHash = File-Hash @((Join-Path $Frontend 'package.json'), (Join-Path $Frontend 'package-lock.json'))
  Set-Content -Path $pkgStamp -Value $pkgHash -Encoding ASCII
  Ok 'npm-пакеты установлены.'
} else { Ok 'npm-пакеты уже установлены.' }

# ---------- tests ----------
if ($Test) {
  Step 'Тесты'
  Push-Location $Backend; try { & $venvPy -m pytest -q } finally { Pop-Location }
  $b = $LASTEXITCODE
  Push-Location $Frontend; try { & npm test } finally { Pop-Location }
  $f = $LASTEXITCODE
  if ($b -eq 0 -and $f -eq 0) { Ok 'Все тесты прошли.'; exit 0 } else { Die 'Есть упавшие тесты.' }
}

# ---------- 6. Start ----------
Step '6/6 Запуск'
$bp = Find-FreePort ([int]$Cfg.BACKEND_PORT)
$fp = Find-FreePort ([int]$Cfg.FRONTEND_PORT)
if ($bp -ne [int]$Cfg.BACKEND_PORT) { Warn "Порт $($Cfg.BACKEND_PORT) занят — backend будет на $bp" }
if ($fp -ne [int]$Cfg.FRONTEND_PORT) { Warn "Порт $($Cfg.FRONTEND_PORT) занят — frontend будет на $fp" }
# Both servers listen on 127.0.0.1 only: no Windows Firewall popup, not reachable from the network.
$apiUrl = "http://127.0.0.1:$bp"
$webUrl = "http://localhost:$fp"
$webCheck = "http://127.0.0.1:$fp"

# The frontend learns where the API is from .env.local (rewritten on every start)
Set-Content -Path (Join-Path $Frontend '.env.local') -Encoding ASCII -Value @(
  '# Generated by scripts/launcher.ps1 on every start',
  "NEXT_PUBLIC_API_URL=$apiUrl"
)

$backendProc = $null; $frontendProc = $null
try {
  Info "Backend:  $apiUrl   (документация API: $apiUrl/docs)"
  $backendProc = Start-Process -FilePath $venvPy -ArgumentList '-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', "$bp" `
    -WorkingDirectory $Backend -NoNewWindow -PassThru
  if (-not (Wait-Http "$apiUrl/api/health" 60 $backendProc)) { Die 'Backend не запустился — смотрите сообщения выше.' }
  Ok 'Backend работает, база данных готова.'

  Push-Location $Frontend
  try {
    if ($Prod) {
      Info 'Сборка frontend (next build)...'
      & npm run build
      if ($LASTEXITCODE -ne 0) { Die 'next build завершился с ошибкой.' }
      $frontendProc = Start-Process -FilePath 'npm.cmd' -ArgumentList 'run', 'start', '--', '--port', "$fp", '--hostname', '127.0.0.1' -WorkingDirectory $Frontend -NoNewWindow -PassThru
    } else {
      $frontendProc = Start-Process -FilePath 'npm.cmd' -ArgumentList 'run', 'dev', '--', '--port', "$fp", '--hostname', '127.0.0.1' -WorkingDirectory $Frontend -NoNewWindow -PassThru
    }
  } finally { Pop-Location }

  Info "Frontend: $webUrl  (первая компиляция может занять до минуты)"
  if (-not (Wait-Http $webCheck 240 $frontendProc)) { Die 'Frontend не запустился — смотрите сообщения выше.' }
  Ok 'Frontend работает.'
  if (-not $NoBrowser) { Start-Process $webUrl }

  Write-Host ''
  Write-Host "  Готово!  Сайт: $webUrl    API: $apiUrl/docs" -ForegroundColor Green
  Write-Host '  Чтобы остановить — нажмите Ctrl+C или закройте это окно.' -ForegroundColor Green
  Write-Host ''
  while (-not $backendProc.HasExited -and -not $frontendProc.HasExited) { Start-Sleep -Seconds 1 }
  if ($backendProc.HasExited) { Fail 'Backend остановился.' }
  if ($frontendProc.HasExited) { Fail 'Frontend остановился.' }
} finally {
  Stop-Tree $frontendProc
  Stop-Tree $backendProc
}
