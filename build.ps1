param(
  [string]$ElectronVersion = '45.5.0'
)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$runtimeRoot = Join-Path $projectRoot '.runtime'
$downloadRoot = Join-Path $runtimeRoot 'downloads'
$electronRoot = Join-Path $runtimeRoot "electron-$ElectronVersion"
$distRoot = Join-Path $projectRoot 'dist'
$appDist = Join-Path $distRoot 'VoxMiko-Studio-win32-x64'
$zipName = "electron-v$ElectronVersion-win32-x64.zip"
$zipPath = Join-Path $downloadRoot $zipName
$checksumsPath = Join-Path $downloadRoot "SHASUMS256-v$ElectronVersion.txt"
$releaseBase = "https://github.com/electron/electron/releases/download/v$ElectronVersion"

& (Join-Path $projectRoot 'generate-audio.ps1') -ProjectRoot $projectRoot

New-Item -ItemType Directory -Force -Path $downloadRoot | Out-Null

if (-not (Test-Path -LiteralPath $zipPath)) {
  Write-Host "Downloading Electron $ElectronVersion..."
  Invoke-WebRequest -Uri "$releaseBase/$zipName" -OutFile $zipPath
}

if (-not (Test-Path -LiteralPath $checksumsPath)) {
  Invoke-WebRequest -Uri "$releaseBase/SHASUMS256.txt" -OutFile $checksumsPath
}

$checksumLine = Get-Content -LiteralPath $checksumsPath | Where-Object { $_ -match [regex]::Escape($zipName) } | Select-Object -First 1
if (-not $checksumLine) { throw "Checksum for $zipName was not found." }
$expectedHash = ($checksumLine -split '\s+')[0].ToUpperInvariant()
$actualHash = (Get-FileHash -LiteralPath $zipPath -Algorithm SHA256).Hash.ToUpperInvariant()
if ($expectedHash -ne $actualHash) { throw 'Electron archive checksum validation failed.' }

if (-not (Test-Path -LiteralPath (Join-Path $electronRoot 'electron.exe'))) {
  if (Test-Path -LiteralPath $electronRoot) { Remove-Item -LiteralPath $electronRoot -Recurse -Force }
  New-Item -ItemType Directory -Force -Path $electronRoot | Out-Null
  Expand-Archive -LiteralPath $zipPath -DestinationPath $electronRoot
}

if (Test-Path -LiteralPath $appDist) { Remove-Item -LiteralPath $appDist -Recurse -Force }
New-Item -ItemType Directory -Force -Path $appDist | Out-Null
Copy-Item -Path (Join-Path $electronRoot '*') -Destination $appDist -Recurse -Force

$resourcesApp = Join-Path $appDist 'resources\app'
New-Item -ItemType Directory -Force -Path $resourcesApp | Out-Null
Copy-Item -LiteralPath (Join-Path $projectRoot 'package.json') -Destination $resourcesApp
Copy-Item -LiteralPath (Join-Path $projectRoot 'main.js') -Destination $resourcesApp
Copy-Item -LiteralPath (Join-Path $projectRoot 'preload.js') -Destination $resourcesApp
Copy-Item -LiteralPath (Join-Path $projectRoot 'renderer') -Destination $resourcesApp -Recurse

$defaultApp = Join-Path $appDist 'resources\default_app.asar'
if (Test-Path -LiteralPath $defaultApp) { Remove-Item -LiteralPath $defaultApp -Force }

$sourceExe = Join-Path $appDist 'electron.exe'
$targetExe = Join-Path $appDist 'VoxMiko Studio.exe'
Move-Item -LiteralPath $sourceExe -Destination $targetExe

$portableZip = Join-Path $distRoot 'VoxMiko-Studio-0.1.0-beta.2-win-x64-portable.zip'
if (Test-Path -LiteralPath $portableZip) { Remove-Item -LiteralPath $portableZip -Force }
Compress-Archive -Path $appDist -DestinationPath $portableZip -CompressionLevel Optimal

Write-Host "Build complete: $targetExe"
Write-Host "Portable archive: $portableZip"

$innoCandidates = @(
  (Join-Path $runtimeRoot 'innosetup-7\ISCC.exe'),
  (Join-Path $env:LOCALAPPDATA 'Programs\Inno Setup 7\ISCC.exe'),
  (Join-Path $env:ProgramFiles 'Inno Setup 7\ISCC.exe'),
  (Join-Path ${env:ProgramFiles(x86)} 'Inno Setup 7\ISCC.exe')
)
$uninstallRoots = @(
  'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
  'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
  'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*'
)
$innoInstall = Get-ItemProperty $uninstallRoots -ErrorAction SilentlyContinue |
  Where-Object { $_.DisplayName -like 'Inno Setup 7*' -and $_.InstallLocation } |
  Select-Object -First 1
if ($innoInstall) { $innoCandidates += (Join-Path $innoInstall.InstallLocation 'ISCC.exe') }
$iscc = $innoCandidates | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -First 1
if ($iscc) {
  & $iscc (Join-Path $projectRoot 'installer\VoxMiko.iss')
  if ($LASTEXITCODE -ne 0) { throw "Inno Setup compiler failed with exit code $LASTEXITCODE." }
  Write-Host "Installer complete: $(Join-Path $distRoot 'VoxMiko-Studio-0.1.0-beta.2-win-x64-setup.exe')"
} else {
  Write-Warning 'Inno Setup 7 was not found. Portable ZIP was created; install Inno Setup 7 and rerun build.ps1 to create the styled installer.'
}

$artifacts = @($portableZip)
$setupPath = Join-Path $distRoot 'VoxMiko-Studio-0.1.0-beta.2-win-x64-setup.exe'
if (Test-Path -LiteralPath $setupPath) { $artifacts += $setupPath }
$checksumLines = foreach ($artifact in $artifacts) {
  $hash = (Get-FileHash -LiteralPath $artifact -Algorithm SHA256).Hash.ToLowerInvariant()
  "$hash  $(Split-Path -Leaf $artifact)"
}
$checksumsOutput = Join-Path $projectRoot 'SHA256SUMS.txt'
Set-Content -LiteralPath $checksumsOutput -Value $checksumLines -Encoding ascii
Write-Host "Checksums: $checksumsOutput"

