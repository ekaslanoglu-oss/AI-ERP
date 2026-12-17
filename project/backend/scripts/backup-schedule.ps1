# Run under the same Windows account that has access to PostgreSQL and backup storage.
$ErrorActionPreference = 'Stop'
$backend = Split-Path -Parent $PSScriptRoot
$node = (Get-Command node.exe -CommandType Application).Source
$action = New-ScheduledTaskAction -Execute $node -Argument '"scripts\backup.js" tick' -WorkingDirectory $backend
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(2) -RepetitionInterval (New-TimeSpan -Minutes 15)
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 2)
Register-ScheduledTask -TaskName 'ADMASOL-PostgreSQL-Backup' -Action $action -Trigger $trigger -Settings $settings -Description 'ADMASOL backup check every 15 minutes'
