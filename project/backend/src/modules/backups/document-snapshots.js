import {config,checkOtherPaths} from '../../../pitr/config.mjs';
import {listDocumentPage,inspectDocumentSnapshot} from '../../../pitr/documents.mjs';
import {lock} from '../../../pitr/storage.mjs';
import {documentPage,verifiedDocument} from './document-access.js';
import {HttpError} from '../../core/http-error.js';
const summary=m=>({id:m.id,from:m.captureFrom,to:m.captureTo,files:m.files,bytes:m.bytes,generation:m.generation,exactPitrTimeProven:false});
const fail=()=>{throw new HttpError(503,'RECOVERY_DOCUMENT_UNAVAILABLE');};
export function createSnapshotAccess(env, {load=config,validate=checkOtherPaths,list=listDocumentPage,inspect=inspectDocumentSnapshot,lease=lock}={}){
 async function use(fn){
  if(env.PITR_ENABLED!=='true'||!env.PITR_CONFIG_FILE)fail();
  const c=await load(env.PITR_CONFIG_FILE,{scratch:true});
  await validate(c,env);
  return lease(c.primary,()=>fn(c));
 }
 return {
  list:(page=0)=>use(async c=>{const data=await list(c,page,25);return {...data,items:data.items.map(summary),scope:'local-paired',exactPitrTimeProven:false};}),
  history:(q,page=0)=>use(async c=>{
   if(typeof q!=='string'||!q.trim()||q.length>200)throw new HttpError(400,'INVALID_INPUT');
   const data=await list(c,page,3),items=[];
   for(const m of data.items){
    const result=await inspect(c,m.id,({files})=>documentPage(files,{q,limit:50}));
    items.push({snapshot:summary(m),total:result.total,items:result.items});
   }
   return {...data,items,scope:'local-paired',exactPitrTimeProven:false};
  }),
  browse:(id,query)=>use(c=>inspect(c,id,({files,snapshot})=>({...documentPage(files,query),snapshot:summary(snapshot)}))),
  file:(id,name,hash)=>use(c=>inspect(c,id,({files,root})=>verifiedDocument(root,files,name,hash)))
 };
}
