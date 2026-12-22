param(
  [Parameter(Mandatory=$true)][string]$Label,
  [Parameter(Mandatory=$true)][string]$Exe,
  [string[]]$ExtraArgs = @(),
  [int]$SettleSeconds = 4,
  [int]$StartupTimeoutSeconds = 20,
  [switch]$SkipStartup,
  [switch]$KeepRunning
)

$ErrorActionPreference = 'Stop'

function Get-ProcessTree([int]$rootPid) {
  $all = Get-CimInstance Win32_Process
  $byParent = @{}
  foreach ($p in $all) {
    if (-not $byParent.ContainsKey([int]$p.ParentProcessId)) { $byParent[[int]$p.ParentProcessId] = @() }
    $byParent[[int]$p.ParentProcessId] += $p
  }
  $result = @()
  $queue = New-Object System.Collections.Queue
  $queue.Enqueue($rootPid)
  $seen = @{}
  while ($queue.Count -gt 0) {
    $pid0 = [int]$queue.Dequeue()
    if ($seen.ContainsKey($pid0)) { continue }
    $seen[$pid0] = $true
    $proc = $all | Where-Object { [int]$_.ProcessId -eq $pid0 } | Select-Object -First 1
    if ($proc) { $result += $proc }
    if ($byParent.ContainsKey($pid0)) {
      foreach ($child in $byParent[$pid0]) { $queue.Enqueue([int]$child.ProcessId) }
    }
  }
  return $result
}

function Describe-Role($proc) {
  $cl = [string]$proc.CommandLine
  if ($proc.Name -eq 'msedgewebview2.exe') {
    if ($cl -match '--type=([a-z-]+)') { return "webview2-$($Matches[1])" }
    return 'webview2-browser'
  }
  if ($cl -match 'utility-sub-type=([A-Za-z0-9._]+)') { return "$($proc.Name)/$($Matches[1])" }
  return $proc.Name
}

# 断言没有同名残留进程（避免单实例转交把测量污染）
$already = Get-Process -Name ([System.IO.Path]::GetFileNameWithoutExtension($Exe)) -ErrorAction SilentlyContinue
if ($already) {
  Write-Output "WARN: existing process $($already.ProcessName) pid=$($already.Id) present before launch"
}

$psi = New-Object System.Diagnostics.ProcessStartInfo
$psi.FileName = $Exe
$argsList = @()
foreach ($a in $ExtraArgs) { if ($a -ne '') { $argsList += "`"$a`"" } }
$psi.Arguments = ($argsList -join ' ')
$psi.UseShellExecute = $false
$sw = [System.Diagnostics.Stopwatch]::StartNew()
$p = [System.Diagnostics.Process]::Start($psi)
$rootPid = $p.Id

$startupMs = $null
if (-not $SkipStartup) {
  $deadline = [DateTime]::UtcNow.AddSeconds($StartupTimeoutSeconds)
  while ([DateTime]::UtcNow -lt $deadline) {
    if ($p.HasExited) { break }
    $p.Refresh()
    if ($p.MainWindowHandle -ne [IntPtr]::Zero) {
      $startupMs = [math]::Round($sw.Elapsed.TotalMilliseconds, 0)
      break
    }
    Start-Sleep -Milliseconds 20
  }
}
$sw.Stop()
Start-Sleep -Seconds $SettleSeconds

$tree = Get-ProcessTree $rootPid
$rows = foreach ($proc in $tree) {
  $pr = Get-Process -Id $proc.ProcessId -ErrorAction SilentlyContinue
  if (-not $pr) { continue }
  $role = Describe-Role $proc
  [pscustomobject]@{
    Pid = [int]$proc.ProcessId
    Parent = [int]$proc.ParentProcessId
    Name = $proc.Name
    Role = $role
    PrivateMB = [math]::Round($pr.PrivateMemorySize64 / 1MB, 1)
    WorkingSetMB = [math]::Round($pr.WorkingSet64 / 1MB, 1)
    CommandLine = ([string]$proc.CommandLine).Substring(0, [Math]::Min(180, ([string]$proc.CommandLine).Length))
  }
}
$rows = @($rows | Sort-Object PrivateMB -Descending)
$totalPrivate = [math]::Round((($rows | Measure-Object PrivateMB -Sum).Sum), 1)
$totalWS = [math]::Round((($rows | Measure-Object WorkingSetMB -Sum).Sum), 1)

$out = [ordered]@{
  Label = $Label
  Exe = $Exe
  Args = ($ExtraArgs -join ' ')
  RootPid = $rootPid
  StartupMs = $startupMs
  ProcessCount = $rows.Count
  TotalPrivateMB = $totalPrivate
  TotalWorkingSetMB = $totalWS
  Processes = $rows | ForEach-Object {
    [ordered]@{ Pid=$_.Pid; Parent=$_.Parent; Name=$_.Name; Role=$_.Role; PrivateMB=$_.PrivateMB; WorkingSetMB=$_.WorkingSetMB }
  }
  CommandLines = $rows | ForEach-Object { "$($_.Pid) $($_.Role): $($_.CommandLine)" }
}

$outPath = Join-Path $env:TEMP "ergemd-research\measure-$Label.json"
$out | ConvertTo-Json -Depth 5 | Set-Content -Path $outPath -Encoding UTF8
$out | ConvertTo-Json -Depth 5

if (-not $KeepRunning) {
  foreach ($proc in $tree) {
    try { Stop-Process -Id $proc.ProcessId -Force -ErrorAction SilentlyContinue } catch {}
  }
}
