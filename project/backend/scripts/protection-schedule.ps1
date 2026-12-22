# ADMASOL 10.9: optional offsite + document observations and safe retention, separate from 10.8 task.
[CmdletBinding()]
param(
 [ValidateSet('Install','Status','RunNow')][string]$Action='Status',
 [string]$ConfigFile,
 [string]$OperatorEnvFile,
 [ValidateRange(15,1440)][int]$IntervalMinutes=60
)
$ErrorActionPreference='Stop'
$name='ADMASOL-PITR-Protection'
if ($Action -eq 'Status') {
 $task=Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue
 if(-not $task){Write-Output 'Protection task not registered.';return}
 $task | Select-Object TaskName,State
 $task | Get-ScheduledTaskInfo | Select-Object LastRunTime,LastTaskResult,NextRunTime
 Write-Output 'Scheduler history is not recovery proof. Review PITR status.'
 return
}
if(-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)){throw 'Open Windows PowerShell as administrator.'}
if($Action -eq 'RunNow'){
 $task=Get-ScheduledTask -TaskName $name
 if($task.State -ne 'Ready'){throw 'Task not ready; do not stop or force it.'}
 Start-ScheduledTask -TaskName $name
 Write-Output 'Task requested. Verify result and PITR status.'
 return
}
if(Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue){throw 'Task exists. No overwrite.'}
$backend=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$node=(Get-Command node.exe -CommandType Application).Source
$cli=Join-Path $backend 'scripts\pitr.mjs'
foreach($v in @($ConfigFile,$OperatorEnvFile,$backend,$node,$cli)){
 if([string]::IsNullOrWhiteSpace($v) -or -not [IO.Path]::IsPathRooted($v) -or $v -match '["%!]'){throw 'Use absolute safe paths.'}
 if(-not (Test-Path -LiteralPath $v)){throw 'Required path missing.'}
}
$cfg=(Resolve-Path -LiteralPath $ConfigFile).Path
$op=(Resolve-Path -LiteralPath $OperatorEnvFile).Path
Write-Output 'Requires prior successful manual protect, dedicated non-admin task account with batch logon, private config/key and storage ACL. Offsite storage must be independently approved. Auto retention only if explicitly enabled in config and verified cold copies + current drill.'
if((Read-Host 'Type INSTALL PROTECTION TASK') -cne 'INSTALL PROTECTION TASK'){throw 'Cancelled.'}
$credential=Get-Credential -Message 'Dedicated Windows task account (not PostgreSQL)'
if(-not $credential){throw 'Cancelled.'}
$arg='"'+$cli+'" protect "--config='+$cfg+'" "--operator-env='+$op+'"'
$actionDef=New-ScheduledTaskAction -Execute $node -Argument $arg -WorkingDirectory $backend
$trigger=New-ScheduledTaskTrigger -Once -At ((Get-Date).AddMinutes(7)) -RepetitionInterval (New-TimeSpan -Minutes $IntervalMinutes)
$settings=New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 12) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
$pw=$credential.GetNetworkCredential().Password
try{Register-ScheduledTask -TaskName $name -Action $actionDef -Trigger $trigger -Settings $settings -User $credential.UserName -Password $pw -RunLevel Limited -Description 'ADMASOL independently verified cold copies, document history and opt-in expiry.' -ErrorAction Stop | Out-Null}
finally{Remove-Variable pw,credential -ErrorAction SilentlyContinue}
Write-Output 'Task registered. RunNow and actual status verification still required.'
