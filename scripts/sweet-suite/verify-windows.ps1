param([Parameter(Mandatory=$true)][string]$File, [Parameter(Mandatory=$true)][string]$Version, [Parameter(Mandatory=$true)][string]$Out, [switch]$RequireStaticRuntime)
$ErrorActionPreference = 'Stop'
$File = (Resolve-Path $File).Path
$installDir = Join-Path $env:RUNNER_TEMP 'LittleBrainMetadataTest'
$p = Start-Process -FilePath $File -ArgumentList @('/S', "/D=$installDir") -Wait -PassThru
if ($p.ExitCode -ne 0) { throw "Installer failed: $($p.ExitCode)" }
$binary = Join-Path $installDir 'little-brain.exe'
if (!(Test-Path $binary)) { throw 'Installed executable not found' }
$info = (Get-Item $binary).VersionInfo
if ($info.ProductVersion -ne $Version) { throw "ProductVersion mismatch: $($info.ProductVersion)" }
$data = [IO.File]::ReadAllBytes($binary)
$pe = [BitConverter]::ToInt32($data, 0x3c)
if ([BitConverter]::ToUInt16($data, $pe + 4) -ne 0x8664) { throw 'Installed executable is not x64' }
if ($RequireStaticRuntime -and [Text.Encoding]::ASCII.GetString($data) -match '(?:msvcp|vcruntime)140(?:_[a-z0-9]+)?\.dll\x00') {
    throw 'The packaged executable requires a separate Visual C++ runtime'
}
$entries = @(Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*' -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -eq 'Little Brain' })
if ($entries.Count -ne 1 -or $entries[0].DisplayVersion -ne $Version) { throw 'Uninstall DisplayName/DisplayVersion mismatch' }
$entry = $entries[0]
if ($entry.PSChildName -ne 'Little Brain' -or $info.ProductName -ne 'Little Brain') { throw 'Installer identity changed' }
$record = [ordered]@{version=$Version; filename=(Split-Path $File -Leaf); os='windows'; arch='x64'; format='exe'; sha256=(Get-FileHash $File -Algorithm SHA256).Hash.ToLower(); metadata=@{DisplayName=$entry.DisplayName; DisplayVersion=$entry.DisplayVersion; RegistryKey=$entry.PSChildName; RegistryPath=$entry.PSPath; ProductVersion=$info.ProductVersion; ProductName=$info.ProductName; FileVersion=$info.FileVersion; Executable='little-brain.exe'}}
New-Item -ItemType Directory -Force (Split-Path $Out) | Out-Null
$record | ConvertTo-Json -Depth 5 | Set-Content -Encoding utf8 $Out
$record | ConvertTo-Json -Depth 5
