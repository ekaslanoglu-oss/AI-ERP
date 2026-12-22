# ADMASOL 10.6.1 - supported Windows Task Scheduler deployment.
# Requires the verified 10.6 recovery PostgreSQL Windows service.
# Existing backup task remains enabled: the task host has NO backup timer.
[CmdletBinding()]
param(
 [Parameter(Mandatory=$true)][ValidateSet('Install','Start','Stop','Status','Remove')][string]$Action,
 [ValidatePattern('^[A-Za-z0-9_.-]+$')][string]$SourceService='postgresql-x64-17'
)
$ErrorActionPreference='Stop'
$taskName='ADMASOL-ERP-AtStartup'
$backupName='ADMASOL-PostgreSQL-Backup'
$erp='ADMASOL-ERP'
$recovery='ADMASOL-Recovery-PostgreSQL'
$backend=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$hostScript=Join-Path $PSScriptRoot 'windows-service-host.js'
$folder=Join-Path $PSScriptRoot 'windows-service'
$serviceReceipt=Join-Path $folder 'installed.json'
$receipt=Join-Path $folder 'task-installed.json'
$node=(Get-Command node.exe -CommandType Application).Source
$account="$env:COMPUTERNAME\AdmasolSvc"
$accountSid=(Get-LocalUser -Name 'AdmasolSvc').SID.Value
$principal=[Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
if(-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)){throw 'Open Windows PowerShell as administrator.'}
function Info([string]$n){Get-CimInstance Win32_Service -Filter ("Name='"+$n+"'")}
function Task {Get-ScheduledTask -TaskName $taskName -TaskPath '\' -ErrorAction SilentlyContinue}
function BackupTask {Get-ScheduledTask -TaskName $backupName -TaskPath '\' -ErrorAction SilentlyContinue}
function Sid([string]$n){
 if($n -match '^S-1-'){return $n}
 return ([Security.Principal.NTAccount]::new($n.Replace('.\',$env:COMPUTERNAME+'\'))).Translate([Security.Principal.SecurityIdentifier]).Value
}
function SafePath([string]$p){
 if($p -notmatch '^[A-Za-z]:\\' -or $p -match '["\r\n;]'){throw 'Only absolute local paths supported.'}
 return (Resolve-Path -LiteralPath $p).Path
}
function HostCommand([string]$mode){
 Push-Location $backend
 try{
  $result=& $node $hostScript $mode
  if($LASTEXITCODE -ne 0){throw "ERP host control failed ($mode). Review lock and active state; do not force-stop."}
  return ($result|ConvertFrom-Json)
 }finally{Pop-Location}
}
function ConfirmServices {
 if(-not (Test-Path -LiteralPath $serviceReceipt -PathType Leaf)){throw '10.6 service installation receipt required.'}
 $r=Get-Content -LiteralPath $serviceReceipt -Raw|ConvertFrom-Json
 $e=Info $erp;$g=Info $recovery;$s=Info $SourceService
 if(-not $e -or -not $g -or -not $s -or $e.PathName -cne $r.erpImage -or $g.PathName -cne $r.recoveryImage){throw 'Service registration differs from verified 10.6 receipt.'}
 if((Sid $g.StartName) -ne $accountSid -or (Sid $e.StartName) -ne $accountSid){throw 'Unexpected service account.'}
 if($e.State -ne 'Stopped'){throw 'Old SCM ERP service must be stopped. Do not force-stop.'}
 if($s.StartMode -ne 'Auto'){throw 'Source PostgreSQL must already be Automatic. No source service changes made.'}
 $pg=SafePath $r.pgBin
 foreach($tool in @('psql.exe','pg_dump.exe','pg_restore.exe','createdb.exe','dropdb.exe')){if(-not (Test-Path -LiteralPath (Join-Path $pg $tool) -PathType Leaf)){throw "Missing PostgreSQL tool: $tool"}}
 $u=[uri]$r.uiOrigin
 if(-not $u.IsAbsoluteUri -or $u.Scheme -ne 'http' -or $u.Host -notin @('localhost','127.0.0.1') -or $u.Port -lt 1024 -or $u.AbsolutePath -ne '/' -or $u.Query -or $u.Fragment -or $u.UserInfo){throw 'Invalid UI origin.'}
 return [pscustomobject]@{pg=$pg;origin=$u.GetLeftPart([UriPartial]::Authority);oldStart=$e.StartMode}
}
function RequireBackup {
 $oldRecovery=Get-ScheduledTask -TaskName 'ADMASOL-Recovery-AtLogon' -TaskPath '\' -ErrorAction SilentlyContinue
 if($oldRecovery -and $oldRecovery.State -ne 'Disabled'){throw 'Disable old recovery logon task first; do not delete it.'}
 $b=BackupTask
 if(-not $b -or $b.State -eq 'Disabled'){throw 'Existing backup task must remain enabled. This ERP task does not run backup ticks.'}
}
function OwnsTask($t,$r){
 if(-not $t -or -not $r -or @($t.Actions).Count -ne 1 -or @($t.Triggers).Count -ne 1){return $false}
 $a=@($t.Actions)[0];$trigger=@($t.Triggers)[0]
 return ($a.Execute -ieq $r.node -and $a.Arguments -ceq $r.arguments -and $a.WorkingDirectory -ieq $backend -and
  (Sid $t.Principal.UserId) -eq $accountSid -and $t.Principal.LogonType.ToString() -eq 'Password' -and
  $t.Principal.RunLevel.ToString() -eq 'Limited' -and $trigger.CimClass.CimClassName -eq 'MSFT_TaskBootTrigger')
}
function ReadReceipt {
 if(-not (Test-Path -LiteralPath $receipt -PathType Leaf)){throw 'Task receipt missing; no task changed.'}
 $r=Get-Content -LiteralPath $receipt -Raw|ConvertFrom-Json
 if($r.version -ne 1 -or $r.node -ine $node -or $r.accountSid -ne $accountSid -or -not (OwnsTask (Task) $r)){throw 'Task definition differs from this installation. No automatic change.'}
 return $r
}
function ActivePreflight($s) {
 if((Info $SourceService).State -ne 'Running'){throw 'Source PostgreSQL must already be Running.'}
 if((Info $recovery).State -ne 'Running'){throw 'Start the existing recovery PostgreSQL service before task setup.'}
 RequireBackup
 if((BackupTask).State -eq 'Running'){throw 'Backup task running; wait for it to finish.'}
 $env:Path=$s.pg+';'+$env:Path
 $cfg=HostCommand '--task-preflight'
 if($cfg.uiOrigin -ne $s.origin){throw 'UI configuration changed; review service setup.'}
 foreach($port in @($cfg.apiPort,$cfg.uiPort)){
  if(Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue){throw "Port $port occupied; close the known old ERP/Vite process gracefully."}
 }
 return $cfg
}
function LiveStatus($r){
 $t=Task
 if(-not (OwnsTask $t $r) -or $t.State -ne 'Running'){return $null}
 $o=HostCommand '--task-status'
 if(-not $o.lockPresent -or $o.dead -or -not $o.pid){return $null}
 $p=Get-CimInstance Win32_Process -Filter ('ProcessId='+$o.pid)
 if(-not $p -or $p.ExecutablePath -ine $r.node){return $null}
 $own=Invoke-CimMethod -InputObject $p -MethodName GetOwnerSid
 if($own.ReturnValue -ne 0 -or $own.Sid -ne $accountSid){return $null}
 $port=([uri]$r.origin).Port
 $listen=@(Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue)
 if($listen.Count -ne 1 -or $listen[0].OwningProcess -ne $o.pid -or $listen[0].LocalAddress -ne '127.0.0.1'){return $null}
 try{
  $h=Invoke-RestMethod -Uri ($r.origin+'/service-status') -TimeoutSec 5
  if($h.launchMode -ne 'task' -or $h.backupScheduler -ne 'external'){return $null}
  return $h
 }catch{return $null}
}
function WaitReady($r){
 $end=(Get-Date).AddMinutes(4)
 do{
  $h=LiveStatus $r
  if($h -and $h.phase -eq 'ready' -and $h.apiReady -eq $true -and $h.recoveryReady -eq $true -and $h.storageReadable -eq $true -and $h.journalWritable -eq $true){return $h}
  Start-Sleep -Seconds 5
 }while((Get-Date) -lt $end -and (Task).State -eq 'Running')
 throw 'ERP task readiness not verified. Inspect Status; do not restart or remove a running task.'
}
function StopClean($r){
 $t=Task
 if(-not (OwnsTask $t $r)){throw 'Task ownership mismatch.'}
 $o=HostCommand '--task-status'
 if($t.State -ne 'Running' -and -not $o.lockPresent){return}
 if($o.dead -or -not $o.lockPresent){throw 'Task ownership uncertain; no forced stop. Inspect status and locks.'}
 $requestedAt=[DateTimeOffset]::UtcNow
 $request=HostCommand '--task-stop'
 if(-not $request.requested){throw 'No matching task owner. Inspect status.'}
 $end=(Get-Date).AddMinutes(15)
 do{
  $o=HostCommand '--task-status'
  if((Task).State -ne 'Running' -and -not $o.lockPresent){
   $last=HostCommand '--read-status'
   if($last.launchMode -ne 'task' -or $last.phase -ne 'stopped' -or [DateTimeOffset]::Parse($last.updatedAt) -lt $requestedAt -or (Get-ScheduledTaskInfo -TaskName $taskName -TaskPath '\').LastTaskResult -ne 0){throw 'Task ceased but a clean stop was not recorded. Inspect locks and active state.'}
   return
  }
  Start-Sleep -Seconds 2
 }while((Get-Date) -lt $end)
 throw 'Graceful stop still pending. Do not use End Task or Stop-Process.'
}
if($Action -eq 'Status'){
 Get-Service -Name $erp,$recovery,$SourceService -ErrorAction SilentlyContinue|Select-Object Name,Status,StartType
 Get-ScheduledTask -TaskName $taskName,$backupName -TaskPath '\' -ErrorAction SilentlyContinue|Select-Object TaskName,State
 if(Task){Get-ScheduledTaskInfo -TaskName $taskName -TaskPath '\'|Select-Object LastRunTime,LastTaskResult}
 if(Test-Path -LiteralPath $receipt){
  $r=ReadReceipt
  $h=LiveStatus $r
  if($h){$h|ConvertTo-Json -Depth 4}else{Write-Host 'ERP task not verified online. Historical status is not live readiness.';HostCommand '--task-status'|ConvertTo-Json}
 }
 return
}
if($Action -ne 'Install'){
 $r=ReadReceipt
 if($Action -eq 'Start'){
  $s=ConfirmServices
  if((Info $erp).StartMode -ne 'Disabled'){throw 'Old SCM ERP must remain Disabled in task mode.'}
  if((Task).State -eq 'Running'){ $h=LiveStatus $r;if($h){$h|ConvertTo-Json;return};throw 'Task already running but not verified. Inspect status.' }
  $cfg=ActivePreflight $s
  Enable-ScheduledTask -TaskName $taskName -TaskPath '\'|Out-Null
  Start-ScheduledTask -TaskName $taskName -TaskPath '\'
  WaitReady $r|ConvertTo-Json -Depth 4
 }elseif($Action -eq 'Stop'){
  StopClean $r
  Write-Host 'ERP task stopped gracefully. Startup trigger remains enabled. Backup task and both PostgreSQL services preserved.'
 }else{
  if((Read-Host 'Remove only ERP startup task, preserve databases and old backup task. Type REMOVE TASK') -cne 'REMOVE TASK'){throw 'Cancelled.'}
  StopClean $r
  Unregister-ScheduledTask -TaskName $taskName -TaskPath '\' -Confirm:$false
  Remove-Item -LiteralPath $receipt
  Write-Host 'Task removed. Recovery PostgreSQL, disabled old SCM ERP and original backup task unchanged. Use terminal mode if needed.'
 }
 return
}
$s=ConfirmServices
if((Task) -or (Test-Path -LiteralPath $receipt)){throw 'Existing task or receipt. Use Status, not Install again.'}
if($s.oldStart -notin @('Manual','Disabled')){throw 'Unexpected original ERP service start mode.'}
if(-not ((Get-LocalUser -Name AdmasolSvc).Enabled)){throw 'AdmasolSvc is disabled.'}
$adminGroup=Get-LocalGroup -SID ([Security.Principal.SecurityIdentifier]::new('S-1-5-32-544'))
if(@(Get-LocalGroupMember -Group $adminGroup|Where-Object {$_.SID.Value -eq $accountSid}).Count -ne 0){throw 'Dedicated non-administrator account required.'}
$backend=SafePath $backend
$cfg=ActivePreflight $s
$credential=Get-Credential -UserName $account -Message 'Windows AdmasolSvc password (not ERP/PostgreSQL password)'
if(-not $credential -or (Sid $credential.UserName) -ne $accountSid){throw 'Dedicated AdmasolSvc account required.'}
if((Read-Host 'Keep old backup task, enable automatic recovery and ERP boot task. Type INSTALL TASK') -cne 'INSTALL TASK'){throw 'Cancelled.'}
$node=SafePath $node
$hostScript=SafePath $hostScript
$arguments='"'+$hostScript+'" --task "'+$s.pg+'"'
$actionObject=New-ScheduledTaskAction -Execute $node -Argument $arguments -WorkingDirectory $backend
$trigger=New-ScheduledTaskTrigger -AtStartup
$settings=New-ScheduledTaskSettingsSet -Disable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -DisallowHardTerminate -MultipleInstances IgnoreNew -ExecutionTimeLimit ([TimeSpan]::Zero) -StartWhenAvailable
$r=[ordered]@{version=1;node=$node;arguments=$arguments;accountSid=$accountSid;origin=$s.origin;oldStart=$s.oldStart}
$registered=$false
try{
 $ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($credential.Password)
 try{
  $plain=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
  Register-ScheduledTask -TaskName $taskName -TaskPath '\' -Action $actionObject -Trigger $trigger -Settings $settings -User $account -Password $plain -RunLevel Limited -Description 'ADMASOL local ERP; external backup task remains responsible for backups.'|Out-Null
  $registered=$true
 }finally{$plain=$null;[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)}
 if(-not (OwnsTask (Task) $r) -or (Task).State -ne 'Disabled'){throw 'Task not safely registered in disabled state.'}
 $r|ConvertTo-Json|Set-Content -LiteralPath $receipt -Encoding UTF8
 Set-Service $erp -StartupType Disabled
 Enable-ScheduledTask -TaskName $taskName -TaskPath '\'|Out-Null
 Start-ScheduledTask -TaskName $taskName -TaskPath '\'
 # Start may return before the first lifecycle state is visible.
 Start-Sleep -Seconds 3
 $h=WaitReady $r
 Set-Service $recovery -StartupType Automatic
 $h|ConvertTo-Json -Depth 4
 Write-Host ('Automatic ERP task verified. Open '+$s.origin)
 Write-Host 'Recovery PostgreSQL Automatic; old SCM ERP Disabled; original backup task retained.'
}catch{
 if($registered){
  try{
   if(Test-Path -LiteralPath $receipt){StopClean $r}
   if((Task).State -ne 'Running'){Disable-ScheduledTask -TaskName $taskName -TaskPath '\'|Out-Null}
  }catch{Write-Warning 'Task may still be active; do not retry or force-stop. Inspect Status.'}
 }
 throw
}
