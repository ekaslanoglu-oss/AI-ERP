// Ham SQL sonuç tipi.
import { QueryTypes } from 'sequelize';
// İstemciye gösterilebilir hata.
import { HttpError } from '../../core/http-error.js';
// Ortak komut çatısı.
import { runCommand,updated } from '../../core/command.js';
// Girdi doğrulayıcıları.
import { bad,plainBody,versionValue,recordId,bodyId } from '../../core/validation.js';
// Etkin transaction denetimi.
import { requireTransaction } from '../../core/transaction.js';
// Audit yazıcı.
import { appendAudit } from '../../core/audit/append.js';
// Çizelge verisi.
import { loadSchedule } from './machine-board.js';
// --- Kurallar (K-108) ---
export const MAX_SLOTS=500;
// Tezgâh sırası: sürüm (ilk kayıtta null) ve sıralı adım kimlikleri (boş liste: elle sıra kaldırılır, adımlar otomatik sıraya döner).
export function sequenceInput(body) {
 plainBody(body,['version','operation_ids']);
 const version=body.version===null?null:versionValue(body.version);
 if(!Array.isArray(body.operation_ids) || body.operation_ids.length>MAX_SLOTS) throw bad('INVALID_SCHEDULE_OPERATIONS');
 const ids=body.operation_ids.map(id=>bodyId(id,'INVALID_SCHEDULE_OPERATIONS'));
 if(new Set(ids).size!==ids.length) throw bad('DUPLICATE_OPERATION');
 return {version,operationIds:ids};
}
// Adım bu tezgâha konabilir mi: grubu seçiliyse aynı gruptaki tezgâh, yalnız tezgâh seçiliyse o tezgâh.
export const compatible=(op,machine)=>op.machine_group_id?op.machine_group_id===machine.machine_group_id:op.machine_id===machine.id;
// Planlama servisi.
export function createPlanning(db,{inputs,clock=()=>new Date()}) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const transaction=work=>db.transaction(work);
 const label=op=>`${op.work_order_number} / ${op.step_no}`;
 return Object.freeze({
  // Çizelge: tezgâhlar, sıralar, bakım engelleri, tezgâhı atanamayan adımlar ve iş emri termin riski.
  schedule:()=>transaction(t=>loadSchedule(db,t,inputs,clock())),
  // Atölye tableti için (çağıranın transaction'ında): adım → planlanan tezgâh, sıra ve başlangıç.
  async positions(t) {
   const schedule=await loadSchedule(db,t,inputs,clock()), map=new Map();
   for(const m of schedule.machines) for(const item of m.items) map.set(item.operation_id,{machine_code:m.code,position:item.position,start:item.start,pinned:item.pinned});
   return map;
  },
  // Tezgâh sırasını kaydet: listedeki adımlar bu tezgâha bu sırayla yerleşir (başka tezgâhın sırasındaysa oradan alınır).
  async saveSequence(context,machineIdRaw,body) {
   const machineId=recordId(machineIdRaw), input=sequenceInput(body);
   return runCommand(transaction,context,{name:'production.schedule.save',parts:{machineId,body:input},conflicts:{machine_schedules_machine_unique:'VERSION_CONFLICT'}},async t=>{
    const [machine]=await write(`SELECT id::text AS id,code,active,kind,machine_group_id::text AS machine_group_id FROM system.machines WHERE id=CAST(:id AS bigint) FOR SHARE`,{id:machineId},t);
    if(!machine) throw new HttpError(404,'NOT_FOUND');
    if(!machine.active || machine.kind!=='machine') throw new HttpError(409,'MACHINE_INACTIVE');
    // Adımlar: var mı, üretimde mi, planlı mı, içeride mi, bu tezgâha uygun mu. Adım satırları FOR SHARE (plan değişikliğiyle sıralanır).
    const ops=input.operationIds.length?await write(`SELECT op.id::text AS id,op.status,op.execution,op.step_no,op.machine_id::text AS machine_id,
      op.machine_group_id::text AS machine_group_id,w.status AS work_order_status,w.number AS work_order_number
     FROM production.work_order_operations op JOIN production.work_orders w ON w.id=op.work_order_id
     WHERE op.id IN (:ids) FOR SHARE OF op`,{ids:input.operationIds},t):[];
    const byId=new Map(ops.map(op=>[op.id,op]));
    for(const id of input.operationIds) {
     const op=byId.get(id);
     if(!op) throw new HttpError(422,'INVALID_SCHEDULE_OPERATIONS');
     if(op.work_order_status!=='released' || op.status!=='planned' || op.execution!=='in_house') throw new HttpError(409,'OPERATION_NOT_SCHEDULABLE');
     if(!compatible(op,machine)) throw new HttpError(409,'MACHINE_NOT_COMPATIBLE');
    }
    // Etkilenen sıralar (bu tezgâh + adımları başka sırada olan tezgâhlar) kimlik sırasıyla kilitlenir.
    const others=input.operationIds.length?await query(`SELECT DISTINCT sl.schedule_id::text AS id FROM production.schedule_slots sl JOIN production.machine_schedules ms ON ms.id=sl.schedule_id
     WHERE sl.operation_id IN (:ids) AND ms.machine_id<>CAST(:machineId AS bigint)`,{ids:input.operationIds,machineId},t):[];
    const locked=await write(`SELECT id::text AS id,machine_id::text AS machine_id,version FROM production.machine_schedules
     WHERE machine_id=CAST(:machineId AS bigint) OR id IN (:others) ORDER BY id FOR UPDATE`,{machineId,others:others.length?others.map(o=>o.id):['0']},t);
    let own=locked.find(s=>s.machine_id===machineId)??null;
    if((own?.version??null)!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    const before=own?await query(`SELECT w.number AS work_order_number,op.step_no FROM production.schedule_slots sl JOIN production.work_order_operations op ON op.id=sl.operation_id
     JOIN production.work_orders w ON w.id=op.work_order_id WHERE sl.schedule_id=CAST(:id AS bigint) ORDER BY sl.position`,{id:own.id},t):[];
    // Başka sıradan alınan adımlar: oradan silinir, o sıranın sürümü artar (açık ekran yeniden okur).
    const lockedIds=new Set(locked.map(s=>s.id));
    if(others.some(o=>!lockedIds.has(o.id))) throw new HttpError(409,'VERSION_CONFLICT');
    const moved=input.operationIds.length?await write(`DELETE FROM production.schedule_slots sl USING production.machine_schedules ms
     WHERE ms.id=sl.schedule_id AND ms.machine_id<>CAST(:machineId AS bigint) AND sl.operation_id IN (:ids) RETURNING sl.schedule_id::text AS schedule_id`,{ids:input.operationIds,machineId},t):[];
    for(const id of new Set(moved.map(m=>m.schedule_id))) await write(`UPDATE production.machine_schedules SET version=version+1,updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:id AS bigint) RETURNING id`,{id,actorId:context.actor.id},t);
    if(!own) [own]=await write(`INSERT INTO production.machine_schedules(created_by,updated_by,machine_id) VALUES(:actorId,:actorId,CAST(:machineId AS bigint))
     RETURNING id::text AS id,machine_id::text AS machine_id,version`,{actorId:context.actor.id,machineId},t);
    else {
     await write('DELETE FROM production.schedule_slots WHERE schedule_id=CAST(:id AS bigint) RETURNING id',{id:own.id},t);
     own=updated((await write(`UPDATE production.machine_schedules SET version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) AND version=:version
      RETURNING id::text AS id,machine_id::text AS machine_id,version`,{id:own.id,version:own.version,actorId:context.actor.id},t))[0]);
    }
    for(const [index,id] of input.operationIds.entries()) await write(`INSERT INTO production.schedule_slots(created_by,schedule_id,operation_id,position)
     VALUES(:actorId,CAST(:scheduleId AS bigint),CAST(:id AS bigint),:position) RETURNING id`,{actorId:context.actor.id,scheduleId:own.id,id,position:index+1},t);
    await appendAudit(t,{action:'production.schedule.saved',entityType:'production.machine_schedules',entityId:own.id,actorId:context.actor.id,requestId:context.requestId,
     before:{machine:machine.code,sequence:before.map(label)},after:{machine:machine.code,sequence:input.operationIds.map(id=>label(byId.get(id))),moved_from_other_machines:moved.length}});
    return {status:200,body:{machine_id:machineId,version:own.version}};
   });
  },
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: production modülü / planlama (Adım 25, K-108). GET /production/schedule: tezgâh çizelgesi (takvim, bakım / arıza engelleri, elle + otomatik sıra,
 * termin riski). POST /production/schedule/machines/:id/actions/save: tezgâh sırasını elle kaydetme (sürüm kilidi tezgâh başına; adım başka tezgâhın
 * sırasındaysa oradan alınır ve o sıranın sürümü artar). Sıra yalnız planlamadır: atölye tableti sırayı gösterir, başlatmayı engellemez.
 */
