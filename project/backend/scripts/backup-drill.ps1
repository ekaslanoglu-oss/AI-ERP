# Dedicated isolated restore host only. Once per month on the second day.
$ErrorActionPreference = 'Stop'
$backend = Split-Path -Parent $PSScriptRoot
$node = (Get-Command node.exe -CommandType Application).Source
$action = New-ScheduledTaskAction -Execute $node -Argument '"scripts\backup.js" drill' -WorkingDirectory $backend
$trigger = New-ScheduledTaskTrigger -Daily -At '05:00'
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 2)
Register-ScheduledTask -TaskName 'ADMASOL-Isolated-Restore-Drill' -Action $action -Trigger $trigger -Settings $settings -Description 'Isolated restore check, day 2 only'
