# Exposes the local dev stack on a temporary public HTTPS URL via a Cloudflare
# quick tunnel. No Cloudflare account or domain is needed; the *.trycloudflare.com
# URL is throwaway and dies with this process.
#
# Usage:
#   1. npm run dev:server                 (API on :3001)
#   2. $env:TUNNEL = '1'; npm run dev:client   (Vite on :5173, tunnel host allowed)
#   3. powershell -File scripts/tunnel.ps1
#
# Only :5173 is tunneled - Vite already proxies /api, /uploads and /socket.io
# through to :3001, so the whole app stays on a single public origin and the
# session cookie keeps working.

$ErrorActionPreference = 'Stop'

$exe = Join-Path $env:LOCALAPPDATA 'cloudflared\cloudflared.exe'
if (-not (Test-Path $exe)) {
    $found = Get-Command cloudflared -ErrorAction SilentlyContinue
    if ($found) {
        $exe = $found.Source
    } else {
        Write-Host 'cloudflared not found. Install it with:  winget install Cloudflare.cloudflared'
        exit 1
    }
}

& $exe tunnel --url http://localhost:5173
