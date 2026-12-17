// Yalnız yalıtılmış bir yerel PostgreSQL örneği ve sentetik kayıtlar.
import 'dotenv/config';
import {mkdtemp,writeFile,mkdir,readFile,rm} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {vault,pgOptions,tool} from '../src/modules/backups/index.js';
let root;
try{
 if(process.env.BACKUP_DRILL_HOST!=='isolated'||process.env.DATABASE_URL)throw Error('ISOLATION');
 const source=new URL(process.env.RESTORE_LOCAL_URL);
 const env=pgOptions(source,true);
 const suffix=randomBytes(10).toString('hex'),db='erp_demo_'+suffix;
 root=await mkdtemp(join(tmpdir(),'admasol-smoke-'));
 const config={BACKUP_DIR:join(root,'primary'),BACKUP_KEY_FILE:join(root,'test.key'),
  BACKUP_DOCUMENT_DIR:join(root,'docs'),BACKUP_MIRROR_DIR:join(root,'mirror'),
  RESTORE_DOCUMENT_DIR:join(root,'result'),RESTORE_LOCAL_URL:source.href};
 for(const [name,value] of Object.entries(config))if(name.endsWith('_DIR'))await mkdir(value,{mode:0o700});
 await writeFile(config.BACKUP_KEY_FILE,randomBytes(32).toString('hex'),{mode:0o600});
 await writeFile(join(config.BACKUP_DOCUMENT_DIR,'demo.txt'),suffix);
 await tool('createdb',['--no-password','--template=template0','--maintenance-db=postgres',db],env);
 console.log('Test kaynağı',db);
 const sql=(name,command)=>tool('psql',['-X','--no-password','--set=ON_ERROR_STOP=1','--dbname='+name,'--command',command],env);
 await sql(db,"CREATE TABLE demo (id text primary key, quantity int); INSERT INTO demo VALUES ('"+suffix+"',40)");
 source.pathname='/'+db;
 config.DATABASE_URL=source.href;
 const v=await vault(config),file=await v.create('cli');
 const restored=await vault({...config,BACKUP_DIR:config.BACKUP_MIRROR_DIR,BACKUP_MIRROR_DIR:''});
 const target=await restored.restore(file);
 console.log('Test hedefi',target);
 await sql(target,"DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM demo WHERE id='"+suffix+"' AND quantity=40) THEN RAISE EXCEPTION 'record'; END IF; END $$;");
 if(await readFile(join(config.RESTORE_DOCUMENT_DIR,target,'documents','demo.txt'),'utf8')!==suffix)throw Error('FILE');
 console.log('İkinci kopyadan kayıt ve belge doğrulandı. İki test veritabanı inceleme için bırakıldı.');
}catch{console.error('Prova tamamlanamadı. Yalıtım, araçlar, bağlantı ve test yetkilerini denetleyin.');process.exitCode=1;}
finally{if(root)await rm(root,{recursive:true,force:true});}
