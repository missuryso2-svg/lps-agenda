param([Parameter(Mandatory)][string]$SettingsPath)
$ErrorActionPreference = 'Stop'
$time = [Diagnostics.Stopwatch]::StartNew()
$phase = 'preflight'
$guard = $null
$originalPath = $env:Path
$jobEnv = @('LPS_BACKUP_KEY_BASE64','LPS_BACKUP_STORAGE_KEY','LPS_BACKUP_SUPABASE_URL','LPS_BACKUP_DESTINATION_APPROVED','PGHOST','PGPORT','PGUSER','PGDATABASE','PGPASSFILE','PGSSLMODE','PGSSLROOTCERT')
try {
  $settings = Get-Content -LiteralPath $SettingsPath -Raw | ConvertFrom-Json
  if ($settings.productionApproved -ne $true) { throw 'Production backup not approved in local settings' }
  $guardPath = Join-Path (Split-Path -Parent $SettingsPath) 'job.lock'
  $guard = [IO.File]::Open($guardPath, 'OpenOrCreate', 'ReadWrite', 'None')
  foreach ($name in 'PGSERVICE','PGSERVICEFILE','PGHOSTADDR','PGOPTIONS','PGPASSWORD','LPS_BACKUP_QA') {
    if (Test-Path ('Env:' + $name)) { throw 'Unexpected ambient database configuration' }
  }
  $clientDir = (Resolve-Path -LiteralPath $settings.pgClientDir).Path
  foreach ($client in 'pg_dump','pg_restore','psql') {
    $binary = Join-Path $clientDir ($client + '.exe')
    $version = & $binary --version 2>$null
    if ($LASTEXITCODE -ne 0 -or $version -notmatch '^\w+ \(PostgreSQL\) 17\.') { throw 'PostgreSQL 17 client is required' }
  }
  $env:Path = $clientDir + [IO.Path]::PathSeparator + $originalPath
  $env:LPS_BACKUP_KEY_BASE64 = (Import-Clixml -LiteralPath $settings.keyCredential).GetNetworkCredential().Password
  $env:LPS_BACKUP_STORAGE_KEY = (Import-Clixml -LiteralPath $settings.storageCredential).GetNetworkCredential().Password
  $env:LPS_BACKUP_SUPABASE_URL = 'https://nphxqqbiyudoxntfmiur.supabase.co'
  $env:LPS_BACKUP_DESTINATION_APPROVED = '1'
  $env:PGHOST = $settings.pgHost
  $env:PGUSER = $settings.pgUser
  $env:PGPORT = '5432'
  $env:PGDATABASE = 'postgres'
  $env:PGPASSFILE = $settings.pgPassFile
  $env:PGSSLMODE = 'verify-full'
  $env:PGSSLROOTCERT = $settings.pgRootCertificate
  $backupRunner = Join-Path $PSScriptRoot 'supabase-free-backup.mjs'
  $transfer = Join-Path $PSScriptRoot 'backup-drive-transfer.ps1'
  $existing = @(Get-ChildItem -LiteralPath $settings.spool -Directory | Select-Object -ExpandProperty Name)

  $phase = 'backup'
  & node $backupRunner backup $settings.spool $settings.recoveryConfig *> $null
  if ($LASTEXITCODE -ne 0) { throw 'Backup failed' }
  $sets = @(Get-ChildItem -LiteralPath $settings.spool -Directory | Where-Object { $_.Name -notlike '.incomplete-*' -and $_.Name -notin $existing })
  if ($sets.Count -ne 1) { throw 'Unexpected completed set count' }

  $phase = 'transfer'
  $check = Join-Path $settings.downloadSpool ([guid]::NewGuid().ToString())
  [void][IO.Directory]::CreateDirectory($check)
  $result = & (Join-Path $PSHOME 'pwsh.exe') -NoProfile -File $transfer -SetPath $sets[0].FullName -DownloadPath $check -ConfigPath $settings.rcloneConfig -Rclone $settings.rcloneExecutable
  if ($LASTEXITCODE -ne 0) { throw 'Transfer failed' }
  $record = [pscustomobject]@{status='verified';endedAt=[DateTimeOffset]::UtcNow.ToString('o');set=$sets[0].Name;seconds=[math]::Round($time.Elapsed.TotalSeconds,2);transfer=($result | ConvertFrom-Json)}
  $record | ConvertTo-Json -Depth 3 -Compress | Set-Content -LiteralPath (Join-Path (Split-Path -Parent $SettingsPath) 'last-verified.json') -Encoding utf8NoBOM
} catch {
  $record = [pscustomobject]@{status='failed';phase=$phase;endedAt=[DateTimeOffset]::UtcNow.ToString('o')}
  switch ($phase) {
    'preflight' { }
    default { $record | ConvertTo-Json -Compress | Add-Content -LiteralPath (Join-Path (Split-Path -Parent $SettingsPath) 'job-errors.jsonl') -Encoding utf8NoBOM }
  }
  [Console]::Error.WriteLine(($record | ConvertTo-Json -Compress))
  exit 1
} finally {
  foreach ($name in $jobEnv) { Remove-Item ('Env:' + $name) -ErrorAction SilentlyContinue }
  $env:Path = $originalPath
  if ($guard) { $guard.Dispose() }
}
