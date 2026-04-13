# Pebble (pb) installer for Windows
# Usage: .\install.ps1 [-Dir C:\custom\path]

param(
    [string]$Dir = "$env:LOCALAPPDATA\Pebble"
)

$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$Binary = Join-Path $ScriptDir "pb.exe"

if (-not (Test-Path $Binary)) {
    Write-Error "pb.exe not found in $ScriptDir. Make sure pb.exe is in the same directory as this script."
    exit 1
}

Write-Host "Installing pb to $Dir..."
if (-not (Test-Path $Dir)) {
    New-Item -ItemType Directory -Path $Dir -Force | Out-Null
}

Copy-Item $Binary -Destination (Join-Path $Dir "pb.exe") -Force

# Add to PATH if not already there
$UserPath = [Environment]::GetEnvironmentVariable("Path", "User")
if ($UserPath -notlike "*$Dir*") {
    Write-Host "Adding $Dir to your PATH..."
    [Environment]::SetEnvironmentVariable("Path", "$UserPath;$Dir", "User")
    $env:Path = "$env:Path;$Dir"
    Write-Host "PATH updated. You may need to restart your terminal for it to take effect."
}

Write-Host ""
Write-Host "Done! Run 'pb --help' to get started."
