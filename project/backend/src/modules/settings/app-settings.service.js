import { QueryTypes } from 'sequelize';
import { iso } from '../../core/format.js';
import { HttpError } from '../../core/http-error.js';
import { runCommand } from '../../core/command.js';
import { bad,plainBody,versionValue } from '../../core/validation.js';
import { appendAudit } from '../../core/audit/append.js';
import { APP_SETTINGS } from '../../core/app-settings.js';
// {items:[{key,value,version}]}: yalnız değiştirilen ayarlar gönderilir. Kaydı olmayan ayarın sürümü 0'dır.
export function appSettingsInput(body) {
 plainBody(body,['items']);
 if(!Array.isArray(body.items)||!body.items.length||body.items.length>Object.keys(APP_SETTINGS).length) throw bad('INVALID_SETTINGS');
 const seen=new Set();
 return body.items.map(item=>{
  plainBody(item,['key','value','version']);
  if(typeof item.key!=='string'||!Object.hasOwn(APP_SETTINGS,item.key)||seen.has(item.key)) throw bad('INVALID_SETTINGS');
  seen.add(item.key);
  const {min,max}=APP_SETTINGS[item.key];
  if(!Number.isInteger(item.value)||item.value<min||item.value>max) throw bad('INVALID_SETTING_VALUE');
  return {key:item.key,value:item.value,version:versionValue(item.version)};
 // Satırlar hep aynı sırada kilitlenir (karşılıklı bekleme olmaz).
 }).sort((a,b)=>a.key<b.key?-1:1);
}
export function createAppSettingsService(db) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const transaction=work=>db.transaction(work);
 async function list(t) {
  const rows=await query(`SELECT s.key,(s.value #>> '{}')::int AS value,s.version,s.updated_at,u.full_name AS updated_by FROM core.settings s LEFT JOIN system.users u ON u.id=s.updated_by`,{},t);
  const byKey=new Map(rows.map(row=>[row.key,row]));
  return {items:Object.entries(APP_SETTINGS).map(([key,limits])=>{
   const row=byKey.get(key);
   return {key,value:row?.value??limits.default,...limits,version:row?.version??0,updated_at:iso(row?.updated_at??null),updated_by:row?.updated_by??null};
  })};
 }
 return Object.freeze({
  list:()=>transaction(list),
  async update(context,body) {
   const items=appSettingsInput(body);
   return runCommand(transaction,context,{name:'settings.settings.update',parts:{body:items},conflicts:{settings_key_unique:'VERSION_CONFLICT'}},async t=>{
    for(const item of items) {
     const [row]=await query(`SELECT id::text AS id,(value #>> '{}')::int AS value,version FROM core.settings WHERE key=:key FOR UPDATE`,{key:item.key},t);
     if((row?.version??0)!==item.version) throw new HttpError(409,'VERSION_CONFLICT');
     const before=row?.value??APP_SETTINGS[item.key].default;
     if(before===item.value) continue;
     const args={key:item.key,value:JSON.stringify(item.value),actorId:context.actor.id};
     // İlk kayıt sürüm 1 ile açılır: sürüm 0 "kayıt yok" demektir.
     if(row) await query(`UPDATE core.settings SET value=CAST(:value AS jsonb),version=version+1,updated_at=now(),updated_by=:actorId WHERE key=:key RETURNING id`,args,t);
     else await query(`INSERT INTO core.settings(created_by,updated_by,version,key,value) VALUES(:actorId,:actorId,1,:key,CAST(:value AS jsonb)) RETURNING id`,args,t);
     await appendAudit(t,{action:'settings.setting.updated',entityType:'core.settings',entityId:item.key,before:{value:before},after:{value:item.value},actorId:context.actor.id,requestId:context.requestId});
    }
    return {status:200,body:await list(t)};
   });
  },
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: settings modülü / sistem ayarları servisi (K-139). Ayar listesi ve sınırları core/app-settings.js'tedir. Her değişiklik ayrı audit kaydıdır.
 */
