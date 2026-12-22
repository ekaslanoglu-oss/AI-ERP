// Explicit optional bridge into the existing .erp workflow. No live .erp vault
// or active pointer is touched; the candidate is a new export from paused PITR.
import * as fs from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {directory,privateKey,overlap,fail,regular} from './storage.mjs';
import {project,binary} from './config.mjs';
export async function candidateExporter(c,{keyFile,docDir,confirm,livePaths=[]}){
 if(confirm!=='PITR_ADAY_BELGE_SORUMLULUGU_ONAY')fail('PITR_CANDIDATE_CONFIRM');
 await privateKey(keyFile);
 const docs=docDir?await directory(docDir):null;
 if(docs){
  for(const p of [c.primary,c.mirror,c.scratch,c.sourceDataDir,c.keyFile,c.file,project,keyFile,...livePaths.filter(Boolean)]){let real=resolve(p);try{real=await fs.realpath(p);}catch(e){if(e.code!=='ENOENT')throw e;}if(overlap(resolve(p),docs)||overlap(real,docs))fail('PITR_CANDIDATE_DOCUMENT_PATH');}
 }
 return async ({work,env,target,base})=>{
  if(base.documentsConfigured!==Boolean(docs))fail('PITR_CANDIDATE_DOCUMENTS_REQUIRED');
  const {vault,tool}=await import('../src/modules/backups/service.js');
  const root=join(work,'candidate-pending');await fs.mkdir(root,{mode:0o700});
  const url=new URL('postgres://127.0.0.1:'+env.PGPORT+'/'+env.PGDATABASE);url.username=env.PGUSER;url.password=env.PGPASSWORD;
  const v=await vault({BACKUP_DIR:root,BACKUP_KEY_FILE:keyFile,BACKUP_DOCUMENT_DIR:docs||'',DATABASE_URL:url.href,MAIL_ENABLED:'false'},async(cmd,args,_env,streams)=>{
   if(cmd!=='pg_dump')fail('PITR_CANDIDATE_TOOL');await regular(binary(c,cmd));return tool(binary(c,cmd),args,env,streams);
  });
  const name=await v.create('pitr','release',randomUUID(),{pointInTime:{targetAt:target,documents:docs?'operator-confirmed':'not-configured'}});
  const verified=await v.verify('pitr',name);
  if(verified.metadata?.pointInTime?.targetAt!==target||Boolean(verified.documents)!==Boolean(docs))fail('PITR_CANDIDATE_VERIFY');
  return {name,documents:verified.documents,documentTimeOperatorConfirmed:Boolean(docs)};
 };
}
