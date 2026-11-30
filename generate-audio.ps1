param(
  [string]$ProjectRoot = $PSScriptRoot
)

$ErrorActionPreference = 'Stop'

function Write-MonoWave {
  param(
    [Parameter(Mandatory)][string]$Path,
    [Parameter(Mandatory)][double]$Duration,
    [Parameter(Mandatory)][scriptblock]$Sample,
    [int]$SampleRate = 22050
  )

  $directory = Split-Path -Parent $Path
  New-Item -ItemType Directory -Force -Path $directory | Out-Null
  $sampleCount = [int][Math]::Ceiling($Duration * $SampleRate)
  $dataBytes = $sampleCount * 2
  $stream = [System.IO.File]::Open($Path, [System.IO.FileMode]::Create, [System.IO.FileAccess]::Write)
  $writer = [System.IO.BinaryWriter]::new($stream)
  try {
    $writer.Write([Text.Encoding]::ASCII.GetBytes('RIFF'))
    $writer.Write([int](36 + $dataBytes))
    $writer.Write([Text.Encoding]::ASCII.GetBytes('WAVE'))
    $writer.Write([Text.Encoding]::ASCII.GetBytes('fmt '))
    $writer.Write([int]16)
    $writer.Write([int16]1)
    $writer.Write([int16]1)
    $writer.Write([int]$SampleRate)
    $writer.Write([int]($SampleRate * 2))
    $writer.Write([int16]2)
    $writer.Write([int16]16)
    $writer.Write([Text.Encoding]::ASCII.GetBytes('data'))
    $writer.Write([int]$dataBytes)

    for ($index = 0; $index -lt $sampleCount; $index++) {
      $time = $index / $SampleRate
      $value = [double](& $Sample $time $Duration)
      $value = [Math]::Max(-0.98, [Math]::Min(0.98, $value))
      $writer.Write([int16][Math]::Round($value * 32767))
    }
  } finally {
    $writer.Dispose()
    $stream.Dispose()
  }
}

$startupPath = Join-Path $ProjectRoot 'renderer\assets\startup.wav'
$installerPath = Join-Path $ProjectRoot 'installer\assets\ambient-loop.wav'

Write-MonoWave -Path $startupPath -Duration 2.2 -Sample {
  param($time, $duration)
  $value = 0.008 * [Math]::Sin(2 * [Math]::PI * 110 * $time)
  $starts = @(0.08, 0.30, 0.56)
  $frequencies = @(261.63, 392.00, 523.25)
  for ($note = 0; $note -lt $starts.Count; $note++) {
    $age = $time - $starts[$note]
    if ($age -ge 0 -and $age -lt 1.5) {
      $envelope = [Math]::Exp(-2.7 * $age) * [Math]::Min(1, $age / 0.012)
      $value += 0.095 * $envelope * [Math]::Sin(2 * [Math]::PI * $frequencies[$note] * $age)
      $value += 0.025 * $envelope * [Math]::Sin(2 * [Math]::PI * ($frequencies[$note] * 2.01) * $age)
    }
  }
  $fadeOut = [Math]::Min(1, ($duration - $time) / 0.28)
  return $value * [Math]::Max(0, $fadeOut)
}

Write-MonoWave -Path $installerPath -Duration 8.0 -Sample {
  param($time, $duration)
  $fade = [Math]::Min(1, [Math]::Min($time / 0.35, ($duration - $time) / 0.35))
  $motion = 0.7 + 0.3 * [Math]::Sin(2 * [Math]::PI * $time / $duration)
  $pad = [Math]::Sin(2 * [Math]::PI * 110 * $time)
  $pad += 0.52 * [Math]::Sin(2 * [Math]::PI * 164.81 * $time + 0.4)
  $pad += 0.36 * [Math]::Sin(2 * [Math]::PI * 220 * $time + 1.1)
  $value = 0.024 * $motion * $pad
  foreach ($start in @(1.1, 3.5, 6.0)) {
    $age = $time - $start
    if ($age -ge 0 -and $age -lt 1.25) {
      $chime = [Math]::Exp(-3.1 * $age) * [Math]::Sin(2 * [Math]::PI * 440 * $age)
      $value += 0.032 * $chime
    }
  }
  return $value * [Math]::Max(0, $fade)
}

Write-Host "Generated: $startupPath"
Write-Host "Generated: $installerPath"
