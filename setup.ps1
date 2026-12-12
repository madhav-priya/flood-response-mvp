$ErrorActionPreference = "Stop"

$root = $PSScriptRoot
$selectedPython = $null
$selectedPythonArgs = @()

if (Get-Command py -ErrorAction SilentlyContinue) {
    & py -3.12 --version *> $null
    if ($LASTEXITCODE -eq 0) {
        $selectedPython = "py"
        $selectedPythonArgs = @("-3.12")
    }
}

if (-not $selectedPython) {
    $pythonCommand = Get-Command python -ErrorAction SilentlyContinue
    if (-not $pythonCommand) {
        throw "Python 3.12 or newer is required. Install Python, then rerun setup.ps1."
    }
    $selectedPython = $pythonCommand.Source
}

$pythonVersion = [version](& $selectedPython @selectedPythonArgs -c "import platform; print(platform.python_version())")
if ($pythonVersion -lt [version]"3.12") {
    throw "Python 3.12 or newer is required; found $pythonVersion."
}

$backendPath = Join-Path $root "backend"
$venvPath = Join-Path $backendPath ".venv"
$venvPython = Join-Path $venvPath "Scripts\python.exe"
if (-not (Test-Path $venvPython)) {
    & $selectedPython @selectedPythonArgs -m venv $venvPath
    if ($LASTEXITCODE -ne 0) { throw "Could not create the backend virtual environment." }
}

& $venvPython -m pip install -r (Join-Path $backendPath "requirements.txt")
if ($LASTEXITCODE -ne 0) { throw "Could not install backend dependencies." }

$envPath = Join-Path $root ".env"
if (-not (Test-Path $envPath)) {
    Copy-Item (Join-Path $root ".env.example") $envPath
    Write-Host "Created .env. Add your Agnes API key there to enable live triage."
}

$frontendPath = Join-Path $root "frontend"
Push-Location $frontendPath
try {
    npm ci
    if ($LASTEXITCODE -ne 0) { throw "Could not install frontend dependencies with npm ci." }
}
finally {
    Pop-Location
}

Write-Host "Setup complete. Run .\start-local.ps1 to start the local app."
