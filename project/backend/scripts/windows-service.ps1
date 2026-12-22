# Package 10.6. Run using Windows PowerShell 5.1 as administrator.
# No secrets in command line/config/log; existing DB and archives never initialized/dropped.
[CmdletBinding()]
param(
 [Parameter(Mandatory=$true)][ValidateSet('Install','Start','Stop','Status','Remove')][string]$Action,
 [string]$RecoveryDataDir,
 [string]$PostgresBin,
 [ValidatePattern('^[A-Za-z0-9_.-]+$')][string]$SourceService='postgresql-x64-17'
)
$ErrorActionPreference='Stop'
$erp='ADMASOL-ERP'
$recovery='ADMASOL-Recovery-PostgreSQL'
$backend=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$folder=Join-Path $PSScriptRoot 'windows-service'
$exe=Join-Path $folder 'ADMASOL.ServiceHost.exe'
$receipt=Join-Path $folder 'installed.json'
function Require-Admin {
 $id=[Security.Principal.WindowsIdentity]::GetCurrent()
 if(-not ([Security.Principal.WindowsPrincipal]::new($id)).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)){throw 'Open Windows PowerShell as administrator.'}
}
function Safe-Path([string]$p){
 if($p -notmatch '^[A-Za-z]:\\' -or $p -match '["\r\n;]'){throw 'Only an absolute local Windows path is supported.'}
 (Resolve-Path -LiteralPath $p).Path
}
function Service-Info([string]$name){Get-CimInstance Win32_Service -Filter ("Name='"+$name+"'")}
function Owns-Ui([int]$port){
 $svc=Service-Info $erp
 if(-not $svc -or $svc.State -ne 'Running' -or $svc.ProcessId -le 0){return $false}
 $listen=@(Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue)
 if($listen.Count -ne 1 -or $listen[0].LocalAddress -ne '127.0.0.1'){return $false}
 $child=Get-CimInstance Win32_Process -Filter ('ProcessId='+$listen[0].OwningProcess)
 return ($null -ne $child -and $child.ParentProcessId -eq $svc.ProcessId -and $child.Name -eq 'node.exe')
}
function Local-Origin([string]$value){
 $u=[uri]$value
 if(-not $u.IsAbsoluteUri -or $u.Scheme -ne 'http' -or $u.Host -notin @('localhost','127.0.0.1') -or $u.Port -lt 1024 -or $u.UserInfo -or $u.AbsolutePath -ne '/' -or $u.Query -or $u.Fragment){throw 'Invalid local UI origin.'}
 return $u
}
function Confirm-Owned {
 if(-not (Test-Path -LiteralPath $receipt)){throw 'Installation receipt missing; inspect Services manually.'}
 $r=Get-Content -LiteralPath $receipt -Raw|ConvertFrom-Json
 $e=Service-Info $erp;$g=Service-Info $recovery
 if($null -eq $e -or $null -eq $g -or $e.PathName -ne $r.erpImage -or $g.PathName -ne $r.recoveryImage){throw 'Service registration differs from this installation. No change made.'}
 return $r
}
function Wait-State([string]$name,[string]$state,[int]$seconds=120){
 $until=(Get-Date).AddSeconds($seconds)
 do { $svc=Get-Service -Name $name;if($svc.Status.ToString() -eq $state){return};Start-Sleep -Seconds 2 }while((Get-Date) -lt $until)
 throw "$name did not reach $state. Inspect Services and ERP status; do not force-stop."
}
Require-Admin
# 10.6.1 task mode and SCM mode must not run together. Do not stop the
# shared recovery service or remove a service while the startup task exists.
if($Action -ne 'Status' -and ((Test-Path -LiteralPath (Join-Path $folder 'task-installed.json')) -or
 (Get-ScheduledTask -TaskName 'ADMASOL-ERP-AtStartup' -TaskPath '\' -ErrorAction SilentlyContinue))){
 throw 'ERP startup task mode is installed. Use windows-task.ps1; remove it cleanly before changing SCM services.'
}
if($Action -eq 'Status'){
 Get-Service -Name $erp,$recovery,$SourceService -ErrorAction SilentlyContinue | Select-Object Name,Status,StartType
 # Local host endpoint returns only sanitized live status. No credentials or file paths.
 if(Test-Path -LiteralPath $receipt){
  $r=Get-Content -LiteralPath $receipt -Raw|ConvertFrom-Json
  try{
   $u=Local-Origin $r.uiOrigin
   if(-not (Owns-Ui $u.Port)){throw 'UI is not owned by ERP service.'}
   Invoke-RestMethod -Uri ($u.GetLeftPart([UriPartial]::Authority)+'/service-status') -TimeoutSec 5|ConvertTo-Json -Depth 3
  }catch{
   Write-Host 'ERP UI status unavailable. Services running does not mean ERP is ready.'
   Write-Host 'Last recorded snapshot (NOT current readiness):'
   & (Get-Command node.exe -CommandType Application).Source (Join-Path $backend 'scripts/windows-service-host.js') --read-status
  }
 }
 return
}
if($Action -ne 'Install'){
 $r=Confirm-Owned
 switch($Action){
  'Start' { Start-Service -Name $recovery;Wait-State $recovery 'Running';Start-Service -Name $erp;Wait-State $erp 'Running';Write-Host ('Open '+$r.uiOrigin+' after checking status.') }
  'Stop' { Stop-Service -Name $erp;Wait-State $erp 'Stopped' 900;Write-Host 'ERP stopped; the recovery PostgreSQL service remains available.' }
  'Remove' {
   if((Read-Host 'This unregisters only ADMASOL services, preserves data. Type REMOVE SERVICES') -cne 'REMOVE SERVICES'){throw 'Cancelled.'}
   Stop-Service -Name $erp;Wait-State $erp 'Stopped' 900
   Stop-Service -Name $recovery;Wait-State $recovery 'Stopped' 120
   & sc.exe delete $erp|Out-Null;if($LASTEXITCODE -ne 0){throw 'ERP service deletion failed.'}
   & sc.exe delete $recovery|Out-Null;if($LASTEXITCODE -ne 0){throw 'Recovery service deletion failed.'}
   Remove-Item -LiteralPath $receipt
   Write-Host 'Removed services only. Restore the prior backup task manually if using terminal mode.'
  }
 }
 return
}
if((Service-Info $erp) -or (Service-Info $recovery) -or (Test-Path -LiteralPath $receipt)){throw 'Previous installation exists. Inspect it; no automatic replacement.'}
if(-not (Get-Service -Name $SourceService -ErrorAction SilentlyContinue) -or $SourceService -in @($erp,$recovery)){throw 'Existing source PostgreSQL service required.'}
if((Get-Service -Name $SourceService).Status -ne 'Running'){throw 'Start source PostgreSQL first.'}
foreach($taskName in @('ADMASOL-PostgreSQL-Backup','ADMASOL-Recovery-AtLogon')){
 $task=Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
 if($task -and $task.State -ne 'Disabled'){throw "Disable old task first: $taskName. Do not delete it."}
}
if(-not $RecoveryDataDir){throw 'Specify -RecoveryDataDir for the existing isolated recovery cluster.'}
$dir=Safe-Path $RecoveryDataDir
if(-not $PostgresBin){$PostgresBin=Split-Path (Get-Command pg_ctl.exe -CommandType Application).Source}
$pg=Safe-Path $PostgresBin
$node=Safe-Path (Get-Command node.exe -CommandType Application).Source
$backend=Safe-Path $backend
foreach($name in @('pg_ctl.exe','pg_controldata.exe','psql.exe','pg_dump.exe','pg_restore.exe','createdb.exe','dropdb.exe')){
 if(-not (Test-Path -LiteralPath (Join-Path $pg $name) -PathType Leaf)){throw "Missing PostgreSQL tool: $name"}
}
$ctl=Join-Path $pg 'pg_ctl.exe'
$env:Path=$pg+';'+$env:Path
$env:LC_ALL='C'
# Preflight runs as current operator without printing .env credentials.
Push-Location $backend
try{$preflight=& $node scripts/windows-service-host.js --preflight;if($LASTEXITCODE -ne 0){throw 'ERP preflight failed: stop manual ERP, inspect locks, active state and config.'};$cfg=$preflight|ConvertFrom-Json}
finally{Pop-Location}
$info=& (Join-Path $pg 'pg_controldata.exe') $dir
if($LASTEXITCODE -ne 0){throw 'Cannot read recovery cluster control data.'}
$m=[regex]::Match(($info -join "`n"),'(?m)^Database system identifier:\s*(\d{10,20})\s*$')
if(-not $m.Success -or $m.Groups[1].Value -ne $cfg.recoveryCluster -or $m.Groups[1].Value -eq $cfg.sourceCluster){throw 'Recovery physical cluster identity mismatch. No service created.'}
& $ctl status -D $dir | Out-Null
if($LASTEXITCODE -ne 3){throw 'Recovery cluster must be stopped cleanly first; no automatic stop or forced kill.'}
foreach($port in @($cfg.recoveryPort,$cfg.apiPort,$cfg.uiPort)){
 if(Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue){throw "Port $port is occupied. Stop the known prior process gracefully."}
}
Write-Host 'Use a dedicated, non-administrator Windows service account with Log on as a service and access to the existing project, backup/key/document folders, recovery data and tools. No automatic ACL changes.'
$credential=Get-Credential -Message 'Windows service account (NOT the ERP or PostgreSQL login)'
if($null -eq $credential -or $credential.UserName -match '(?i)(^|\\)(SYSTEM|LocalSystem|LocalService|NetworkService|Administrator|Administrators)$'){throw 'Dedicated service account required.'}
if((Read-Host 'The existing DB and archives are preserved. Type INSTALL SERVICES') -cne 'INSTALL SERVICES'){throw 'Cancelled.'}
$csc=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if(-not (Test-Path -LiteralPath $csc)){$csc=Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe'}
if(-not (Test-Path -LiteralPath $csc)){throw '.NET Framework compiler unavailable.'}
& $csc /nologo /target:exe /optimize+ /reference:System.ServiceProcess.dll ("/out:"+$exe) (Join-Path $folder 'ServiceHost.cs')
if($LASTEXITCODE -ne 0){throw 'Service host compilation failed.'}
# Register PostgreSQL in demand mode first; do not start with its default
# service identity. Change account through CIM, never -P/sc password=.
$registeredRecovery=$false;$registeredErp=$false
try{
 $argsLine='register -N '+$recovery+' -D "'+$dir.TrimEnd('\')+'" -S demand -w -o "-p '+$cfg.recoveryPort+' -h 127.0.0.1"'
 $registration=Start-Process -FilePath $ctl -ArgumentList $argsLine -NoNewWindow -Wait -PassThru
 if($registration.ExitCode -ne 0){throw 'Recovery service registration failed.'}
 $registeredRecovery=$true
 $svc=Service-Info $recovery
 if(-not $svc -or $svc.State -ne 'Stopped' -or $svc.StartMode -ne 'Manual'){throw 'Recovery registration not safely stopped/manual.'}
 $ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($credential.Password)
 try{
  $plain=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
  $change=Invoke-CimMethod -InputObject $svc -MethodName Change -Arguments @{StartName=$credential.UserName;StartPassword=$plain;StartMode='Manual'}
  if($change.ReturnValue -ne 0){throw ('Recovery service account setup failed: '+$change.ReturnValue)}
  $actual=(Service-Info $recovery).StartName
  $expectedSid=([Security.Principal.NTAccount]::new($credential.UserName.Replace('.\',$env:COMPUTERNAME+'\'))).Translate([Security.Principal.SecurityIdentifier]).Value
  $actualSid=([Security.Principal.NTAccount]::new($actual.Replace('.\',$env:COMPUTERNAME+'\'))).Translate([Security.Principal.SecurityIdentifier]).Value
  if($expectedSid -ne $actualSid -or $actualSid -in @('S-1-5-18','S-1-5-19','S-1-5-20') -or $actualSid -match '-500$'){throw 'Recovery service account mismatch or privileged built-in account.'}
 }finally{$plain=$null;[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)}
 $image='"'+$exe+'" "'+$node+'" "'+$backend+'" "'+$pg+'"'
 New-Service -Name $erp -BinaryPathName $image -DisplayName 'ADMASOL ERP Local Service' -Description 'Local loopback ERP UI, API supervisor and backup scheduler' -Credential $credential -DependsOn $SourceService -StartupType Manual|Out-Null
 $registeredErp=$true
 $r=[ordered]@{erpImage=(Service-Info $erp).PathName;recoveryImage=(Service-Info $recovery).PathName;pgBin=$pg;uiOrigin=$cfg.uiOrigin}
 $r|ConvertTo-Json|Set-Content -LiteralPath $receipt -Encoding UTF8
 # Both first starts and the local readiness check must succeed before auto-start.
 Start-Service $recovery;Wait-State $recovery 'Running'
 Start-Service $erp;Wait-State $erp 'Running'
 $until=(Get-Date).AddMinutes(3);$ready=$false
 do{
  try{$h=Invoke-RestMethod -Uri ($cfg.uiOrigin+'/service-status') -TimeoutSec 5;$ready=(Owns-Ui $cfg.uiPort) -and $h.apiReady -eq $true -and $h.recoveryReady -eq $true -and $h.storageReadable -eq $true -and $h.journalWritable -eq $true}catch{}
  if(-not $ready){Start-Sleep -Seconds 5}
 }while(-not $ready -and (Get-Date) -lt $until)
 if(-not $ready){throw 'Start not verified. Both services left in manual startup mode. Inspect permissions, login rights, logs and service status.'}
 Set-Service $recovery -StartupType Automatic
 Set-Service $erp -StartupType Automatic
 Write-Host ('Windows auto-start enabled. ERP: '+$cfg.uiOrigin)
}catch{
 # A partial installation is not called successful. Keep services on manual,
 # do not kill workers or delete a data directory. Receipt permits explicit cleanup.
 if($registeredErp){Set-Service $erp -StartupType Manual -ErrorAction SilentlyContinue}
 if($registeredRecovery){Set-Service $recovery -StartupType Manual -ErrorAction SilentlyContinue}
 if(-not $registeredErp -and $registeredRecovery){
  # Never started by this installer yet; only unregister the newly created entry.
  & $ctl unregister -N $recovery | Out-Null
 }
 throw
}
