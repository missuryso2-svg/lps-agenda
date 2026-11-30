param([Parameter(Mandatory)][string]$StateDirectory)
$ErrorActionPreference = 'Stop'
try {
  $latest = Get-Content -LiteralPath (Join-Path $StateDirectory 'last-verified.json') -Raw | ConvertFrom-Json
  $finished = [DateTimeOffset]::Parse($latest.endedAt)
  $age = [DateTimeOffset]::UtcNow - $finished
  $errors = Join-Path $StateDirectory 'job-errors.jsonl'
  if (Test-Path -LiteralPath $errors) {
    $lastError = Get-Content -LiteralPath $errors -Tail 1 | ConvertFrom-Json
    if ([DateTimeOffset]::Parse($lastError.endedAt) -gt $finished) { throw 'failure-after-last-backup' }
  }
  if ($latest.status -ne 'verified' -or $age.TotalHours -lt 0 -or $age.TotalHours -gt 24) { throw 'stale' }
  [pscustomobject]@{health='verified';ageHours=[math]::Round($age.TotalHours,2)} | ConvertTo-Json -Compress
} catch {
  [Console]::Error.WriteLine('{"health":"alert","reason":"no current verified backup or newer job failure"}')
  exit 1
}
