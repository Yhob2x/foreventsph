#requires -RunAsAdministrator
$ErrorActionPreference = 'Stop'

$ini = 'C:\ProgramData\MySQL\MySQL Server 8.0\my.ini'
$backup = "$ini.backup-foreventsph-20261219"
$service = 'MySQL80'
$mysqlAdmin = 'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqladmin.exe'

if (-not (Test-Path -LiteralPath $ini)) { throw "MySQL option file not found: $ini" }
if (-not (Test-Path -LiteralPath $backup)) { Copy-Item -LiteralPath $ini -Destination $backup }

$lines = [System.Collections.Generic.List[string]]::new()
[System.IO.File]::ReadAllLines($ini) | ForEach-Object { [void]$lines.Add($_) }
$section = ''
$serverPortIndex = -1
$xPortIndex = -1
for ($i = 0; $i -lt $lines.Count; $i++) {
    if ($lines[$i] -match '^\s*\[([^\]]+)\]\s*$') { $section = $Matches[1].ToLowerInvariant(); continue }
    if ($section -eq 'mysqld' -and $lines[$i] -match '^\s*port\s*=') { if ($serverPortIndex -ne -1) { throw 'Multiple [mysqld] port settings; no change made.' }; $serverPortIndex = $i }
    if ($lines[$i] -match '^\s*mysqlx_port\s*=') { if ($xPortIndex -ne -1) { throw 'Multiple mysqlx_port settings; no change made.' }; $xPortIndex = $i }
}
if ($serverPortIndex -lt 0 -or $xPortIndex -lt 0) { throw 'Could not uniquely locate both port settings; no change made.' }
if ($lines[$serverPortIndex] -notmatch '^(\s*port\s*=\s*)(3306|3307)(\s*(?:#.*)?)$') { throw "Unexpected [mysqld] port setting: $($lines[$serverPortIndex]); no change made." }
$lines[$serverPortIndex] = $Matches[1] + '3307' + $Matches[3]
if ($lines[$xPortIndex] -notmatch '^(\s*mysqlx_port\s*=\s*)(33060|33070)(\s*(?:#.*)?)$') { throw "Unexpected mysqlx_port setting: $($lines[$xPortIndex]); no change made." }
$lines[$xPortIndex] = $Matches[1] + '33070' + $Matches[3]

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllLines($ini, $lines, $utf8NoBom)
Write-Host "Configuration backed up at: $backup"
Write-Host 'MySQL 8 configured for TCP 3307 and X Protocol 33070.'
Write-Host 'Restarting only MySQL80...'
Restart-Service -Name $service -Force
(Get-Service -Name $service).WaitForStatus('Running', [TimeSpan]::FromSeconds(30))
Write-Host '=== SERVICE ==='
Get-Service -Name $service | Format-Table Name, Status -AutoSize
Write-Host '=== LISTENERS ==='
$listeners = Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $_.LocalPort -in @(3306,3307,33060,33070) } | Select-Object LocalAddress, LocalPort, OwningProcess | Sort-Object LocalPort, OwningProcess
$listeners | Format-Table -AutoSize
Write-Host '=== MYSQL 8 PING ==='
if (-not (Test-Path -LiteralPath $mysqlAdmin)) { throw "mysqladmin not found: $mysqlAdmin" }
& $mysqlAdmin --protocol=tcp -h127.0.0.1 -P3307 --connect-timeout=5 ping
if ($LASTEXITCODE -ne 0) { throw 'MySQL 8 did not answer on 127.0.0.1:3307. Check the MySQL error log.' }
Write-Host 'MySQL 8 port change completed. XAMPP MariaDB was not intentionally stopped or reconfigured.'