import {api} from '../../lib/api.js';
const key='admasol_managed_intent_v1';
let memory=null;
export const managedEvent='admasol-managed-status';
export function getManagedIntent(){
 try{const value=JSON.parse(sessionStorage.getItem(key)||'null');if(value&&typeof value.id==='string'&&Number.isFinite(value.at))return value;}catch{}
 return memory;
}
export function clearManagedIntent(){memory=null;try{sessionStorage.removeItem(key);}catch{}}
function save(intent){memory=intent;try{sessionStorage.setItem(key,JSON.stringify(intent));}catch{}}
const notify=()=>window.dispatchEvent(new Event(managedEvent));
export async function submitManaged(path,body){
 // Do not persist password, ticket, actor, job or database name in browser storage.
 const intent={id:crypto.randomUUID(),at:Date.now()};
 save(intent);
 try{
  const r=await api(path,{method:'POST',body:{...body,operationId:intent.id},noRetry:true});
  if(r?.accepted!==true||r.id!==intent.id){notify();return {uncertain:true};}
  notify();return r;
 }catch(e){
  // Explicit validation/auth/rejection: no operation was accepted. Other
  // failures may be a lost response after acceptance; poll, never resubmit.
  if([400,401,403,404,409,422,429].includes(e.status)||e.code==='MANAGED_DISABLED'){clearManagedIntent();throw e;}
  notify();return {uncertain:true};
 }
}
