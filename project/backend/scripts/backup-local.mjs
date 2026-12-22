import {execFileSync} from 'node:child_process';
import {readFileSync,existsSync,readdirSync,statSync} from 'node:fs';
import {join,resolve,dirname,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const here=dirname(fileURLToPath(import.meta.url));
export const backend=[resolve(here,'..'),process.cwd(),resolve('backend')].find(d=>existsSync(join(d,'config','sequelize.cjs'))&&existsSync(join(d,'package.json')));
export function cleanEnv(source=process.env){
 const out={};
 for(const k of ['SystemRoot','WINDIR','TEMP','TMP','PATH','USERPROFILE','HOME','APPDATA','LOCALAPPDATA','LANG','COMSPEC','PATHEXT','SystemDrive','ProgramFiles','ProgramFiles(x86)','PGSSLROOTCERT'])
  if(source[k])out[k]=source[k];
 return out;
}
export function pgBin(){
 if(process.env.BACKUP_PG_BIN&&isAbsolute(process.env.BACKUP_PG_BIN))return process.env.BACKUP_PG_BIN;
 if(process.platform==='win32'){
  const root=join(process.env.ProgramFiles||'C:\\Program Files','PostgreSQL');
  try{
   const dirs=readdirSync(root).filter(n=>/^\d+$/.test(n)).sort((a,b)=>Number(b)-Number(a));
   for(const d of dirs)if(existsSync(join(root,d,'bin','pg_dump.exe')))return join(root,d,'bin');
  }catch{}
 }
 return '';
}
export function toolPath(dir,tool){
 return dir?join(dir,tool+(process.platform==='win32'?'.exe':'')):tool;
}
export function localOptions(config){
 const u=new URL(config.DATABASE_URL);
 if(!['postgres:','postgresql:'].includes(u.protocol)||!['127.0.0.1','localhost'].includes(u.hostname)||!u.username||!/^\/[-A-Za-z0-9_.]+$/.test(u.pathname)||[...u.searchParams.keys()].some(k=>!['sslmode','channel_binding'].includes(k)))throw Error();
 return {...cleanEnv(),PGHOST:u.hostname,PGHOSTADDR:'127.0.0.1',PGPORT:u.port||'5432',PGUSER:decodeURIComponent(u.username),PGDATABASE:u.pathname.slice(1),
 PGPASSWORD:decodeURIComponent(u.password),PGCONNECT_TIMEOUT:'5',PGOPTIONS:'-c default_transaction_read_only=on -c statement_timeout=5000',
 PGSSLMODE:config.DB_SSL==='true'||!['disable',null].includes(u.searchParams.get('sslmode'))?'verify-full':'disable'};
}
const query=`SELECT json_build_object('major',current_setting('server_version_num')::int/10000,
 'level',current_setting('wal_level'),'arch',current_setting('archive_mode'),
 'destination',coalesce(current_setting('archive_command',true),'') NOT IN ('','(disabled)') OR coalesce(current_setting('archive_library',true),'')<>'',
 'recent',coalesce(last_archived_time>now()-interval '24 hours',false),
 'failed',coalesce(last_failed_time>coalesce(last_archived_time,'-infinity'::timestamptz),false),
 'standby',pg_is_in_recovery()) FROM pg_stat_archiver`;
function readVersion(dir,name){
 try{return execFileSync(toolPath(dir,name),['--version'],{env:cleanEnv(),windowsHide:true,timeout:5000,encoding:'utf8',stdio:['ignore','pipe','ignore']}).match(/\b\d+(?:\.\d+)+/)?.[0]||'-';}catch{return '-';}
}
function task(){
 if(process.platform!=='win32')return 'Windows dışında sınanmadı';
 try{
  const exe=join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
  const result=execFileSync(exe,['-NoProfile','-NonInteractive','-Command',"$t=Get-ScheduledTask -TaskName 'ADMASOL-PostgreSQL-Backup' -ErrorAction Stop; $i=$t|Get-ScheduledTaskInfo; Write-Output ($t.State.ToString()+' / '+$i.LastTaskResult)"],{env:cleanEnv(),windowsHide:true,timeout:15000,stdio:['ignore','pipe','ignore'],encoding:'utf8'}).trim();
  return /^[a-z]+ \/ \d+$/i.test(result)?result:'okunamadı';
 }catch{return 'yok veya erişilemiyor';}
}
function report(){
 console.log('ADMASOL 10.2 | Yalnız okuma | Yerel PostgreSQL');
 if(!backend){console.log('Backend klasöründe çalıştırın.');process.exitCode=1;return;}
 let settings={};
 try{settings=createRequire(join(backend,'package.json'))('dotenv').parse(readFileSync(join(backend,'.env')));}catch{console.log('.env okunamadı. Süreç ayarları kontrol edilecek.');}
 let cfg;try{cfg=createRequire(join(backend,'package.json'))('./config/active-state.cjs').resolve({...settings,...process.env});}catch{console.log('Aktif sistem durumu doğrulanamadı.');process.exitCode=1;return;}
 const version=existsSync(join(backend,'src/modules/backups/bundle.js'))?'10.1 işlevleri var':existsSync(join(backend,'src/modules/backups/service.js'))?'10 işlevleri var':'10 dosyaları bulunamadı';
 console.log('Kod:',version);
 const bin=pgBin();
 console.log('Araç kaynağı:',bin?'PostgreSQL bin dizini':'PATH');
 const versions={};
 for(const name of ['psql','pg_dump','pg_restore','createdb','pg_basebackup','pg_verifybackup','initdb','pg_ctl']){
  versions[name]=readVersion(bin,name);
  console.log(name,versions[name]==='-'?'bulunamadı':versions[name]);
 }
 if(bin&&readVersion('','pg_dump')!==versions.pg_dump)console.log('Dikkat: PATH ile algılanan pg_dump farklı veya eksik. Hizmet ve görev PATH ayarını kontrol edin.');
 try{
  const env=localOptions(cfg);
  const db=JSON.parse(execFileSync(toolPath(bin,'psql'),['-X','-w','-qAt','-v','ON_ERROR_STOP=1','-c',query],{env,windowsHide:true,encoding:'utf8',timeout:12000,stdio:['ignore','pipe','ignore']}));
  console.log('Yerel sunucu:',Number(db.major),db.standby?'ikincil':'birincil');
  if(Number(versions.pg_dump.split('.')[0])<db.major)console.log('pg_dump sunucudan eski.');
  console.log('WAL düzeyi:', ['replica','logical','minimal'].includes(db.level)?db.level:'belirsiz');
  console.log('Arşiv modu:', ['on','off','always'].includes(db.arch)?db.arch:'belirsiz');
  console.log('Arşiv hedefi tanımlı:',!!db.destination,'| Son 24 saatte arşiv:',!!db.recent,'| Son olay hata:',!!db.failed);
 }catch{console.log('Yerel bağlantı doğrulanamadı. Yerel adres, psql, yetki ve .env ayarlarını kontrol edin.');process.exitCode=1;}
 for(const k of ['BACKUP_DIR','BACKUP_KEY_FILE','BACKUP_MIRROR_DIR','BACKUP_DOCUMENT_DIR']){
  let result='tanımsız';
  if(cfg[k])try{
   const st=statSync(cfg[k]);
   result=isAbsolute(cfg[k])&&(k==='BACKUP_KEY_FILE'?st.isFile()&&st.size<1024&&/^[a-f\d]{64}$/i.test(readFileSync(cfg[k],'utf8').trim()):st.isDirectory())?'mevcut':'biçim veya yol geçersiz';
  }catch{result='erişilemiyor';}
  console.log(k,result);
 }
 console.log('Windows görevi / son sonuç:',task());
 console.log('Bu rapor yedek oluşturmaz. PITR ve geri dönüş ancak gerçek provayla doğrulanır.');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))report();
