import {spawn} from 'node:child_process';
import * as fs from 'node:fs/promises';
import {join,basename} from 'node:path';
import {createServer} from 'node:net';
import {directory,regular,fail} from './archive.mjs';

const names=['initdb','pg_ctl','pg_controldata','psql','pg_restore','postgres'];
export function environment(extra={}){
 const out={};
 for(const k of ['PATH','Path','SystemRoot','WINDIR','TEMP','TMP','TMPDIR','HOME','APPDATA','LOCALAPPDATA','USERPROFILE','SystemDrive','ComSpec'])if(process.env[k])out[k]=process.env[k];
 return {...out,LC_ALL:'C',LANG:'C',PGCLIENTENCODING:'UTF8',...extra};
}
export function run(binary,args,{env=environment(),input='',timeout=120000,codes=[0],capture=true}={}){
 return new Promise((resolve,reject)=>{
  // A long-lived server started by pg_ctl may inherit its stdio handles.
  // Its launcher must not be coupled to those handles' lifetime.
  const child=spawn(binary,args,{env,windowsHide:true,stdio:capture?['pipe','pipe','pipe']:['ignore','ignore','ignore'],shell:false});
  let output='',stderr='',settled=false,timer,graceTimer;
  const diagnosis=(message,code)=>{const e=new Error(message);e.pgTool=basename(binary);e.pgExitCode=Number.isInteger(code)?code:null;
   const hints=[[/permission denied|access is denied|access denied/i,'ACCESS_DENIED'],[/address already in use|could not bind/i,'PORT_CONFLICT'],[/unsupported version|version mismatch|incompatible version/i,'VERSION_MISMATCH'],[/password authentication failed|no password supplied/i,'AUTHENTICATION'],[/no space left|disk full/i,'DISK_FULL'],[/locale/i,'LOCALE_OR_ENCODING'],[/extension .*not available|could not open extension control file/i,'EXTENSION_MISSING'],[/could not connect|connection refused/i,'CONNECTION_UNAVAILABLE']];e.pgHint=hints.find(([pattern])=>pattern.test(stderr))?.[1]||null;return e;};
  const finish=(error,code)=>{if(settled)return;settled=true;clearTimeout(timer);clearTimeout(graceTimer);
   child.stdin?.destroy();child.stdout?.destroy();child.stderr?.destroy();
   if(error)reject(diagnosis(error,code));else resolve({code,stdout:output.trim()});};
  let abortReason=null;
  const abort=reason=>{if(settled||abortReason)return;abortReason=reason;
   // If the launcher already exited, waiting on inherited pipes can never
   // be a reliable timeout. Close our handles and reject immediately.
   if(child.exitCode!==null||child.signalCode!==null){finish(reason,child.exitCode);return;}
   child.kill();
   // Give the direct child time to terminate before recovery cleanup,
   // but never let a lingering handle make the promise unbounded.
   graceTimer=setTimeout(()=>{child.unref();finish(reason,child.exitCode);},5000);
  };
  child.stdin?.on('error',()=>{});
  child.stderr?.on('error',()=>abort('PG_TOOL_FAILED'));
  child.stdout?.on('error',()=>abort('PG_TOOL_FAILED'));
  child.stderr?.on('data',b=>{if(!settled&&stderr.length<32768)stderr+=b.toString('utf8').slice(0,32768-stderr.length);});
  child.stdout?.on('data',b=>{if(settled||abortReason)return;if(output.length+b.length>8*1024*1024)abort('PG_TOOL_FAILED');else output+=b.toString('utf8');});
  timer=setTimeout(()=>abort('PG_TOOL_TIMEOUT'),timeout);
  child.once('error',()=>finish(abortReason||'PG_TOOL_UNAVAILABLE',null));
  child.once('exit',code=>{if(abortReason||!capture)finish(abortReason||(!codes.includes(code)?'PG_TOOL_FAILED':null),code);});
  child.once('close',code=>finish(abortReason||(!codes.includes(code)?'PG_TOOL_FAILED':null),code));
  child.stdin?.end(input);
 });
}
export async function tools(value,execute=run){
 const bin=await directory(value),out={};let major;
 for(const name of names){
  // Canonical installed file; no PATH search or shell expansion.
  out[name]=await regular(join(bin,name+(process.platform==='win32'?'.exe':'')));
  const {stdout}=await execute(out[name],['--version']);
  const m=stdout.match(/\(PostgreSQL\)\s+(\d+)(?:\.\d+)?/);
  if(!m||+m[1]<17||major&&major!==+m[1])fail('PG_VERSION_MISMATCH');
  major=+m[1];
 }
 return {...out,major,bin};
}
export function validatePort(value){const n=Number(value);if(!Number.isInteger(n)||n<1024||n>65535||[3000,5432,5173,55432,17642,17643].includes(n))fail('PORT_REQUIRED');return n;}
export async function freePort(port){
 const s=createServer();await new Promise((ok,no)=>{s.once('error',()=>no(new Error('PORT_BUSY')));s.listen(port,'127.0.0.1',ok);});await new Promise((ok,no)=>s.close(e=>e?no(e):ok()));
}
export function passwords(admin,app){
 const p=/^[A-Za-z0-9_!@#$%^&*+=.\-]{16,128}$/;
 if(typeof admin!=='string'||typeof app!=='string'||!p.test(admin)||!p.test(app)||admin===app)fail('PASSWORD_POLICY');
}
export const adminRole='admasol_recovery_admin',appRole='admasol_restored',dbName='admasol_restored';
export function client(port,user,password,database='postgres'){
 return environment({PGHOST:'127.0.0.1',PGPORT:String(port),PGUSER:user,PGPASSWORD:password,PGDATABASE:database,PGSSLMODE:'disable',PGCONNECT_TIMEOUT:'10',PGOPTIONS:'-c statement_timeout=300000 -c lock_timeout=30000'});
}
export function cluster(t,execute=run){
 const local=(name,args,opts)=>execute(t[name],args,opts);
 async function sql(env,text){const r=await local('psql',['-X','--no-password','--no-align','--tuples-only','--quiet','--set=ON_ERROR_STOP=1','--file=-'],{env,input:text+'\n',timeout:330000});return r.stdout;}
 return {
  async init(data,pwFile){await local('initdb',['--pgdata='+data,'--username='+adminRole,'--auth=scram-sha-256','--pwfile='+pwFile,'--encoding=UTF8','--locale=C','--data-checksums'],{timeout:600000});},
  async identity(data){const r=await local('pg_controldata',[data]);const m=r.stdout.match(/Database system identifier:\s*(\d{10,20})(?:\s|$)/);if(!m)fail('CLUSTER_ID_UNKNOWN');return m[1];},
  async configure(data,port){await fs.appendFile(join(data,'postgresql.conf'),"\n# ADMASOL offline recovery\nlisten_addresses = '127.0.0.1'\nport = "+port+"\nlog_statement = 'none'\nlog_min_error_statement = 'panic'\n"+(process.platform==='win32'?'':"unix_socket_directories = ''\n"));},
  async start(data,log){await local('pg_ctl',['-D',data,'-l',log,'-w','-t','90','start'],{timeout:110000,capture:false});},
  async stop(data){
   // Only a newly created private data directory is passed by recovery.mjs.
   const status=await local('pg_ctl',['-D',data,'status'],{codes:[0,3],timeout:20000});
   if(status.code===0)await local('pg_ctl',['-D',data,'-m','fast','-w','-t','90','stop'],{timeout:110000});
   const after=await local('pg_ctl',['-D',data,'status'],{codes:[3],timeout:20000});return after.code===3;
  },
  sql,
  async dumpVersion(dump){const r=await local("pg_restore",["--list",dump],{timeout:120000});const source=r.stdout.match(/Dumped from database version:\s*(\d+)(?:\.\d+)?/),writer=r.stdout.match(/Dumped by pg_dump version:\s*(\d+)(?:\.\d+)?/);if(!source||!writer)fail("PG_DUMP_VERSION_UNVERIFIED");if(Math.max(+source[1],+writer[1])>t.major)fail("PG_DUMP_VERSION_NEWER");return {source:+source[1],writer:+writer[1]};},
  async restore(env,dump){await local('pg_restore',['--no-password','--exit-on-error','--single-transaction','--no-owner','--no-privileges','--no-tablespaces','--dbname='+dbName,dump],{env,timeout:6*60*60*1000});}
 };
}
