# Display a checked installation source. Let the desktop plugin manager own installation.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$manifest = Get-Content -LiteralPath (Join-Path $root 'package.json') -Encoding UTF8 -Raw | ConvertFrom-Json
Write-Output ("{0} {1}  ·  DSH {2}" -f $manifest.name, $manifest.version, $manifest.engines.dsh)
Write-Output '在桌面版打开「插件 → 添加插件」，粘贴下一行的本地目录路径，核对包名和版本后再安装。'
Write-Output $root
