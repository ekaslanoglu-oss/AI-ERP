// Parça revizyonu, standart rota ve reçete (K-116; PDF Bölüm 4, üretim "part-revisions", "routings", "boms").
// Revizyon: taslak (draft) → yayında (released) → geçersiz (obsolete). Yayınlanan revizyon aynı parçanın diğer yayındaki revizyonlarını geçersiz kılar.
// Siparişte yazılan yeni revizyon (K-032) yine kendiliğinden ve yayında açılır; taslak / geçersiz revizyonla sipariş onaylanmaz (ensurePartRevision).
// Rota: revizyon başına tek standart işlem sırası; aynı revizyonun bir iş emrinin planından kopyalanır, iş emri hazırlığında şablon kaynağıdır (source=routing).
// Reçete: revizyon başına malzeme satırları (stok kartı + parça başı miktar); iş emrinde ihtiyaç = miktar × iş emri adedi, malzeme isteğine öneri.
import { QueryTypes } from 'sequelize';
import { iso,trimDecimal,units,unitsText } from '../../core/format.js';
import { HttpError } from '../../core/http-error.js';
import { runCommand,found } from '../../core/command.js';
import { bad,plainBody,versionValue,requiredText,optionalText,recordId,bodyId,onlyQuery,paging,searchText,likePattern } from '../../core/validation.js';
import { requireTransaction } from '../../core/transaction.js';
import { appendAudit } from '../../core/audit/append.js';
import { routingSnapshot } from './plan.service.js';
export const REVISION_STATUSES=Object.freeze(['draft','released','obsolete']);
export const MAX_BOM_LINES=100;
// --- Girdi şemaları ---
const notesValue=(value,max=1000)=>value===undefined||value===null||(typeof value==='string'&&!value.trim())?null:requiredText(value,max,'INVALID_NOTES',{multiline:true});
// Revizyon metni: boş = revizyonsuz (NULL). Sipariş kalemindeki resim revizyonuyla aynı sınır (30).
function revisionValue(value) {
 if(value===undefined||value===null||(typeof value==='string'&&!value.trim())) return null;
 return requiredText(value,30,'INVALID_REVISION');
}
const reasonValue=value=>{if(typeof value!=='string'||!value.trim()) throw bad('REASON_REQUIRED');return requiredText(value,1000,'INVALID_REASON',{multiline:true});};
// Parça başı miktar: pozitif, en çok 4 ondalık, 14 tam hane.
export function perPartValue(value,code='INVALID_QUANTITY') {
 const text=typeof value==='number'&&Number.isFinite(value)?String(value):value;
 if(typeof text!=='string'||!/^(?:0|[1-9][0-9]{0,13})(?:\.[0-9]{1,4})?$/.test(text.trim())||!/[1-9]/.test(text)) throw bad(code);
 return trimDecimal(text.trim());
}
export function revisionCreateInput(body) {
 plainBody(body,['part_id','revision','notes']);
 return {partId:bodyId(body.part_id,'INVALID_PART'),revision:revisionValue(body.revision),notes:notesValue(body.notes)};
}
export function revisionUpdateInput(body) {
 plainBody(body,['version','revision','notes']);
 return {version:versionValue(body.version),revision:revisionValue(body.revision),notes:notesValue(body.notes)};
}
export function revisionReleaseInput(body) {
 plainBody(body,['version']);
 return {version:versionValue(body.version)};
}
export function revisionObsoleteInput(body) {
 plainBody(body,['version','reason']);
 return {version:versionValue(body.version),reason:reasonValue(body.reason)};
}
export function routingInput(body,{update=false}={}) {
 plainBody(body,update?['version','work_order_id','notes']:['part_revision_id','work_order_id','notes']);
 return {...(update?{version:versionValue(body.version)}:{partRevisionId:bodyId(body.part_revision_id,'INVALID_PART_REVISION')}),
  workOrderId:bodyId(body.work_order_id,'INVALID_WORK_ORDER'),notes:notesValue(body.notes)};
}
function bomLineValue(item) {
 if(!item||typeof item!=='object'||Array.isArray(item)) throw bad('INVALID_BOM_LINE');
 plainBody(item,['item_id','quantity_per_part','notes']);
 return {itemId:bodyId(item.item_id,'INVALID_BOM_LINE'),quantityPerPart:perPartValue(item.quantity_per_part),notes:notesValue(item.notes,500)};
}
export function bomInput(body,{update=false}={}) {
 plainBody(body,update?['version','notes','lines']:['part_revision_id','notes','lines']);
 if(!Array.isArray(body.lines)||!body.lines.length||body.lines.length>MAX_BOM_LINES) throw bad('INVALID_BOM_LINES');
 const lines=body.lines.map(bomLineValue);
 if(new Set(lines.map(line=>line.itemId)).size!==lines.length) throw bad('DUPLICATE_BOM_ITEM');
 return {...(update?{version:versionValue(body.version)}:{partRevisionId:bodyId(body.part_revision_id,'INVALID_PART_REVISION')}),notes:notesValue(body.notes),lines};
}
function engineeringListQuery(query={}) {
 onlyQuery(query,['limit','offset','q','part_id','part_revision_id']);
 return {...paging(query),q:searchText(query.q),partId:query.part_id===undefined?null:bodyId(query.part_id,'INVALID_FILTER'),
  partRevisionId:query.part_revision_id===undefined?null:bodyId(query.part_revision_id,'INVALID_FILTER')};
}
// --- Sunum ---
const OWNER_COLUMNS=`x.id::text AS part_revision_id,x.revision,x.status AS revision_status,p.id::text AS part_id,p.part_no,p.name AS part_name,c.code AS customer_code`;
const OWNER_FROM=`JOIN production.part_revisions x ON x.id=e.part_revision_id JOIN production.parts p ON p.id=x.part_id JOIN sales.customers c ON c.id=p.customer_id
 LEFT JOIN system.users uu ON uu.id=e.updated_by`;
const owner=row=>({part_revision:{id:row.part_revision_id,revision:row.revision??null,status:row.revision_status},
 part:{id:row.part_id,part_no:row.part_no,name:row.part_name??null,customer_code:row.customer_code}});
export const presentRouting=(row,{full=true}={})=>({id:row.id,...owner(row),version:row.version,notes:row.notes??null,
 source_work_order:{id:row.source_work_order_id,number:row.source_work_order_number},step_count:row.step_count,
 updated_at:iso(row.updated_at),updated_by:row.updated_by_name??null,...(full?{operations:row.operations}:{})});
export const presentBom=(row,{full=true}={})=>({id:row.id,...owner(row),version:row.version,notes:row.notes??null,line_count:row.line_count,
 updated_at:iso(row.updated_at),updated_by:row.updated_by_name??null,
 ...(full?{lines:(row.lines??[]).map(line=>({id:String(line.id),line_no:line.line_no,item:{id:String(line.item_id),code:line.code,name:line.name,kind:line.kind,unit:line.unit??null,
  active:line.active===true},quantity_per_part:trimDecimal(String(line.quantity_per_part)),notes:line.notes??null}))}:{})});
// --- Servis ---
// staffNames gerekmez; iş emri adı ve parça bilgisi SQL'den gelir.
export function createEngineering(db) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const audit=(transaction,context,entry)=>appendAudit(transaction,{...entry,actorId:context.actor.id,requestId:context.requestId});
 const lockRevision=async(id,t)=>(await write(`SELECT x.id::text AS id,x.part_id::text AS part_id,x.revision,x.status,x.version,x.notes,p.active AS part_active
  FROM production.part_revisions x JOIN production.parts p ON p.id=x.part_id WHERE x.id=CAST(:id AS bigint) FOR UPDATE OF x`,{id},t))[0]??null;
 const lockPart=(id,t)=>write(`SELECT id::text AS id,active FROM production.parts WHERE id=CAST(:id AS bigint) FOR UPDATE`,{id},t).then(rows=>rows[0]??null);
 const reply=row=>({status:200,body:{id:row.id,status:row.status,version:row.version}});
 const touch=`version=version+1,updated_at=now(),updated_by=:actorId`;
 // Rota / reçete komutu için revizyon: var, geçersiz değil. Satırı paylaşımlı kilitler (eşzamanlı geçersiz kılmayla yarışmaz).
 async function usableRevision(id,t) {
  const [row]=await write(`SELECT x.id::text AS id,x.status FROM production.part_revisions x WHERE x.id=CAST(:id AS bigint) FOR SHARE`,{id},t);
  if(!row) throw new HttpError(422,'INVALID_PART_REVISION');
  if(row.status==='obsolete') throw new HttpError(422,'PART_REVISION_OBSOLETE');
  return row;
 }
 const ROUTING_COLUMNS=`e.id::text AS id,e.version,e.notes,e.updated_at,uu.full_name AS updated_by_name,e.source_work_order_id::text AS source_work_order_id,
  w.number AS source_work_order_number,jsonb_array_length(e.operations) AS step_count,${OWNER_COLUMNS}`;
 const ROUTING_FROM=`production.routings e JOIN production.work_orders w ON w.id=e.source_work_order_id ${OWNER_FROM}`;
 const BOM_COLUMNS=`e.id::text AS id,e.version,e.notes,e.updated_at,uu.full_name AS updated_by_name,(SELECT count(*)::int FROM production.bom_lines bl WHERE bl.bom_id=e.id) AS line_count,${OWNER_COLUMNS}`;
 const BOM_LINES=`COALESCE((SELECT json_agg(json_build_object('id',bl.id,'line_no',bl.line_no,'item_id',bl.item_id,'code',i.code,'name',i.name,'kind',i.kind,'unit',i.unit,'active',i.active,
  'quantity_per_part',bl.quantity_per_part,'notes',bl.notes) ORDER BY bl.line_no) FROM production.bom_lines bl JOIN stock.items i ON i.id=bl.item_id WHERE bl.bom_id=e.id),'[]'::json) AS lines`;
 const BOM_FROM=`production.boms e ${OWNER_FROM}`;
 // Liste süzgeci (rota ve reçete ortak).
 function ownerWhere(filter) {
  const where=[],args={limit:filter.limit+1,offset:filter.offset};
  if(filter.partId){where.push('p.id=CAST(:partId AS bigint)');args.partId=filter.partId;}
  if(filter.partRevisionId){where.push('x.id=CAST(:partRevisionId AS bigint)');args.partRevisionId=filter.partRevisionId;}
  if(filter.q){where.push('(p.part_no ILIKE :q OR p.name ILIKE :q OR c.code ILIKE :q OR x.revision ILIKE :q)');args.q=likePattern(filter.q);}
  return {sql:where.length?'WHERE '+where.join(' AND '):'',args};
 }
 const page=(rows,filter,map)=>({items:rows.slice(0,filter.limit).map(map),limit:filter.limit,offset:filter.offset,has_more:rows.length>filter.limit});
 // Kaynak iş emrinin işlem sırası: aynı revizyon, en az bir adım.
 async function sourceOperations(t,workOrderId,partRevisionId) {
  const [work]=await write(`SELECT id::text AS id,part_revision_id::text AS part_revision_id FROM production.work_orders WHERE id=CAST(:id AS bigint) FOR SHARE`,{id:workOrderId},t);
  if(!work) throw new HttpError(422,'INVALID_WORK_ORDER');
  if(work.part_revision_id!==partRevisionId) throw new HttpError(422,'ROUTING_SOURCE_MISMATCH');
  const rows=await operationRows(work.id,t);
  if(!rows.length) throw new HttpError(422,'ROUTING_SOURCE_EMPTY');
  return routingSnapshot(rows);
 }
 let operationRows=null;
 // Reçete malzemeleri: etkin, takım türünde olmayan stok kartları.
 async function checkItems(t,lines,known=new Set()) {
  const ids=lines.map(line=>line.itemId);
  const rows=await query(`SELECT i.id::text AS id,i.active,k.usage FROM stock.items i LEFT JOIN stock.item_kinds k ON k.key=i.kind WHERE i.id IN (:ids)`,{ids},t);
  const map=new Map(rows.map(row=>[row.id,row]));
  for(const id of ids){const row=map.get(id);
   if(!row||row.usage==='tool'||(!row.active&&!known.has(id))) throw new HttpError(422,'INVALID_BOM_ITEM');}
 }
 async function writeLines(t,bomId,lines,actorId) {
  await write(`DELETE FROM production.bom_lines WHERE bom_id=CAST(:bomId AS bigint) RETURNING id`,{bomId},t);
  for(const [index,line] of lines.entries())
   await write(`INSERT INTO production.bom_lines(created_by,updated_by,bom_id,line_no,item_id,quantity_per_part,notes) VALUES(:actorId,:actorId,CAST(:bomId AS bigint),:lineNo,
    CAST(:itemId AS bigint),CAST(:qty AS numeric),:notes) RETURNING id`,{actorId,bomId,lineNo:index+1,itemId:line.itemId,qty:line.quantityPerPart,notes:line.notes},t);
 }
 const bomRow=async(id,t)=>(await query(`SELECT ${BOM_COLUMNS},${BOM_LINES} FROM ${BOM_FROM} WHERE e.id=CAST(:id AS bigint)`,{id},t))[0]??null;
 const lineSummary=lines=>lines.map(line=>({item_id:line.itemId??String(line.item_id),quantity_per_part:line.quantityPerPart??trimDecimal(String(line.quantity_per_part)),notes:line.notes??null}));
 const service={
  // operations okuyucusu plan deposundan bağlanır (index.js).
  useOperations(fn){operationRows=fn;return service;},
  // --- Revizyonlar (okuma productionRows ile) ---
  async createRevision(context,body) {
   const input=revisionCreateInput(body);
   return runCommand(t=>db.transaction(t),context,{name:'production.part-revisions.create',parts:{body:input}},async t=>{
    const part=await lockPart(input.partId,t);
    if(!part) throw new HttpError(422,'INVALID_PART');
    if(!part.active) throw new HttpError(422,'PART_INACTIVE');
    const [exists]=await query(`SELECT id FROM production.part_revisions WHERE part_id=CAST(:partId AS bigint) AND revision IS NOT DISTINCT FROM CAST(:revision AS text)`,input,t);
    if(exists) throw new HttpError(409,'DUPLICATE_REVISION');
    const [row]=await write(`INSERT INTO production.part_revisions(created_by,updated_by,part_id,revision,status,notes) VALUES(:actorId,:actorId,CAST(:partId AS bigint),
     CAST(:revision AS text),'draft',:notes) RETURNING id::text AS id,status,version`,{...input,actorId:context.actor.id},t);
    await audit(t,context,{action:'production.part-revision.created',entityType:'production.part_revisions',entityId:row.id,
     after:{part_id:input.partId,revision:input.revision,status:'draft',notes:input.notes}});
    return {...reply(row),status:201};
   });
  },
  // Yalnız taslak: revizyon metni ve not.
  async updateRevision(context,id,body) {
   const target=recordId(id),input=revisionUpdateInput(body);
   return runCommand(t=>db.transaction(t),context,{name:'production.part-revisions.update',parts:{id:target,body:input}},async t=>{
    const current=found(await lockRevision(target,t));
    if(current.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    if(current.status!=='draft') throw new HttpError(409,'REVISION_NOT_DRAFT');
    const before={},after={};
    for(const [key,value] of [['revision',input.revision],['notes',input.notes]]) if((current[key]??null)!==value){before[key]=current[key]??null;after[key]=value;}
    if(!Object.keys(after).length) return reply(current);
    if('revision' in after){
     await lockPart(current.part_id,t);
     const [exists]=await query(`SELECT id FROM production.part_revisions WHERE part_id=CAST(:partId AS bigint) AND revision IS NOT DISTINCT FROM CAST(:revision AS text)
      AND id<>CAST(:id AS bigint)`,{partId:current.part_id,revision:input.revision,id:target},t);
     if(exists) throw new HttpError(409,'DUPLICATE_REVISION');
    }
    const [row]=await write(`UPDATE production.part_revisions SET revision=CAST(:revision AS text),notes=:notes,${touch} WHERE id=CAST(:id AS bigint) AND version=:version
     RETURNING id::text AS id,status,version`,{...input,id:target,actorId:context.actor.id},t);
    await audit(t,context,{action:'production.part-revision.updated',entityType:'production.part_revisions',entityId:target,before,after});
    return reply(row);
   });
  },
  // Taslak → yayında; aynı parçanın yayındaki diğer revizyonları geçersiz olur.
  async releaseRevision(context,id,body) {
   const target=recordId(id),input=revisionReleaseInput(body);
   return runCommand(t=>db.transaction(t),context,{name:'production.part-revisions.release',parts:{id:target,body:input}},async t=>{
    const peek=found((await query(`SELECT part_id::text AS part_id FROM production.part_revisions WHERE id=CAST(:id AS bigint)`,{id:target},t))[0]);
    const part=await lockPart(peek.part_id,t);
    const current=found(await lockRevision(target,t));
    if(current.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    if(current.status!=='draft') throw new HttpError(409,'REVISION_NOT_DRAFT');
    if(!part.active) throw new HttpError(422,'PART_INACTIVE');
    const label=current.revision??'Revizyonsuz';
    const replaced=await write(`UPDATE production.part_revisions SET status='obsolete',obsoleted_at=now(),obsoleted_by=:actorId,obsolete_reason=:reason,${touch}
     WHERE part_id=CAST(:partId AS bigint) AND status='released' AND id<>CAST(:id AS bigint) RETURNING id::text AS id,revision`,
     {partId:current.part_id,id:target,actorId:context.actor.id,reason:`${label} revizyonu yayınlandı.`},t);
    for(const old of replaced) await audit(t,context,{action:'production.part-revision.obsoleted',entityType:'production.part_revisions',entityId:old.id,
     before:{status:'released'},after:{status:'obsolete',replaced_by:target,revision:old.revision??null},reason:`${label} revizyonu yayınlandı.`});
    const [row]=await write(`UPDATE production.part_revisions SET status='released',released_at=now(),released_by=:actorId,${touch} WHERE id=CAST(:id AS bigint) AND version=:version
     RETURNING id::text AS id,status,version`,{id:target,version:input.version,actorId:context.actor.id},t);
    await audit(t,context,{action:'production.part-revision.released',entityType:'production.part_revisions',entityId:target,before:{status:'draft'},
     after:{status:'released',obsoleted:replaced.map(old=>old.id)}});
    return reply(row);
   });
  },
  // Taslak veya yayında → geçersiz (gerekçeli). Açık iş emirleri etkilenmez; yeni sipariş onayı engellenir.
  async obsoleteRevision(context,id,body) {
   const target=recordId(id),input=revisionObsoleteInput(body);
   return runCommand(t=>db.transaction(t),context,{name:'production.part-revisions.obsolete',parts:{id:target,body:input}},async t=>{
    const current=found(await lockRevision(target,t));
    if(current.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    if(current.status==='obsolete') throw new HttpError(409,'REVISION_ALREADY_OBSOLETE');
    const [row]=await write(`UPDATE production.part_revisions SET status='obsolete',obsoleted_at=now(),obsoleted_by=:actorId,obsolete_reason=:reason,${touch}
     WHERE id=CAST(:id AS bigint) AND version=:version RETURNING id::text AS id,status,version`,{id:target,version:input.version,reason:input.reason,actorId:context.actor.id},t);
    await audit(t,context,{action:'production.part-revision.obsoleted',entityType:'production.part_revisions',entityId:target,before:{status:current.status},
     after:{status:'obsolete'},reason:input.reason});
    return reply(row);
   });
  },
  // --- Rotalar ---
  async listRoutings(raw) {
   const filter=engineeringListQuery(raw),{sql,args}=ownerWhere(filter);
   const rows=await db.transaction(t=>query(`SELECT ${ROUTING_COLUMNS} FROM ${ROUTING_FROM} ${sql} ORDER BY p.part_no,x.id DESC LIMIT :limit OFFSET :offset`,args,t));
   return page(rows,filter,row=>presentRouting(row,{full:false}));
  },
  async routing(id) {
   const value=recordId(id);
   const [row]=await db.transaction(t=>query(`SELECT ${ROUTING_COLUMNS},e.operations FROM ${ROUTING_FROM} WHERE e.id=CAST(:id AS bigint)`,{id:value},t));
   return {item:presentRouting(found(row))};
  },
  async createRouting(context,body) {
   const input=routingInput(body);
   return runCommand(t=>db.transaction(t),context,{name:'production.routings.create',parts:{body:input}},async t=>{
    await usableRevision(input.partRevisionId,t);
    const operations=await sourceOperations(t,input.workOrderId,input.partRevisionId);
    const [row]=await write(`INSERT INTO production.routings(created_by,updated_by,part_revision_id,source_work_order_id,operations,notes) VALUES(:actorId,:actorId,
     CAST(:partRevisionId AS bigint),CAST(:workOrderId AS bigint),CAST(:operations AS jsonb),:notes) ON CONFLICT (part_revision_id) DO NOTHING RETURNING id::text AS id,version`,
     {...input,operations:JSON.stringify(operations),actorId:context.actor.id},t);
    if(!row) throw new HttpError(409,'ROUTING_EXISTS');
    await audit(t,context,{action:'production.routing.created',entityType:'production.routings',entityId:row.id,
     after:{part_revision_id:input.partRevisionId,source_work_order_id:input.workOrderId,steps:operations.length,notes:input.notes}});
    return {status:201,body:{id:row.id,version:row.version}};
   });
  },
  // Rotayı başka (veya aynı) iş emrinin güncel planıyla yeniler.
  async updateRouting(context,id,body) {
   const target=recordId(id),input=routingInput(body,{update:true});
   return runCommand(t=>db.transaction(t),context,{name:'production.routings.update',parts:{id:target,body:input}},async t=>{
    const [current]=await write(`SELECT id::text AS id,part_revision_id::text AS part_revision_id,source_work_order_id::text AS source_work_order_id,version,notes,
     jsonb_array_length(operations) AS steps FROM production.routings WHERE id=CAST(:id AS bigint) FOR UPDATE`,{id:target},t);
    found(current);
    if(current.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    await usableRevision(current.part_revision_id,t);
    const operations=await sourceOperations(t,input.workOrderId,current.part_revision_id);
    const [row]=await write(`UPDATE production.routings SET source_work_order_id=CAST(:workOrderId AS bigint),operations=CAST(:operations AS jsonb),notes=:notes,${touch}
     WHERE id=CAST(:id AS bigint) AND version=:version RETURNING id::text AS id,version`,{...input,id:target,operations:JSON.stringify(operations),actorId:context.actor.id},t);
    await audit(t,context,{action:'production.routing.updated',entityType:'production.routings',entityId:target,
     before:{source_work_order_id:current.source_work_order_id,steps:current.steps,notes:current.notes??null},
     after:{source_work_order_id:input.workOrderId,steps:operations.length,notes:input.notes}});
    return {status:200,body:{id:row.id,version:row.version}};
   });
  },
  // --- Reçeteler ---
  async listBoms(raw) {
   const filter=engineeringListQuery(raw),{sql,args}=ownerWhere(filter);
   const rows=await db.transaction(t=>query(`SELECT ${BOM_COLUMNS} FROM ${BOM_FROM} ${sql} ORDER BY p.part_no,x.id DESC LIMIT :limit OFFSET :offset`,args,t));
   return page(rows,filter,row=>presentBom(row,{full:false}));
  },
  async bom(id) {
   const value=recordId(id);
   return {item:presentBom(found(await db.transaction(t=>bomRow(value,t))))};
  },
  async createBom(context,body) {
   const input=bomInput(body);
   return runCommand(t=>db.transaction(t),context,{name:'production.boms.create',parts:{body:input}},async t=>{
    await usableRevision(input.partRevisionId,t);
    await checkItems(t,input.lines);
    const [row]=await write(`INSERT INTO production.boms(created_by,updated_by,part_revision_id,notes) VALUES(:actorId,:actorId,CAST(:partRevisionId AS bigint),:notes)
     ON CONFLICT (part_revision_id) DO NOTHING RETURNING id::text AS id,version`,{...input,actorId:context.actor.id},t);
    if(!row) throw new HttpError(409,'BOM_EXISTS');
    await writeLines(t,row.id,input.lines,context.actor.id);
    await audit(t,context,{action:'production.bom.created',entityType:'production.boms',entityId:row.id,
     after:{part_revision_id:input.partRevisionId,notes:input.notes,lines:lineSummary(input.lines)}});
    return {status:201,body:{id:row.id,version:row.version}};
   });
  },
  // Tam belge: satırlar baştan yazılır. Pasifleşmiş ama zaten listede olan malzeme kalabilir.
  async updateBom(context,id,body) {
   const target=recordId(id),input=bomInput(body,{update:true});
   return runCommand(t=>db.transaction(t),context,{name:'production.boms.update',parts:{id:target,body:input}},async t=>{
    const [current]=await write(`SELECT id::text AS id,part_revision_id::text AS part_revision_id,version,notes FROM production.boms WHERE id=CAST(:id AS bigint) FOR UPDATE`,{id:target},t);
    found(current);
    if(current.version!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    await usableRevision(current.part_revision_id,t);
    const before=await query(`SELECT item_id::text AS item_id,quantity_per_part,notes FROM production.bom_lines WHERE bom_id=CAST(:id AS bigint) ORDER BY line_no`,{id:target},t);
    await checkItems(t,input.lines,new Set(before.map(line=>line.item_id)));
    const [row]=await write(`UPDATE production.boms SET notes=:notes,${touch} WHERE id=CAST(:id AS bigint) AND version=:version RETURNING id::text AS id,version`,
     {id:target,version:input.version,notes:input.notes,actorId:context.actor.id},t);
    await writeLines(t,target,input.lines,context.actor.id);
    await audit(t,context,{action:'production.bom.updated',entityType:'production.boms',entityId:target,
     before:{notes:current.notes??null,lines:lineSummary(before)},after:{notes:input.notes,lines:lineSummary(input.lines)}});
    return {status:200,body:{id:row.id,version:row.version}};
   });
  },
  // İş emrinin malzeme ihtiyacı: reçete × iş emri adedi; açılmış (iptal edilmemiş) malzeme istekleri düşülür.
  async requirements(id) {
   const value=recordId(id);
   return db.transaction(async t=>{
    const [work]=await query(`SELECT w.id::text AS id,w.number,w.status,w.quantity::text AS quantity,w.part_revision_id::text AS part_revision_id,x.revision,x.status AS revision_status,
     (SELECT b.id::text FROM production.boms b WHERE b.part_revision_id=w.part_revision_id) AS bom_id
     FROM production.work_orders w JOIN production.part_revisions x ON x.id=w.part_revision_id WHERE w.id=CAST(:id AS bigint)`,{id:value},t);
    found(work);
    const rows=work.bom_id?await query(`SELECT bl.line_no,i.id::text AS item_id,i.code,i.name,i.kind,i.unit,i.active,bl.quantity_per_part::text AS quantity_per_part,bl.notes,
     (bl.quantity_per_part*CAST(:quantity AS numeric))::text AS required,
     COALESCE((SELECT sum(r.quantity) FROM stock.requests r WHERE r.work_order_id=CAST(:id AS bigint) AND r.item_id=bl.item_id AND r.status<>'cancelled'),0)::text AS requested
     FROM production.bom_lines bl JOIN stock.items i ON i.id=bl.item_id WHERE bl.bom_id=CAST(:bomId AS bigint) ORDER BY bl.line_no`,{id:value,quantity:work.quantity,bomId:work.bom_id},t):[];
    return {item:{work_order:{id:work.id,number:work.number,status:work.status,quantity:trimDecimal(work.quantity)},
     part_revision:{id:work.part_revision_id,revision:work.revision??null,status:work.revision_status},bom_id:work.bom_id??null,
     lines:rows.map(row=>{const left=units(row.required)-units(row.requested);
      return {line_no:row.line_no,item:{id:row.item_id,code:row.code,name:row.name,kind:row.kind,unit:row.unit??null,active:row.active===true},
       quantity_per_part:trimDecimal(row.quantity_per_part),required:trimDecimal(row.required),requested:trimDecimal(row.requested),
       to_request:unitsText(left>0n?left:0n),notes:row.notes??null};})}};
   });
  },
 };
 return service;
}
