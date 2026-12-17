// Yalnız programın kendi geçici PostgreSQL kümeleri. ERP .env dosyası okunmaz.
import {backend,cleanEnv,pgBin,toolPath} from './backup-local.mjs';
import {randomBytes} from 'node:crypto';
import {openSync,closeSync,readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createServer} from 'node:net';
import {join,dirname,delimiter,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';
import * as fs from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';

export function config(port,restore=false,windows=process.platform==='win32'){
 if(!Number.isInteger(port)||port<1024||port>65535)throw Error('PORT');
 const copy=windows?'copy /b /y':'cp';
 const slash=windows?'\\\\':'/';
 const wal='..'+slash+'wal'+slash+'%f';
 const settings=["listen_addresses = '127.0.0.1'","unix_socket_directories = ''",'port = '+port,"wal_level = replica","max_wal_senders = 5","shared_buffers = '32MB'"];
 if(restore)settings.push('archive_mode = off',"archive_command = ''","restore_command = '"+copy+' "'+wal+'" "%p"'+ "'","recovery_target_name = 'admasol_before_delete'","recovery_target_action = 'promote'");
 else settings.push('archive_mode = on',"archive_command = '"+copy+' "%p" "'+wal+'"'+ "'");
 return '\n'+settings.join('\n')+'\n';
}
async function port(){
 const server=createServer();
 await new Promise((ok,fail)=>server.once('error',fail).listen(0,'127.0.0.1',ok));
 const p=server.address().port;await new Promise(ok=>server.close(ok));return p;
}
export function labMessage(value,hidden=[]){
 let text=String(value||'');
 for(const item of hidden.filter(Boolean)){
  text=text.split(item).join('[gizli]').split(item.replaceAll('\\','/')).join('[gizli]');
 }
 return text.replace(/postgres(?:ql)?:\/\/\S+/gi,'[bağlantı]')
  .replace(/(password|pgpassword|secret|token)\s*[:=]\s*[^\r\n]+/gi,'[gizli]')
  .replace(/\b[a-f0-9]{48,}\b/gi,'[gizli]')
  .replace(/[\x00-\x09\x0b-\x1f]/g,' ').trim().split('\n').slice(-8).join('\n').slice(-1400);
}
async function lab(){
 if(!backend)throw Error();
 const {vault}=await import(pathToFileURL(join(backend,'src/modules/backups/index.js')));
 const bin=pgBin(),env=cleanEnv();
 if(bin)env.PATH=bin+delimiter+(env.PATH||'');
 for(const key of ['USERNAME','USERDOMAIN','HOMEDRIVE','HOMEPATH','ProgramData','ALLUSERSPROFILE','PUBLIC'])
  if(process.env[key])env[key]=process.env[key];
 env.LC_MESSAGES='C';
 const work=await fs.mkdtemp(join(tmpdir(),'admasol-pitr-'));
 const primary=join(work,'source'),copy=join(work,'recovered'),wal=join(work,'wal');
 let active=null,stage='Araçlar';
 const user='admasol_'+randomBytes(8).toString('hex'),pw=randomBytes(30).toString('hex');
 const safe=v=>labMessage(v,[pw,user,work,tmpdir(),process.env.USERPROFILE,backend]);
 const run=(cmd,args,timeout=120000)=>{
  // Windows'ta sunucu, pg_ctl çıktı kanallarını açık tutabilir.
  // Başlatma sırasında boru yerine ayrı bir günlük kullan. --version çıktısını koru.
  const launch=cmd==='pg_ctl'&&args.at(-1)==='start';
  const log=launch?join(work,'ctl-'+randomBytes(5).toString('hex')+'.log'):null;
  const fd=launch?openSync(log,'wx',0o600):null;
  let r;
  try{
   r=spawnSync(toolPath(bin,cmd),args,{cwd:work,env,encoding:'utf8',windowsHide:true,timeout,
    stdio:launch?['ignore',fd,fd]:['ignore','pipe','pipe']});
  }finally{if(fd!==null)closeSync(fd);}
  if(r.error||r.status!==0){
   const detail=safe(launch?readFileSync(log,'utf8'):r.stderr||r.stdout);
   throw Object.assign(Error(cmd),{detail,code:r.error?.code||r.signal||'exit '+r.status,command:cmd});
  }
  return (r.stdout||'').trim();
 };
 const start=async(dir,recover)=>{
  stage=(recover?'Kurtarma':'Geçici küme')+' / yerel port';
  env.PGPORT=String(await port());
  stage='postgresql.conf / deneme ayarları';
  await fs.appendFile(join(dir,'postgresql.conf'),config(+env.PGPORT,recover));
  stage=recover?'pg_ctl / geri dönüş':'pg_ctl / geçici sunucuyu başlatma';
  active=dir;
  run('pg_ctl',['-D',dir,'-l',join(work,recover?'recovered.log':'source.log'),'-w','-t','90','start']);
  stage=recover?'psql / kurtarma bağlantısı':'psql / geçici bağlantı';
  if(sql('SELECT 1')!=='1')throw Error('NOT_READY');
  console.log(recover?'Kurtarma sunucusu bağlantısı doğrulandı.':'Geçici PostgreSQL bağlantısı doğrulandı.');
 };
 const stop=()=>{run('pg_ctl',['-D',active,'-m','fast','-w','-t','90','stop']);active=null;};
 const sql=command=>run('psql',['-X','-w','-Atq','-v','ON_ERROR_STOP=1','-d','postgres','-c',command]);
 try{
  const tools=['pg_ctl','psql','pg_dump','pg_restore','createdb','initdb','pg_basebackup','pg_verifybackup'];
  const versions=tools.map(n=>Number(run(n,['--version']).match(/\b(\d+)\./)?.[1]));
  if(!versions.every(v=>v>=14&&v===versions[0]))throw Error();
  const free=await fs.statfs(work);
  if(free.bavail*free.bsize<2**30)throw Error();
  stage='Geçici dizin ve deneme anahtarı';
  const pass=join(work,'bootstrap');
  await fs.writeFile(pass,pw+'\n',{mode:0o600});
  await fs.mkdir(wal);
  stage='initdb / deneme veritabanını hazırlama';
  try{
   run('initdb',['-D','source','-U',user,'--encoding=UTF8','--locale=C','--auth=scram-sha-256','--pwfile=bootstrap']);
  }finally{await fs.rm(pass,{force:true});}

  Object.assign(env,{PGUSER:user,PGPASSWORD:pw,PGHOST:'127.0.0.1',PGDATABASE:'postgres',PGSSLMODE:'disable',PGCONNECT_TIMEOUT:'5'});
  await start(primary,false);
  const url='postgres://'+user+':'+pw+'@127.0.0.1:'+env.PGPORT+'/postgres';
  stage='psql / örnek kayıt';
  sql('CREATE TABLE demo(id int primary key, quantity int); INSERT INTO demo VALUES (1,40)');
  stage='Şifreli arşiv ve belge';
  const dirs={DATABASE_URL:url,RESTORE_LOCAL_URL:url,BACKUP_KEY_FILE:join(work,'demo.key')};
  for(const k of ['BACKUP_DIR','BACKUP_DOCUMENT_DIR','BACKUP_MIRROR_DIR','RESTORE_DOCUMENT_DIR']){
   dirs[k]=join(work,k);await fs.mkdir(dirs[k]);
  }
  await fs.writeFile(dirs.BACKUP_KEY_FILE,randomBytes(32).toString('hex'),{mode:0o600});
  await fs.writeFile(join(dirs.BACKUP_DOCUMENT_DIR,'revision.txt'),'B');
  process.env.PATH=env.PATH;process.env.DB_SSL='false';
  const vault1=await vault(dirs),name=await vault1.create('lab');
  const vault2=await vault({...dirs,BACKUP_DIR:dirs.BACKUP_MIRROR_DIR,BACKUP_MIRROR_DIR:''});
  const db=await vault2.restore(name);
  if(run('psql',['-X','-w','-Atq','-d',db,'-c','SELECT quantity FROM demo'])!=='40'||await fs.readFile(join(dirs.RESTORE_DOCUMENT_DIR,db,'documents','revision.txt'),'utf8')!=='B')throw Error();
  console.log('1/3 İkinci konumdan 40 adet ve belge B doğrulandı.');
  stage='Fiziksel temel yedek';
  run('pg_basebackup',['-w','-D',copy,'-X','stream','-c','fast']);
  run('pg_verifybackup',[copy]);
  console.log('2/3 Fiziksel temel yedek doğrulandı.');
  stage='WAL arşivi';
  sql('UPDATE demo SET quantity=28');
  const seg=sql("SELECT pg_walfile_name(pg_create_restore_point('admasol_before_delete'))");
  if(!/^[A-F0-9]{24}$/.test(seg))throw Error();
  sql('DELETE FROM demo');
  if(sql('SELECT count(*) FROM demo')!=='0')throw Error();
  sql('SELECT pg_switch_wal()');
  for(let i=0; ;i++){
   if(await fs.stat(join(primary,'pg_wal','archive_status',seg+'.done')).then(()=>true).catch(()=>false))break;
   if(i>=60)throw Error();
   await delay(1000);
  }
  stop();
  stage='Kurtarma noktasına dönüş';
  await fs.writeFile(join(copy,'recovery.signal'),'');
  await start(copy,true);
  for(let i=0;sql('SELECT pg_is_in_recovery()')!=='f';i++){if(i>=60)throw Error();await delay(500);}
  if(sql('SELECT quantity FROM demo')!=='28')throw Error();
  console.log('3/3 Silme öncesine dönüldü. 28 adet doğrulandı. Yalnız deneme kümesi sınandı.');
 }catch(e){
  console.error('Prova durdu |',stage,'|',e.command||e.syscall||'kontrol',e.code||'');
  if(e.detail)console.error(e.detail);
  if(active){
   const log=await fs.readFile(join(work,active===primary?'source.log':'recovered.log'),'utf8').catch(()=>'');
   const errors=log.split('\n').filter(line=>/FATAL|PANIC|ERROR|permission denied|could not|failed/i.test(line)).join('\n');
   if(errors||e.command==='pg_ctl')console.error(safe(errors||log));
  }
  process.exitCode=1;
 }
 finally{
  if(active)try{stop();}catch{console.error('Geçici kümenin durduğu doğrulanamadı. Geçici dizin korundu:',work);process.exitCode=1;}
  if(!active)await fs.rm(work,{recursive:true,force:true,maxRetries:5});
 }
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv[2]!=='--demo'){console.log('Yalnız sentetik prova için --demo gerekir.');process.exitCode=1;}
 else await lab().catch(()=>{console.error('Prova başlatılamadı. Backend ve PostgreSQL kurulumunu denetleyin.');process.exitCode=1;});
}
