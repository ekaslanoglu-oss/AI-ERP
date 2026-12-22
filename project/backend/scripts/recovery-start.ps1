# Local Windows recovery cluster startup. Never initializes, resets, or stops a cluster.
param(
 [Parameter(Mandatory=$true)][string]$DataDir,
 [Parameter(Mandatory=$true)][ValidatePattern('^\d{10,20}$')][string]$ClusterId,
 [ValidateRange(1024,65535)][int]$Port=55432,
 [switch]$RegisterAtLogon
)
$ErrorActionPreference='Stop'
$dir=(Resolve-Path -LiteralPath $DataDir).Path
if($dir -match '["\r\n]'){throw 'Invalid data path'}
$ctl=(Get-Command pg_ctl.exe -CommandType Application).Source
$control=(Get-Command pg_controldata.exe -CommandType Application).Source
if((Split-Path $ctl) -ne (Split-Path $control)){throw 'PostgreSQL tools must come from the same bin directory.'}
$env:LC_ALL='C'
$info=& $control $dir
if($LASTEXITCODE -ne 0){throw 'Cannot inspect the recovery cluster.'}
$match=[regex]::Match(($info -join "`n"),'(?m)^Database system identifier:\s*(\d{10,20})\s*$')
if(-not $match.Success -or $match.Groups[1].Value -ne $ClusterId){throw 'Recovery cluster identity mismatch. No action taken.'}
& $ctl status -D $dir | Out-Null
$status=$LASTEXITCODE
if($status -eq 3){
 $log=Join-Path (Split-Path $dir) 'postgres.log'
 & $ctl start -D $dir -l $log -o "-p $Port -h 127.0.0.1" -w
 if($LASTEXITCODE -ne 0){throw 'Recovery cluster did not start.'}
}elseif($status -ne 0){throw 'Recovery cluster status could not be verified.'}
$pidInfo=Get-Content -LiteralPath (Join-Path $dir 'postmaster.pid')
if($pidInfo.Count -lt 6 -or $pidInfo[3].Trim() -ne [string]$Port -or $pidInfo[5].Trim() -ne '127.0.0.1'){throw 'Recovery cluster is not using the expected loopback listener. Inspect manually.'}
Write-Host "Recovery cluster is running on 127.0.0.1:$Port."
if($RegisterAtLogon){
 $user=[System.Security.Principal.WindowsIdentity]::GetCurrent().Name
 $scriptPath=$MyInvocation.MyCommand.Path
 if($scriptPath -match '["\r\n]'){throw 'Invalid script path'}
 $existing=Get-ScheduledTask -TaskName 'ADMASOL-Recovery-AtLogon' -ErrorAction SilentlyContinue
 if($existing){throw 'Task already exists; inspect it rather than replacing silently.'}
 $action=New-ScheduledTaskAction -Execute (Get-Command powershell.exe -CommandType Application).Source -Argument ('-NoProfile -File "'+$scriptPath+'" -DataDir "'+$dir+'" -ClusterId '+$ClusterId+' -Port '+$Port)
 $trigger=New-ScheduledTaskTrigger -AtLogOn -User $user
 $principal=New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
 $settings=New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 5)
 Register-ScheduledTask -TaskName 'ADMASOL-Recovery-AtLogon' -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description 'Start verified loopback recovery PostgreSQL on local user logon.' | Out-Null
 Write-Host 'Logon task registered. Test it after signing out and back in.'
}
