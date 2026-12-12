$ErrorActionPreference = "Stop"

$root = $PSScriptRoot
$python = Join-Path $root "backend\.venv\Scripts\python.exe"
if (-not (Test-Path $python) -or -not (Test-Path (Join-Path $root "frontend\node_modules"))) {
    & (Join-Path $root "setup.ps1")
    if ($LASTEXITCODE -ne 0) { throw "Project setup failed." }
}

function ConvertTo-PowerShellLiteral([string]$value) {
    return "'" + $value.Replace("'", "''") + "'"
}

$backendPath = Join-Path $root "backend"
$frontendPath = Join-Path $root "frontend"
$backendCommand = "`$Host.UI.RawUI.WindowTitle = 'RescueMind API'; Set-Location -LiteralPath $(ConvertTo-PowerShellLiteral $backendPath); & $(ConvertTo-PowerShellLiteral $python) -m uvicorn app.main:app --reload --host 127.0.0.1"
$frontendCommand = "`$Host.UI.RawUI.WindowTitle = 'RescueMind Web'; Set-Location -LiteralPath $(ConvertTo-PowerShellLiteral $frontendPath); npm run dev -- --host 127.0.0.1"

Start-Process powershell.exe -ArgumentList @("-NoExit", "-Command", $backendCommand) -WorkingDirectory $backendPath
Start-Process powershell.exe -ArgumentList @("-NoExit", "-Command", $frontendCommand) -WorkingDirectory $frontendPath
Write-Host "RescueMind is starting. Open http://127.0.0.1:5173 in this computer's browser."
Write-Host "Close each server window to stop that server."
