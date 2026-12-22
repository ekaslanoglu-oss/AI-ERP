// REAL PostgreSQL 17 disposable test. Does not load .env, connect to a real ERP,
// modify a Windows service, or use existing database directories.
import * as fs from 'node:fs/promises';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {randomBytes} from 'node:crypto';
import {createServer} from 'node:net';
import {setTimeout as delay} from 'node:timers/promises';
import {pgBin} from './backup-local.mjs';
import {run,environment} from '../../tools/admasol-recovery/postgres.mjs';
import {postgres} from '../pitr/pg.mjs';
import {config,commandFor,installWrappers,binary} from '../pitr/config.mjs';
import {createBase,createMark,scan,recover,evidence,publicError} from '../pitr/operations.mjs';
import {directory} from '../pitr/storage.mjs';
import assert from 'node:assert/strict';

const opt=process.argv.slice(2);
if(opt.length>1||opt.length===1&&!opt[0].startsWith('--pg-bin=')){console.error('Use --pg-bin=<PostgreSQL 17 bin directory>');process.exit(1);}
const bin=opt[0]?.slice(9)||pgBin();
if(!bin){console.error('PG17 bin directory required. No database was contacted.');process.exit(1);}
async function port(){const s=createServer();await new Promise(ok=>s.listen(0,'127.0.0.1',ok));const p=s.address().port;await new Promise(ok=>s.close(ok));return p;}
const q=s=>"'"+s.replaceAll('\\','\\\\').replaceAll("'","''")+"'";
let work,sourceData,pg,started=false,passed=false;
try{
 const pgDir=await directory(resolve(bin));const basePg=postgres({pgBin:pgDir});await basePg.versions(['initdb','pg_ctl','pg_controldata','pg_basebackup','pg_verifybackup','psql']);
 work=await fs.mkdtemp(join(tmpdir(),'admasol-pitr-real-'));
 sourceData=join(work,'source');const keyFile=join(work,'key'),file=join(work,'pitr.json'),primary=join(work,'primary'),mirror=join(work,'mirror'),scratch=join(work,'scratch');
 for(const d of [primary,mirror,scratch])await fs.mkdir(d,{mode:0o700});
 await fs.writeFile(keyFile,randomBytes(32).toString('hex'),{flag:'wx',mode:0o600});
 const pw=randomBytes(24).toString('hex'),pwFile=join(work,'pw');
 await fs.writeFile(pwFile,pw+'\n',{flag:'wx',mode:0o600});
 try{await run(binary({pgBin:pgDir},'initdb'),['-D',sourceData,'-U','pitr_lab','--locale=C','--encoding=UTF8','--auth=scram-sha-256','--wal-segsize=1','--pwfile='+pwFile],{timeout:180000});}finally{await fs.rm(pwFile,{force:true});}
 const cluster=await basePg.identity(sourceData),sourcePort=await port();
 await fs.writeFile(file,JSON.stringify({version:1,systemIdentifier:cluster,sourcePort,segmentSize:1048576,clusterScopeAccepted:true,sourceDataDir:sourceData,primaryDir:primary,mirrorDir:mirror,scratchDir:scratch,keyFile,pgBin:pgDir}));
 const c=await config(file,{init:true,scratch:true,tools:true});await installWrappers(c);pg=postgres(c);
 await fs.appendFile(join(sourceData,'postgresql.conf'),"\nlisten_addresses='127.0.0.1'\nunix_socket_directories=''\nport="+sourcePort+"\narchive_mode=on\nwal_level=replica\narchive_command="+q(commandFor(c,'archive'))+"\narchive_timeout='30s'\nshared_buffers='32MB'\n");
 const env=environment({PGHOST:'127.0.0.1',PGHOSTADDR:'127.0.0.1',PGPORT:String(sourcePort),PGUSER:'pitr_lab',PGPASSWORD:pw,PGDATABASE:'postgres',PGSSLMODE:'disable',PGCONNECT_TIMEOUT:'5'});
 started=true;await pg.start(sourceData,join(work,'source.log'));
 // Exercise the same one-time installation and restricted role as a customer.
 await pg.sql(env,`CREATE ROLE pitr_lab_operator LOGIN REPLICATION NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD '${pw}';
 GRANT pg_read_all_settings, pg_read_all_stats TO pitr_lab_operator;
 GRANT EXECUTE ON FUNCTION pg_catalog.pg_control_system(), pg_catalog.pg_control_checkpoint(), pg_catalog.pg_create_restore_point(text), pg_catalog.pg_switch_wal() TO pitr_lab_operator;`);
 const setup=await fs.readFile(join(dirname(fileURLToPath(import.meta.url)),'pitr-heartbeat.sql'),'utf8');
 await assert.rejects(pg.sql(env,`\\set expected_cluster 0\n\\set operator_role pitr_lab_operator\n${setup}`));
 await pg.sql(env,`\\set expected_cluster ${cluster}\n\\set operator_role pitr_lab_operator\n${setup}`);
 await assert.rejects(pg.sql(env,`\\set expected_cluster ${cluster}\n\\set operator_role pitr_lab_operator\n${setup}`));
 const op={...env,PGUSER:'pitr_lab_operator'};
 await assert.rejects(pg.sql(op,"INSERT INTO admasol_pitr_internal.heartbeat VALUES (1,'test',clock_timestamp())"));
 await assert.rejects(pg.sql(op,'DELETE FROM admasol_pitr_internal.heartbeat'));
 await pg.sql(env,'CREATE DATABASE erp_pitr_lab');
 const app={...env,PGDATABASE:'erp_pitr_lab'};
 await pg.sql(app,`CREATE SCHEMA sales;
 CREATE TABLE sales.customers(code text PRIMARY KEY);
 CREATE TABLE sales.quotes(code text PRIMARY KEY);
 CREATE TABLE public."SequelizeMeta"(name varchar(255) PRIMARY KEY);
 INSERT INTO sales.customers VALUES ('BEFORE');
 INSERT INTO sales.quotes VALUES ('Q1');
 INSERT INTO public."SequelizeMeta" VALUES ('lab');`);
 const active={generation:0,database:'erp_pitr_lab',documentsConfigured:false},onStage=s=>console.log(s);
 const base=await createBase(c,pg,env,active,{onStage});
 await pg.sql(app,"INSERT INTO sales.customers VALUES ('AFTER_BASE')");
 await delay(100);
 const target=await pg.sql(app,`SELECT to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`);
 await delay(1200);
 await pg.sql(app,"DELETE FROM sales.customers WHERE code='AFTER_BASE'");
 assert.equal(await pg.sql(app,'SELECT count(*) FROM sales.customers'),'1');
 await delay(100);
 const mark=await createMark(c,pg,op,active,base,{onStage});
 const segments=await scan(c,base,mark);
 let restorePort=await port();while(restorePort===sourcePort)restorePort=await port();
 const result=await recover(c,pg,base,mark,{side:'mirror',target,port:restorePort,user:'pitr_lab',password:pw,onStage});
 assert.equal(result.report.counts.customers,2);assert.equal(result.report.counts.quotes,1);assert.equal(result.report.stopped,true);
 assert.equal(await pg.sql(app,'SELECT count(*) FROM sales.customers'),'1');
 await evidence(c,base,mark,segments,result.report);
 console.log('PASS: source still 1 customer; mirror PITR recovered 2 customers at target time; original source unchanged; isolated PostgreSQL stopped.');
 // Take a later target after the last user transaction and after the old
 // heartbeat, then write only the technical heartbeat. No customer writes.
 await delay(1100);
 const idleTarget=await pg.sql(app,`SELECT to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`);
 await delay(1100);
 const idleMark=await createMark(c,pg,op,active,base,{onStage});
 assert.equal(idleMark.timeBoundary,'committed-heartbeat-v1');
 assert.ok(idleTarget<idleMark.at);
 await scan(c,base,idleMark);
 assert.equal(await pg.sql(app,'SELECT count(*) FROM sales.customers'),'1');
 // Prove idle recovery without the source or first storage.
 await pg.stop(sourceData);started=false;
 await fs.rename(primary,primary+'-unavailable');
 const offline=await config(file,{roots:'mirror',scratch:true,tools:true});
 restorePort=await port();while(restorePort===sourcePort)restorePort=await port();
 const second=await recover(offline,pg,base,idleMark,{side:'mirror',target:idleTarget,port:restorePort,user:'pitr_lab',password:pw,onStage});
 assert.equal(second.report.counts.customers,1);assert.equal(second.report.counts.quotes,1);assert.equal(second.report.targetReached,true);assert.equal(second.report.stopped,true);
 console.log('PASS: no ERP transaction after idle target; committed technical heartbeat made time recovery possible. Original PostgreSQL stopped and primary archive unavailable; mirror-only recovery succeeded.');
 passed=true;
}catch(e){console.error('LAB FAILED:',publicError(e));process.exitCode=1;}
finally{
 if(started&&pg){try{if(!await pg.stop(sourceData))throw Error();started=false;}catch{console.error('LAB source stop could not be verified. Preserve private folder.');process.exitCode=1;}}
 if(work){
  if(passed&&!started)await fs.rm(work,{recursive:true,force:true});
  else console.error('Private LAB diagnostics retained:',work);
 }
}
