import * as fs from 'node:fs/promises';
import {join,resolve,dirname,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import {directory,privateKey,safePath,numericId,fail,overlap,regular,inside,syncFile} from './storage.mjs';
import {validSegSize} from './chain.mjs';

export const project=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
export const hookPath=fileURLToPath(new URL('./hook.mjs',import.meta.url));
export const categories=['wal','bases','marks','evidence'];
export async function config(file,{roots='both',scratch=false,tools=false,init=false}={}){
 if(!safePath(file)||!(await directory(dirname(file)))||(await regular(file)).size>32768)fail('PITR_CONFIG_FILE');
 const x=JSON.parse(await fs.readFile(file,'utf8'));
 if(x.version!==1||!numericId(x.systemIdentifier)||!validSegSize(x.segmentSize)||x.clusterScopeAccepted!==true||!Number.isInteger(x.sourcePort)||x.sourcePort<1||x.sourcePort>65535)fail('PITR_CONFIG');
 for(const k of ['sourceDataDir','primaryDir','mirrorDir','scratchDir','keyFile','pgBin'])if(!safePath(x[k]))fail('PITR_CONFIG_PATH');
 const optional=x.offsiteDir!=null&&x.offsiteDir!=='';
 if(optional&&!safePath(x.offsiteDir))fail('PITR_CONFIG_PATH');
 const integer=(v,lo,hi)=>Number.isSafeInteger(v)&&v>=lo&&v<=hi;
 const retentionDays=x.retentionDays??null,autoRetention=x.autoRetention??false;
 if(retentionDays!==null&&!integer(retentionDays,7,3650)||typeof autoRetention!=='boolean'||autoRetention&&(!optional||!retentionDays))fail('PITR_RETENTION_POLICY');
 if(x.documentSnapshots!==undefined&&typeof x.documentSnapshots!=='boolean')fail('PITR_DOCUMENT_POLICY');
 const warn=x.warnFreeMB??2048,min=x.minFreeMB??256;
 if(!integer(warn,256,1048576)||!integer(min,256,1048576)||warn<min)fail('PITR_DISK_POLICY');
 const protectedPaths=['sourceDataDir','primaryDir','mirrorDir','scratchDir','keyFile',...(optional?['offsiteDir']:[])].map(k=>resolve(x[k]));
 protectedPaths.push(resolve(file),project);
 for(let i=0;i<protectedPaths.length;i++)for(let j=i+1;j<protectedPaths.length;j++)if(overlap(protectedPaths[i],protectedPaths[j]))fail('PITR_PATH_OVERLAP');
 const c={file:resolve(file),cluster:x.systemIdentifier,sourcePort:x.sourcePort,segmentSize:x.segmentSize,sourceDataDir:resolve(x.sourceDataDir),primary:resolve(x.primaryDir),mirror:resolve(x.mirrorDir),scratch:resolve(x.scratchDir),pgBin:resolve(x.pgBin),keyFile:resolve(x.keyFile),key:await privateKey(x.keyFile),offsite:optional?resolve(x.offsiteDir):null,documentSnapshots:x.documentSnapshots===true,retentionDays,autoRetention,policy:{warningBytes:warn*1048576,criticalBytes:min*1048576}};
 c.roots=roots==='both'?[await directory(c.primary),await directory(c.mirror)]:roots==='primary'?[await directory(c.primary)]:roots==='mirror'?[await directory(c.mirror)]:fail('PITR_ROOT');
 if(scratch)c.scratch=await directory(c.scratch);
 if(tools)c.pgBin=await directory(c.pgBin);
 for(const root of c.roots)for(const category of categories){
  const p=join(root,category);
  if(init)await fs.mkdir(p,{mode:0o700}).catch(e=>{if(e.code!=='EEXIST')throw e;});
  await directory(p);
 }
 return c;
}
export function selectedRoot(c,side){if(!['primary','mirror'].includes(side))fail('PITR_ROOT');const root=c[side];if(!c.roots.includes(root))fail('PITR_ROOT');return root;}
export function binary(c,name){if(!/^[a-z_]+$/.test(name))fail('PITR_TOOL');return join(c.pgBin,name+(process.platform==='win32'?'.exe':''));}
export const shellSafe=p=>{if(!safePath(p))fail('PITR_COMMAND_PATH');return p.replaceAll('\\','/');};
export function commandFor(c,mode,side='mirror',windows=process.platform==='win32'){
 const node=shellSafe(process.execPath),script=shellSafe(hookPath),cfg=shellSafe(c.file);
 if(!['archive','restore'].includes(mode)||!['primary','mirror'].includes(side))fail('PITR_COMMAND');
 const args=mode==='archive'?'archive "'+cfg+'" "%p" "%f"':'restore "'+cfg+'" '+side+' "%p" "%f"';
 if(!windows)return '"'+node+'" "'+script+'" '+args;
 // PostgreSQL on Windows calls cmd.exe. A space-free launcher path avoids
 // its special first-quoted-token rules. The generated wrapper quotes each argument.
 const wrapper=shellSafe(join(dirname(c.file),'admasol-pitr-'+mode+(mode==='restore'?'-'+side:'')+'.cmd'));
 if(/\s|[()]/.test(wrapper))fail('PITR_WINDOWS_CONFIG_NO_SPACE');
 return (windows?wrapper.replaceAll('/','\\'):wrapper)+' "%p" "%f"';
}
export async function installWrappers(c){
 if(process.platform!=='win32')return;
 for(const [mode,side] of [['archive','mirror'],['restore','primary'],['restore','mirror']]){
  const command=commandFor(c,mode,side,true),file=command.split(' ')[0];
  const args=mode==='archive'?'archive "'+shellSafe(c.file)+'"':'restore "'+shellSafe(c.file)+'" '+side;
  const body='@echo off\r\nsetlocal DisableDelayedExpansion\r\n"'+shellSafe(process.execPath)+'" "'+shellSafe(hookPath)+'" '+args+' "%~1" "%~2"\r\nexit /b %errorlevel%\r\n';
  try{await fs.writeFile(file,body,{flag:'wx',mode:0o600});await syncFile(file);}
  catch(e){if(e.code!=='EEXIST'||(await regular(file)).size!==Buffer.byteLength(body)||await fs.readFile(file,'utf8')!==body)fail('PITR_WRAPPER_CONFLICT');}
 }
}
export async function verifyWrapper(c,mode,side='mirror'){
 if(process.platform!=='win32')return;
 const cmd=commandFor(c,mode,side,true),file=cmd.split(' ')[0];
 const args=mode==='archive'?'archive "'+shellSafe(c.file)+'"':'restore "'+shellSafe(c.file)+'" '+side;
 const body='@echo off\r\nsetlocal DisableDelayedExpansion\r\n"'+shellSafe(process.execPath)+'" "'+shellSafe(hookPath)+'" '+args+' "%~1" "%~2"\r\nexit /b %errorlevel%\r\n';
 if((await regular(file)).size!==Buffer.byteLength(body)||await fs.readFile(file,'utf8')!==body)fail('PITR_WRAPPER_CONFLICT');
}
export const sqlQuote=s=>"'"+s.replaceAll("'","''")+"'";
export function setupSql(c,current){
 const command=commandFor(c,'archive');
 return [
  "SET standard_conforming_strings = on;",
  ...(current?.walLevel==='logical'?[]:["ALTER SYSTEM SET wal_level = 'replica';"]),
  "ALTER SYSTEM SET archive_mode = 'on';",
  "ALTER SYSTEM SET archive_library = '';",
  "ALTER SYSTEM SET archive_command = "+sqlQuote(command)+";",
  "ALTER SYSTEM SET archive_timeout = '300s';"
 ].join('\n');
}
export async function checkOtherPaths(c,env){
 for(const k of ['BACKUP_DIR','BACKUP_MIRROR_DIR','BACKUP_OFFSITE_DIR','BACKUP_DOCUMENT_DIR','BACKUP_KEY_FILE','RESTORE_DOCUMENT_DIR','ACTIVATION_DOCUMENT_ROOT']){
  if(!env[k])continue;
  if(!isAbsolute(env[k]))fail('PITR_ERP_PATH_UNVERIFIED');
  // Resolve all existing ERP paths, including junctions, before comparing.
  let real;try{real=await fs.realpath(env[k]);}catch{if(k!=='BACKUP_OFFSITE_DIR')fail('PITR_ERP_PATH_UNVERIFIED');real=resolve(env[k]);}
  for(const p of [c.primary,c.mirror,c.scratch,c.keyFile,c.file,...(c.offsite?[c.offsite]:[])]){
   if(overlap(p,resolve(env[k]))||overlap(p,real))fail('PITR_ERP_PATH_OVERLAP');
  }
 }
}
