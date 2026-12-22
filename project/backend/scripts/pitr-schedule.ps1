# ADMASOL 10.8 optional Windows scheduled PITR base/marker check.
# Does not alter ADMASOL-PostgreSQL-Backup, ERP services, or security policy.
[CmdletBinding()]
param(
 [ValidateSet('Install','Status','RunNow')][string]$Action = 'Status',
 [string]$ConfigFile,
 [string]$OperatorEnvFile
)
$ErrorActionPreference = 'Stop'
$name = 'ADMASOL-PITR-Check'
if ($Action -eq 'Status') {
 $t = Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue
 if (-not $t) { Write-Output 'PITR task not registered.'; return }
 $t | Select-Object TaskName,State
 $t | Get-ScheduledTaskInfo | Select-Object LastRunTime,LastTaskResult,NextRunTime
 Write-Output 'Scheduler history is not archive or recovery verification.'
 return
}
if (-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
 throw 'Open Windows PowerShell as administrator.'
}
if ($Action -eq 'RunNow') {
 $t = Get-ScheduledTask -TaskName $name
 if ($t.State -eq 'Running') { throw 'Task already running; do not stop it.' }
 if ($t.State -eq 'Disabled') { throw 'Task disabled; review it first.' }
 Start-ScheduledTask -TaskName $name
 Write-Output 'Task requested; check status and ERP PITR panel.'
 return
}
if (Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue) { throw 'Task exists. No overwrite. Review Status.' }
$backend = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$node = (Get-Command node.exe -CommandType Application).Source
$cli = Join-Path $backend 'scripts\pitr.mjs'
foreach ($value in @($ConfigFile,$OperatorEnvFile,$node,$cli,$backend)) {
 if ([string]::IsNullOrWhiteSpace($value) -or -not [IO.Path]::IsPathRooted($value) -or $value -match '["%!]') { throw 'Use absolute, safe paths.' }
 if (-not (Test-Path -LiteralPath $value)) { throw 'A required path is missing.' }
}
$cfg = (Resolve-Path -LiteralPath $ConfigFile).Path
$op = (Resolve-Path -LiteralPath $OperatorEnvFile).Path
Write-Output 'Requires a dedicated non-administrator task account with Log on as a batch job, read access to code/config/key, write access to archives and scratch, and a successful manual tick.'
Write-Output 'Old logical backup task and ERP startup remain unchanged.'
if ((Read-Host 'Type INSTALL PITR TASK') -cne 'INSTALL PITR TASK') { throw 'Cancelled.' }
$credential = Get-Credential -Message 'Dedicated Windows task account (not PostgreSQL)'
if (-not $credential) { throw 'Cancelled.' }
$account = $credential.UserName
$arg = '"' + $cli + '" tick "--config=' + $cfg + '" "--operator-env=' + $op + '"'
$taskAction = New-ScheduledTaskAction -Execute $node -Argument $arg -WorkingDirectory $backend
$trigger = New-ScheduledTaskTrigger -Once -At ((Get-Date).AddMinutes(2)) -RepetitionInterval (New-TimeSpan -Minutes 15)
$settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 12) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
$pw = $credential.GetNetworkCredential().Password
try {
 Register-ScheduledTask -TaskName $name -Action $taskAction -Trigger $trigger -Settings $settings -User $account -Password $pw -RunLevel Limited -Description 'ADMASOL PITR daily physical base and periodic WAL marker. No ERP cutover.' -ErrorAction Stop | Out-Null
} finally { Remove-Variable pw,credential -ErrorAction SilentlyContinue }
Write-Output 'PITR task registered. RunNow/Status and actual recovery proof are still required.'
