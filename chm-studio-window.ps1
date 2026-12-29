param(
    [int]$Port = 0
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$exe = Join-Path $root "chm-studio.exe"

if (-not (Test-Path -LiteralPath $exe)) {
    Write-Host "chm-studio.exe was not found next to this launcher."
    exit 1
}

if ($Port -le 0) {
    if ($env:CHM_STUDIO_PORT) {
        $Port = [int]$env:CHM_STUDIO_PORT
    } else {
        $Port = 8787
    }
}

$env:CHM_STUDIO_PORT = [string]$Port
$env:CHM_STUDIO_UI = "ui/apple"
$url = "http://127.0.0.1:$Port/"
$appUrl = $url + "?v=" + [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()

$server = Start-Process -FilePath $exe -WorkingDirectory $root -WindowStyle Hidden -PassThru
$ready = $false
for ($i = 0; $i -lt 100; $i++) {
    try {
        $r = Invoke-WebRequest -UseBasicParsing -Uri ($url + "api/health") -TimeoutSec 1
        if ($r.StatusCode -eq 200) {
            $ready = $true
            break
        }
    } catch {
    }
    Start-Sleep -Milliseconds 150
}

if (-not $ready) {
    Stop-Process -Id $server.Id -Force -ErrorAction SilentlyContinue
    Write-Host "chm-studio did not start. Check that port $Port is free."
    exit 1
}

$browser = $null
$candidates = @(
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
    "${env:ProgramFiles}\Microsoft\Edge\Application\msedge.exe",
    "${env:ProgramFiles}\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe"
)
foreach ($candidate in $candidates) {
    if ($candidate -and (Test-Path -LiteralPath $candidate)) {
        $browser = $candidate
        break
    }
}

if (-not $browser) {
    Write-Host "Edge/Chrome not found. Opening the local page in the default browser."
    Start-Process $url
    Write-Host "Server: $url"
    Wait-Process -Id $server.Id
    exit 0
}

$profileDir = Join-Path $env:LOCALAPPDATA "ChmStudio\WindowProfile"
New-Item -ItemType Directory -Force -Path $profileDir | Out-Null
$browserArgs = @(
    "--app=$appUrl",
    "--window-size=1360,900",
    "--user-data-dir=$profileDir",
    "--no-first-run",
    "--disable-extensions",
    "--disable-background-mode",
    "--disable-features=msEdgeSidebarV2,msEdgeDiscover"
)
$app = Start-Process -FilePath $browser -ArgumentList $browserArgs -PassThru
Wait-Process -Id $app.Id
Stop-Process -Id $server.Id -Force -ErrorAction SilentlyContinue
