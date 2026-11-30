$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$appPath = Join-Path $projectRoot 'dist\VoxMiko-Studio-win32-x64\VoxMiko Studio.exe'

if (-not (Test-Path -LiteralPath $appPath)) {
  & (Join-Path $projectRoot 'build.ps1')
}

Start-Process -FilePath $appPath -WindowStyle Normal

