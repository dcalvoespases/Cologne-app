# Runs the app at home without Docker, on this computer only (http://localhost:8787).
# `tailscale serve --bg 8787` then gives your own devices a secure address. -Build: rebuild after an update.
param([switch]$Build)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if ($Build -or -not (Test-Path backend\node_modules)) { npm ci --prefix backend --no-audit --no-fund }
if ($Build -or -not (Test-Path frontend\dist\index.html)) {
  Push-Location frontend; npm ci --no-audit --no-fund; npx expo export -p web; Pop-Location
}
$env:HOST = '127.0.0.1'
node backend\src\server.ts
