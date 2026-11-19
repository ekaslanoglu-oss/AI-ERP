// Ham SQL sonuç tipi.
import { QueryTypes } from 'sequelize';
// İstemciye gösterilebilir hata.
import { HttpError } from './http-error.js';
// Ortak komut çatısı.
import { runCommand,found } from './command.js';
// Girdi doğrulayıcıları.
import { plainBody,versionValue,booleanValue,recordId,bad,requiredText,optionalText,bodyId,foreignKeyViolation } from './validation.js';
// Etkin transaction denetimi.
import { requireTransaction } from './transaction.js';
// Audit yazıcı.
import { appendAudit } from './audit/append.js';
// Ortak HTTP yardımcıları (route bağlama).
import { asyncHandler,commandContext,sendCommand } from './http.js';
// Alan ayrıştırıcıları (tanım listelerinde ortak).
export const text=(max,code)=>({parse:value=>requiredText(value,max,code)});
export const optional=(max,code)=>({parse:value=>optionalText(value,max,code)});
export const choice=(list,code)=>({parse:value=>{if(!list.includes(value)) throw bad(code);return value;}});
export const flag=code=>({parse:value=>booleanValue(value,code)});
export const reference=code=>({cast:'bigint',parse:value=>value===undefined||value===null||value===''?null:bodyId(value,code)});
export const pattern=(regex,code,{upper=false,nullable=false}={})=>({parse:value=>{
 if(nullable && (value===undefined || value===null || (typeof value==='string' && !value.trim()))) return null;
 if(typeof value!=='string') throw bad(code);
 const result=upper?value.trim().toUpperCase():value.trim();
 if(!regex.test(result)) throw bad(code);
 return result;
}});
// Basit tanım listesi servisi: liste, ekle, güncelle (pasife alma dahil), sil (yalnız hiç kullanılmamış kayıt; K-056). Her değişiklik audit'li, sürüm kilitli, idempotent.
// removable(transaction, current): silmeden önce iş kuralı denetimi (ör. sistem kaydı silinmez).
// name: komut adı (idempotency kapsamı), action: audit eylem öneki (ör. settings.machine). fields: { alan: {parse, cast?} } — oluşturmada ve güncellemede tam belge. check(transaction, values, current): FK ve iş kuralı denetimi.
export function createDefinitionService(db,{name,action,table,entityType,select,from,order,fields,conflicts={},check=async()=>{},readOnlyFields=[],removable=async()=>{}}) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const keys=Object.keys(fields);
 const value=key=>fields[key].cast?`CAST(:${key} AS ${fields[key].cast})`:`:${key}`;
 const transaction=work=>db.transaction(work);
 const get=async(id,tx,{lock=false}={})=>{
  if(lock){requireTransaction(tx);await query(`SELECT id FROM ${table} WHERE id=CAST(:id AS bigint) FOR UPDATE`,{id},tx);}
  const [row]=await query(`SELECT ${select} FROM ${from} WHERE t.id=CAST(:id AS bigint)`,{id},tx);
  return row??null;
 };
 const audit=(tx,context,entry)=>appendAudit(tx,{...entry,entityType,actorId:context.actor.id,requestId:context.requestId});
 const parse=body=>Object.fromEntries(keys.map(key=>[key,fields[key].parse(body[key])]));
 const same=(a,b)=>String(a??'')===String(b??'');
 return Object.freeze({
  // Bütün kayıtlar (activeOnly: yalnız etkinler; seçim listeleri için).
  list:(tx,{activeOnly=false}={})=>query(`SELECT ${select} FROM ${from} ${activeOnly?'WHERE t.active':''} ORDER BY ${order}`,{},tx),
  get,
  async listItems() {return {items:await transaction(tx=>query(`SELECT ${select} FROM ${from} ORDER BY ${order}`,{},tx))};},
  async create(context,body) {
   plainBody(body,keys);
   const input=parse(body);
   return runCommand(transaction,context,{name:name+'.create',parts:{body:input},conflicts},async tx=>{
    await check(tx,input,null);
    const [row]=await query(`INSERT INTO ${table}(created_by,updated_by,${keys.join(',')}) VALUES(:actorId,:actorId,${keys.map(value).join(',')}) RETURNING id::text AS id`,
     {...input,actorId:context.actor.id},tx);
    await audit(tx,context,{action:action+'.created',entityId:row.id,after:input});
    return {status:201,body:{item:await get(row.id,tx)}};
   });
  },
  async update(context,id,body) {
   const targetId=recordId(id);
   plainBody(body,['version',...keys,'active']);
   const input={...parse(body),active:booleanValue(body.active,'INVALID_ACTIVE')}, version=versionValue(body.version);
   return runCommand(transaction,context,{name:name+'.update',parts:{id:targetId,body:{...input,version}},conflicts},async tx=>{
    const current=found(await get(targetId,tx,{lock:true}));
    if(current.version!==version) throw new HttpError(409,'VERSION_CONFLICT');
    for(const key of readOnlyFields) if(!same(current[key],input[key])) throw new HttpError(422,'READ_ONLY_FIELD');
    const before={},after={};
    for(const key of [...keys,'active']) if(!same(current[key],input[key])){before[key]=current[key]??null;after[key]=input[key];}
    if(!Object.keys(after).length) return {status:200,body:{item:current}};
    await check(tx,input,current);
    const sets=[...keys,'active'].map(key=>`${key}=${key==='active'?':active':value(key)}`).join(',');
    const [row]=await query(`UPDATE ${table} SET ${sets},version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) AND version=:version RETURNING version`,
     {...input,id:targetId,version,actorId:context.actor.id},tx);
    if(!row) throw new HttpError(409,'VERSION_CONFLICT');
    await audit(tx,context,{action:action+'.updated',entityId:targetId,before,after});
    return {status:200,body:{item:await get(targetId,tx)}};
   });
  },
  // Silme (K-056): yalnız hiçbir kayıtta kullanılmamış tanım. Kullanım, tabloya bağlı yabancı anahtarlarla (hepsi ON DELETE RESTRICT)
  // veritabanında denetlenir; kullanılmışsa 409 DEFINITION_IN_USE (pasife alınmalı). Silinen değerler audit'te kalır.
  async remove(context,id,body) {
   const targetId=recordId(id);
   plainBody(body,['version']);
   const version=versionValue(body.version);
   return runCommand(transaction,context,{name:name+'.delete',parts:{id:targetId,version}},async tx=>{
    const current=found(await get(targetId,tx,{lock:true}));
    if(current.version!==version) throw new HttpError(409,'VERSION_CONFLICT');
    await removable(tx,current);
    try {await query(`DELETE FROM ${table} WHERE id=CAST(:id AS bigint) RETURNING id`,{id:targetId},tx);}
    catch(error){if(foreignKeyViolation(error)) throw new HttpError(409,'DEFINITION_IN_USE');throw error;}
    await audit(tx,context,{action:action+'.deleted',entityId:targetId,before:Object.fromEntries([...keys,'active'].map(key=>[key,current[key]??null]))});
    return {status:200,body:{deleted:true,id:targetId}};
   });
  },
 });
}
// Bir tabloda kimliğin var ve etkin olduğunu denetler (FK alanları için).
export async function activeReference(transaction,table,id,code,{allowInactiveId=null}={}) {
 if(id===null || id===undefined) return null;
 const [row]=await transaction.sequelize.query(`SELECT id::text AS id,active FROM ${table} WHERE id=CAST(:id AS bigint)`,{replacements:{id},transaction,type:QueryTypes.SELECT});
 if(!row) throw new HttpError(422,code);
 if(!row.active && String(id)!==String(allowInactiveId??'')) throw new HttpError(422,code);
 return row;
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Çekirdek (core) / tanım listeleri (Adım 10). Tezgâh grubu, makine, işlem türü, görev ve personel gibi yönetilen listeler
 * aynı kalıpla çalışır: liste, ekle, tam belge güncelle (pasife alma active=false ile), sil. Yalnız hiç kullanılmamış kayıt silinir
 * (K-056); kullanılmış kayıt pasife alınır.
 * Her komut Idempotency-Key + tek transaction + audit + iyimser kilit (core/command.js). Tablo ve sütun adları kod içinden gelir
 * (kullanıcı girdisi değildir); değerler parametreli. Liste sahibi modül, kendi tablosu için bu servisi kurar ve kendi izniyle bağlar.
 */

// Tanım listesini bir router'a bağlar: GET liste (okuma izni), POST ekle, POST :id/actions/update ve POST :id/actions/delete (yazma izni).
// Komut bağlamı ve yanıtı ortak HTTP yardımcılarıyla (core/http.js).
export function mountDefinition(router,path,service,{read,update},{requirePermission}) {
 router.get(path,requirePermission(read),asyncHandler(async(_req,res)=>res.json(await service.listItems())));
 router.post(path,requirePermission(update),asyncHandler(async(req,res)=>sendCommand(res,await service.create(commandContext(req),req.body))));
 router.post(path+'/:id/actions/update',requirePermission(update),asyncHandler(async(req,res)=>sendCommand(res,await service.update(commandContext(req),req.params.id,req.body))));
 router.post(path+'/:id/actions/delete',requirePermission(update),asyncHandler(async(req,res)=>sendCommand(res,await service.remove(commandContext(req),req.params.id,req.body))));
}
