// Personel yetkinlikleri (K-117; PDF Bölüm 4, users "skills"): personel × tezgâh grubu, seviye (eğitimde / yetkin / eğitmen), geçerlilik tarihi.
// Atölyeyi durdurmaz: tablet personel listesinde yetkinlikler döner, ekran eksik / süresi geçmiş yetkinliği uyarı olarak gösterir.
// Liste süre takibi yapar (durum: geçerli / süresi yaklaşıyor (sistem ayarı: skill_due_days) / süresi geçti / geri alındı). Kayıt silinmez; geri alınır (gerekçeli).
import { QueryTypes } from 'sequelize';
import { iso } from '../../core/format.js';
import { HttpError } from '../../core/http-error.js';
import { runCommand,found } from '../../core/command.js';
import { bad,plainBody,versionValue,requiredText,recordId,bodyId,onlyQuery,paging,searchText,likePattern,uniqueViolation } from '../../core/validation.js';
import { requireTransaction } from '../../core/transaction.js';
import { appendAudit } from '../../core/audit/append.js';
import { settingSql } from '../../core/app-settings.js';
export const SKILL_LEVELS=Object.freeze(['training','qualified','trainer']);
export const SKILL_STATES=Object.freeze(['valid','expiring','expired','revoked']);
const DATE=/^\d{4}-\d{2}-\d{2}$/;
function dateOrNull(value) {
 if(value===undefined||value===null||value==='') return null;
 if(typeof value!=='string'||!DATE.test(value)) throw bad('INVALID_DATE');
 const date=new Date(value+'T00:00:00Z');
 if(Number.isNaN(date.getTime())||date.toISOString().slice(0,10)!==value) throw bad('INVALID_DATE');
 return value;
}
const notesValue=value=>value===undefined||value===null||(typeof value==='string'&&!value.trim())?null:requiredText(value,1000,'INVALID_NOTES',{multiline:true});
function levelValue(value) {if(!SKILL_LEVELS.includes(value)) throw bad('INVALID_LEVEL');return value;}
export function skillCreateInput(body) {
 plainBody(body,['staff_id','machine_group_id','level','valid_until','notes']);
 return {staffId:bodyId(body.staff_id,'INVALID_STAFF'),machineGroupId:bodyId(body.machine_group_id,'INVALID_MACHINE_GROUP'),level:levelValue(body.level),
  validUntil:dateOrNull(body.valid_until),notes:notesValue(body.notes)};
}
export function skillUpdateInput(body) {
 plainBody(body,['version','level','valid_until','notes']);
 return {version:versionValue(body.version),level:levelValue(body.level),validUntil:dateOrNull(body.valid_until),notes:notesValue(body.notes)};
}
export function skillRevokeInput(body) {
 plainBody(body,['version','reason']);
 if(typeof body.reason!=='string'||!body.reason.trim()) throw bad('REASON_REQUIRED');
 return {version:versionValue(body.version),reason:requiredText(body.reason,1000,'INVALID_REASON',{multiline:true})};
}
function listQuery(query={}) {
 onlyQuery(query,['staff_id','machine_group_id','state','q','limit','offset']);
 if(query.state!==undefined&&![...SKILL_STATES,'active','all'].includes(query.state)) throw bad('INVALID_FILTER');
 return {...paging(query),q:searchText(query.q),state:query.state??'active',staffId:query.staff_id===undefined?null:bodyId(query.staff_id,'INVALID_FILTER'),
  machineGroupId:query.machine_group_id===undefined?null:bodyId(query.machine_group_id,'INVALID_FILTER')};
}
// Durum İstanbul gününe göre SQL'de hesaplanır.
const TODAY=`(now() AT TIME ZONE 'Europe/Istanbul')::date`;
const STATE=`CASE WHEN k.revoked_at IS NOT NULL THEN 'revoked' WHEN k.valid_until IS NOT NULL AND k.valid_until<${TODAY} THEN 'expired'
 WHEN k.valid_until IS NOT NULL AND k.valid_until<=${TODAY}+${settingSql('skill_due_days')} THEN 'expiring' ELSE 'valid' END`;
const COLUMNS=`k.id::text AS id,k.level,to_char(k.valid_until,'YYYY-MM-DD') AS valid_until,k.notes,k.version,k.created_at,k.updated_at,uu.full_name AS updated_by_name,
 k.revoked_at,ru.full_name AS revoked_by_name,k.revoke_reason,${STATE} AS state,
 s.id::text AS staff_id,s.full_name AS staff_name,s.employee_no,s.active AS staff_active,j.name AS job_title_name,
 g.id::text AS machine_group_id,g.code AS machine_group_code,g.name AS machine_group_name,g.active AS machine_group_active`;
const FROM=`system.operator_skills k JOIN system.staff s ON s.id=k.staff_id JOIN system.job_titles j ON j.id=s.job_title_id JOIN system.machine_groups g ON g.id=k.machine_group_id
 LEFT JOIN system.users uu ON uu.id=k.updated_by LEFT JOIN system.users ru ON ru.id=k.revoked_by`;
export const presentSkill=row=>({id:row.id,level:row.level,valid_until:row.valid_until??null,state:row.state,notes:row.notes??null,version:row.version,
 staff:{id:row.staff_id,full_name:row.staff_name,employee_no:row.employee_no??null,job_title_name:row.job_title_name,active:row.staff_active===true},
 machine_group:{id:row.machine_group_id,code:row.machine_group_code,name:row.machine_group_name,active:row.machine_group_active===true},
 created_at:iso(row.created_at),updated_at:iso(row.updated_at),updated_by:row.updated_by_name??null,
 revoked_at:iso(row.revoked_at),revoked_by:row.revoked_by_name??null,revoke_reason:row.revoke_reason??null});
export function createSkills(db) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const audit=(t,context,entry)=>appendAudit(t,{...entry,entityType:'system.operator_skills',actorId:context.actor.id,requestId:context.requestId});
 const transaction=work=>db.transaction(work);
 const get=async(id,t)=>(await query(`SELECT ${COLUMNS} FROM ${FROM} WHERE k.id=CAST(:id AS bigint)`,{id},t))[0]??null;
 const lock=async(id,t)=>(await write(`SELECT id::text AS id,staff_id::text AS staff_id,machine_group_id::text AS machine_group_id,level,to_char(valid_until,'YYYY-MM-DD') AS valid_until,
  notes,version,revoked_at FROM system.operator_skills WHERE id=CAST(:id AS bigint) FOR UPDATE`,{id},t))[0]??null;
 const reply=row=>({status:200,body:{id:row.id,version:row.version}});
 return Object.freeze({
  async list(raw) {
   const filter=listQuery(raw),where=[],args={limit:filter.limit+1,offset:filter.offset};
   if(filter.staffId){where.push('k.staff_id=CAST(:staffId AS bigint)');args.staffId=filter.staffId;}
   if(filter.machineGroupId){where.push('k.machine_group_id=CAST(:groupId AS bigint)');args.groupId=filter.machineGroupId;}
   if(filter.q){where.push('(s.full_name ILIKE :q OR s.employee_no ILIKE :q OR g.code ILIKE :q OR g.name ILIKE :q)');args.q=likePattern(filter.q);}
   if(filter.state==='active') where.push('k.revoked_at IS NULL');
   else if(filter.state!=='all'){where.push(`${STATE}=:state`);args.state=filter.state;}
   const rows=await transaction(t=>query(`SELECT ${COLUMNS} FROM ${FROM} ${where.length?'WHERE '+where.join(' AND '):''}
    ORDER BY k.revoked_at IS NOT NULL,k.valid_until NULLS LAST,s.full_name,g.code,k.id LIMIT :limit OFFSET :offset`,args,t));
   return {items:rows.slice(0,filter.limit).map(presentSkill),limit:filter.limit,offset:filter.offset,has_more:rows.length>filter.limit};
  },
  async detail(id) {
   const value=recordId(id);
   return {item:presentSkill(found(await transaction(t=>get(value,t))))};
  },
  async create(context,body) {
   const input=skillCreateInput(body);
   return runCommand(transaction,context,{name:'users.skills.create',parts:{body:input},conflicts:{operator_skills_active_unique:'DUPLICATE_SKILL'}},async t=>{
    const [staff]=await write(`SELECT id,active FROM system.staff WHERE id=CAST(:id AS bigint) FOR SHARE`,{id:input.staffId},t);
    if(!staff||!staff.active) throw new HttpError(422,'INVALID_STAFF');
    const [group]=await write(`SELECT id,active FROM system.machine_groups WHERE id=CAST(:id AS bigint) FOR SHARE`,{id:input.machineGroupId},t);
    if(!group||!group.active) throw new HttpError(422,'INVALID_MACHINE_GROUP');
    let row;
    try {
     [row]=await write(`INSERT INTO system.operator_skills(created_by,updated_by,staff_id,machine_group_id,level,valid_until,notes) VALUES(:actorId,:actorId,
      CAST(:staffId AS bigint),CAST(:machineGroupId AS bigint),:level,CAST(:validUntil AS date),:notes) RETURNING id::text AS id,version`,{...input,actorId:context.actor.id},t);
    } catch(error) {if(uniqueViolation(error)==='operator_skills_active_unique') throw new HttpError(409,'DUPLICATE_SKILL');throw error;}
    await audit(t,context,{action:'users.skill.created',entityId:row.id,after:{staff_id:input.staffId,machine_group_id:input.machineGroupId,level:input.level,
     valid_until:input.validUntil,notes:input.notes}});
    return {...reply(row),status:201};
   });
  },
  async update(context,id,body) {
   const target=recordId(id),input=skillUpdateInput(body);
   return runCommand(transaction,context,{name:'users.skills.update',parts:{id:target,body:input}},async t=>{
    const current=found(await lock(target,t));
    if(current.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    if(current.revoked_at) throw new HttpError(409,'SKILL_REVOKED');
    const before={},after={};
    for(const [key,value] of [['level',input.level],['valid_until',input.validUntil],['notes',input.notes]]) if((current[key]??null)!==value){before[key]=current[key]??null;after[key]=value;}
    if(!Object.keys(after).length) return reply(current);
    const [row]=await write(`UPDATE system.operator_skills SET level=:level,valid_until=CAST(:validUntil AS date),notes=:notes,version=version+1,updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:id AS bigint) AND version=:version RETURNING id::text AS id,version`,{...input,id:target,actorId:context.actor.id},t);
    await audit(t,context,{action:'users.skill.updated',entityId:target,before,after});
    return reply(row);
   });
  },
  async revoke(context,id,body) {
   const target=recordId(id),input=skillRevokeInput(body);
   return runCommand(transaction,context,{name:'users.skills.revoke',parts:{id:target,body:input}},async t=>{
    const current=found(await lock(target,t));
    if(current.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    if(current.revoked_at) throw new HttpError(409,'SKILL_REVOKED');
    const [row]=await write(`UPDATE system.operator_skills SET revoked_at=now(),revoked_by=:actorId,revoke_reason=:reason,version=version+1,updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:id AS bigint) AND version=:version RETURNING id::text AS id,version`,{id:target,version:input.version,reason:input.reason,actorId:context.actor.id},t);
    await audit(t,context,{action:'users.skill.revoked',entityId:target,before:{level:current.level,valid_until:current.valid_until},after:{revoked:true},reason:input.reason});
    return reply(row);
   });
  },
  // Atölye: etkin personelin geri alınmamış yetkinlikleri (durum ile). Çağıranın transaction'ında.
  forStaff:(t,staffIds)=>staffIds.length?query(`SELECT k.staff_id::text AS staff_id,k.machine_group_id::text AS machine_group_id,k.level,
   to_char(k.valid_until,'YYYY-MM-DD') AS valid_until,${STATE} AS state FROM system.operator_skills k WHERE k.revoked_at IS NULL AND k.staff_id IN (:staffIds)`,{staffIds},t):Promise.resolve([]),
 });
}
