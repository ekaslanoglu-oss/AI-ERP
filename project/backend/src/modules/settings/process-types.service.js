// Ortak biçim yardımcıları (core/format.js).
import { iso } from '../../core/format.js';
// İstemciye gösterilebilir hata.
import { HttpError } from '../../core/http-error.js';
// Ortak komut çatısı.
import { runCommand,found } from '../../core/command.js';
// Kimlik doğrulaması.
import { recordId,plainBody,versionValue,foreignKeyViolation } from '../../core/validation.js';
// Audit yazıcı.
import { appendAudit } from '../../core/audit/append.js';
// Girdi şemaları.
import { processTypeCreateInput,processTypeUpdateInput } from './process-types.schemas.js';
// Tekillik ihlali → kod.
const CONFLICTS=Object.freeze({process_types_name_unique:'DUPLICATE_NAME'});
export const presentProcessType=row=>({id:String(row.id),name:row.name,default_stage:row.default_stage,active:row.active===true,version:row.version,
 created_at:iso(row.created_at),updated_at:iso(row.updated_at)});
// Dış proses türü servisi.
export function createProcessTypesService(repository) {
 const audit=(transaction,context,entry)=>appendAudit(transaction,{...entry,actorId:context.actor.id,requestId:context.requestId});
 return {
  // Bütün türler (pasifler dahil).
  async list() {
   return {items:(await repository.transaction(t=>repository.list(t))).map(presentProcessType)};
  },
  // Yeni tür.
  async create(context,body) {
   const input=processTypeCreateInput(body);
   return runCommand(repository.transaction,context,{name:'settings.process-types.create',parts:{body:input},conflicts:CONFLICTS},async transaction=>{
    const id=await repository.insert(input,context.actor.id,transaction);
    await audit(transaction,context,{action:'settings.process-type.created',entityType:'external.process_types',entityId:id,after:input});
    return {status:201,body:{item:presentProcessType(await repository.get(id,transaction))}};
   });
  },
  // Ad, aşama veya etkinlik değişikliği.
  async update(context,id,body) {
   const targetId=recordId(id), input=processTypeUpdateInput(body);
   return runCommand(repository.transaction,context,{name:'settings.process-types.update',parts:{id:targetId,body:input},conflicts:CONFLICTS},async transaction=>{
    const current=found(await repository.get(targetId,transaction,{lock:true}));
    if(current.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    const before={},after={};
    for(const key of ['name','default_stage','active']) if(current[key]!==input[key]){before[key]=current[key];after[key]=input[key];}
    if(!Object.keys(after).length) return {status:200,body:{item:presentProcessType(current)}};
    if(!await repository.update(targetId,input.version,input,context.actor.id,transaction)) throw new HttpError(409,'VERSION_CONFLICT');
    await audit(transaction,context,{action:'settings.process-type.updated',entityType:'external.process_types',entityId:targetId,before,after});
    return {status:200,body:{item:presentProcessType(await repository.get(targetId,transaction))}};
   });
  },
  // Silme (K-056): yalnız hiç kullanılmamış tür; kullanılmışsa 409 DEFINITION_IN_USE (pasife alınmalı).
  async remove(context,id,body) {
   const targetId=recordId(id);
   plainBody(body,['version']);
   const version=versionValue(body.version);
   return runCommand(repository.transaction,context,{name:'settings.process-types.delete',parts:{id:targetId,version}},async transaction=>{
    const current=found(await repository.get(targetId,transaction,{lock:true}));
    if(current.version!==version) throw new HttpError(409,'VERSION_CONFLICT');
    try {await repository.remove(targetId,transaction);}
    catch(error){if(foreignKeyViolation(error)) throw new HttpError(409,'DEFINITION_IN_USE');throw error;}
    await audit(transaction,context,{action:'settings.process-type.deleted',entityType:'external.process_types',entityId:targetId,
     before:{name:current.name,default_stage:current.default_stage,active:current.active}});
    return {status:200,body:{deleted:true,id:targetId}};
   });
  },
 };
}
// Diğer modüller (sales) için salt okuma: çağıranın transaction'ında etkin türler ve kimliğe göre kayıtlar.
export const createProcessTypeReader=repository=>Object.freeze({
 listActive:transaction=>repository.list(transaction,{activeOnly:true}),
 getMany:(ids,transaction)=>repository.getMany(ids,transaction),
});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: settings modülü / dış proses türü servisi (Adım 09). Liste, ekleme, güncelleme (pasife alma dahil); her komut
 * Idempotency-Key, iyimser kilit ve audit'lidir. Aynı ad (büyük/küçük harf duyarsız) aynı aşamada ikinci kez 409 DUPLICATE_NAME; farklı aşamada ayrı kayıt olabilir (K-059).
 * Sipariş kalemleri türü kimlikle bağlar; pasif tür yeni kaleme seçilemez ama mevcut kayıtlarda görünür.
 */
