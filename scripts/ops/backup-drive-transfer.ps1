param(
  [Parameter(Mandatory)][string]$SetPath,
  [Parameter(Mandatory)][string]$DownloadPath,
  [Parameter(Mandatory)][string]$ConfigPath,
  [string]$Rclone = 'rclone',
  [switch]$Synthetic
)
$ErrorActionPreference = 'Stop'
$timer = [Diagnostics.Stopwatch]::StartNew()
$phase = 'preflight'

function Invoke-Checked($Program, [string[]]$Arguments) {
  & $Program @Arguments *> $null
  if ($LASTEXITCODE -ne 0) { throw 'Command failed' }
}

$lock = $null
try {
  $lockPath = Join-Path (Split-Path -Parent (Resolve-Path -LiteralPath $ConfigPath)) "transfer.lock"
  $lock = [IO.File]::Open($lockPath, "OpenOrCreate", "ReadWrite", "None")
  $source = Get-Item -LiteralPath $SetPath
  $target = Get-Item -LiteralPath $DownloadPath
  if (!$source.PSIsContainer -or !$target.PSIsContainer -or $source.Name -notmatch '^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z-[a-f0-9-]{36}$') { throw 'Invalid paths' }
  if ($source.Attributes -band [IO.FileAttributes]::ReparsePoint -or $target.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Unsupported reparse point' }
  if (@(Get-ChildItem -LiteralPath $target.FullName -Force).Count) { throw 'Download directory must be empty' }

  $members = @(Get-ChildItem -LiteralPath $source.FullName -Force)
  foreach ($item in $members) {
    if ($item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -or $item.Name -cnotmatch '^(manifest\.json|recovery\.json|roles\.sql|database\.dump|object-\d{8})\.enc$') { throw 'Unexpected member' }
  }

  $runner = Join-Path $PSScriptRoot 'supabase-free-backup.mjs'
  $verified = & node $runner verify $source.FullName 2>$null
  if ($LASTEXITCODE -ne 0) { throw 'Invalid encrypted backup' }
  $record = $verified | ConvertFrom-Json
  if ($record.verification -ne 'passed' -or $members.Count -ne ($record.files + 1)) { throw 'Unauthenticated extra member' }
  $remote = 'backup-drive:LPS-Agenda-Backups/' + $(if ($Synthetic) { 'QA' } else { 'Producao' }) + '/' + $source.Name
  if (!$Synthetic -and $env:LPS_BACKUP_DESTINATION_APPROVED -ne '1') { throw 'Production transfer not enabled' }

  $phase = 'upload'
  Invoke-Checked $Rclone @('--config', $ConfigPath, 'copy', $source.FullName, $remote, '--immutable', '--retries', '3')
  $phase = 'download'
  Invoke-Checked $Rclone @('--config', $ConfigPath, 'copy', $remote, $target.FullName, '--immutable', '--retries', '3')
  $phase = 'verify_download'
  $downloaded = @(Get-ChildItem -LiteralPath $target.FullName -Force)
  if ($downloaded.Count -ne $members.Count) { throw 'Missing or extra members' }
  foreach ($item in $members) {
    $file = Join-Path $target.FullName $item.Name
    if ((Get-FileHash -LiteralPath $item.FullName).Hash -ne (Get-FileHash -LiteralPath $file).Hash) { throw 'SHA-256 mismatch' }
  }
  Invoke-Checked 'node' @($runner, 'verify', $target.FullName)
  [pscustomobject]@{ transfer = 'verified'; synthetic = [bool]$Synthetic; files = $members.Count; bytes = ($members | Measure-Object Length -Sum).Sum; seconds = [math]::Round($timer.Elapsed.TotalSeconds, 2) } | ConvertTo-Json -Compress
} catch {
  [Console]::Error.WriteLine(([pscustomobject]@{ transfer = 'failed'; phase = $phase } | ConvertTo-Json -Compress))
  exit 1
} finally {
  if ($lock) { $lock.Dispose() }
}
