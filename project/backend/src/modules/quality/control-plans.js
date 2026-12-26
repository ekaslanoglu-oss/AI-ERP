// Balon listesi (K-090): parça resim revizyonunun balonlu ölçü listesi. Tablolar quality.control_plans (başlık) ve quality.characteristics (satır).
import { QueryTypes } from 'sequelize';
import { iso,trimDecimal } from '../../core/format.js';
import { HttpError } from '../../core/http-error.js';
import { runCommand,found } from '../../core/command.js';
import { bad,plainBody,versionValue,requiredText,optionalText,recordId,onlyQuery,paging,searchText,likePattern,keyFlags } from '../../core/validation.js';
import { readSetting } from '../../core/app-settings.js';
import { requireTransaction } from '../../core/transaction.js';
import { appendAudit } from '../../core/audit/append.js';
// Liste başına en çok satır (migration'daki sort_order sınırı).
export const MAX_BALLOONS=500;
export const CHARACTERISTIC_KINDS=Object.freeze(['variable','attribute']);
const FIELDS=['balloon_no','description','kind','nominal','lower_limit','upper_limit','unit','instrument','is_key','key_interval','position'];
// 0–1 oranı (sayfa görünümüne göre); 5 ondalığa yuvarlanır, metin olarak saklanır (NUMERIC(6,5)).
function ratio(value) {
 if(typeof value!=='number' || !Number.isFinite(value) || value<0 || value>1) throw bad('INVALID_POSITION');
 return value.toFixed(5);
}
// PDF balonlama (K-091): balonun yeri (sayfa, balon merkezi, ölçü yazısının merkezi) veya null.
function positionValue(value) {
 if(value===undefined || value===null) return null;
 if(typeof value!=='object' || Array.isArray(value)) throw bad('INVALID_POSITION');
 plainBody(value,['page','x','y','anchor_x','anchor_y']);
 if(!Number.isInteger(value.page) || value.page<1 || value.page>9999) throw bad('INVALID_POSITION');
 return {page:value.page,x:ratio(value.x),y:ratio(value.y),anchor_x:ratio(value.anchor_x),anchor_y:ratio(value.anchor_y)};
}
// Balonlanan PDF: dosya adı, SHA-256 özeti (küçük harf onaltılık), sayfa sayısı; veya null. Resim saklanmaz.
function drawingValue(value) {
 if(value===undefined || value===null) return null;
 if(typeof value!=='object' || Array.isArray(value)) throw bad('INVALID_DRAWING');
 plainBody(value,['name','sha256','pages']);
 if(typeof value.sha256!=='string' || !/^[0-9a-f]{64}$/.test(value.sha256)) throw bad('INVALID_DRAWING');
 if(!Number.isInteger(value.pages) || value.pages<1 || value.pages>9999) throw bad('INVALID_DRAWING');
 return {name:requiredText(value.name,255,'INVALID_DRAWING'),sha256:value.sha256,pages:value.pages};
}
// İşaretli ondalık (NUMERIC(14,4)): en çok 10 tam, 4 ondalık hane; string olarak korunur.
function signedDecimal(value,code) {
 if(typeof value!=='string' || !/^-?[0-9]{1,10}(\.[0-9]{1,4})?$/.test(value.trim())) throw bad(code);
 const text=value.trim();
 return text==='-0'?'0':text;
}
// Tek satır: iş emri ölçüsüyle aynı kural (ölçülen değerde nominal ve alt ≤ üst; uygun/uygun değilde değer yok) + kritik işareti.
export function characteristicValue(item) {
 if(!item || typeof item!=='object' || Array.isArray(item)) throw bad('INVALID_CHARACTERISTIC');
 plainBody(item,FIELDS);
 if(!CHARACTERISTIC_KINDS.includes(item.kind)) throw bad('INVALID_CHARACTERISTIC');
 const value={balloon_no:requiredText(item.balloon_no,20,'INVALID_BALLOON_NO'),description:optionalText(item.description,200,'INVALID_CHARACTERISTIC'),kind:item.kind,
  nominal:null,lower_limit:null,upper_limit:null,unit:optionalText(item.unit,10,'INVALID_CHARACTERISTIC'),instrument:optionalText(item.instrument,50,'INVALID_CHARACTERISTIC'),
  ...keyFlags(item),position:positionValue(item.position)};
 const empty=v=>v===undefined||v===null||v==='';
 if(item.kind==='attribute') {
  if(!empty(item.nominal)||!empty(item.lower_limit)||!empty(item.upper_limit)) throw bad('INVALID_CHARACTERISTIC');
  return value;
 }
 value.nominal=signedDecimal(item.nominal,'INVALID_LIMITS');value.lower_limit=signedDecimal(item.lower_limit,'INVALID_LIMITS');value.upper_limit=signedDecimal(item.upper_limit,'INVALID_LIMITS');
 if(Number(value.lower_limit)>Number(value.upper_limit)) throw bad('INVALID_LIMITS');
 return value;
}
// Kayıt gövdesi: version (liste yoksa null), not, satırlar, balonlanan PDF (isteğe bağlı). Balon numarası listede tekrar etmez (büyük/küçük harf farkı sayılmaz).
// Konumlu satır PDF bilgisi ister; sayfa no PDF'in sayfa sayısını aşamaz.
export function saveInput(body) {
 plainBody(body,['version','notes','characteristics','drawing']);
 if(!Array.isArray(body.characteristics) || body.characteristics.length>MAX_BALLOONS) throw bad('INVALID_CHARACTERISTIC');
 const characteristics=body.characteristics.map(characteristicValue), seen=new Set(), drawing=drawingValue(body.drawing);
 for(const ch of characteristics){const key=ch.balloon_no.toLowerCase();if(seen.has(key)) throw bad('DUPLICATE_BALLOON_NO');seen.add(key);}
 if(characteristics.some(ch=>ch.position&&(!drawing||ch.position.page>drawing.pages))) throw bad(drawing?'INVALID_POSITION':'DRAWING_REQUIRED');
 return {version:body.version===null?null:versionValue(body.version),notes:optionalText(body.notes,1000,'INVALID_NOTES'),drawing,characteristics};
}
const n5=value=>value===null||value===undefined?null:Number(value);
const present=ch=>({balloon_no:ch.balloon_no,description:ch.description??null,kind:ch.kind,nominal:trimDecimal(ch.nominal),lower_limit:trimDecimal(ch.lower_limit),
 upper_limit:trimDecimal(ch.upper_limit),unit:ch.unit??null,instrument:ch.instrument??null,is_key:ch.is_key===true,key_interval:ch.key_interval??null,
 position:ch.page_no?{page:ch.page_no,x:n5(ch.pos_x),y:n5(ch.pos_y),anchor_x:n5(ch.anchor_x),anchor_y:n5(ch.anchor_y)}:null});
const REVISION=`r.id::text AS part_revision_id,r.revision,p.id::text AS part_id,p.part_no,p.name AS part_name,c.code AS customer_code,cp.legal_name AS customer_name`;
const REVISION_FROM=`production.part_revisions r JOIN production.parts p ON p.id=r.part_id JOIN sales.customers c ON c.id=p.customer_id JOIN accounting.parties cp ON cp.id=c.party_id`;
const presentRevision=row=>({id:row.part_revision_id,revision:row.revision??null,part:{id:row.part_id,part_no:row.part_no,name:row.part_name??null},
 customer:{code:row.customer_code,name:row.customer_name}});
export function createControlPlans(db) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const transaction=work=>db.transaction(work);
 const planOf=async(t,revisionId,{lock=false}={})=>(await query(`SELECT g.id::text AS id,g.version,g.notes,g.drawing_name,g.drawing_sha256,g.drawing_pages,g.updated_at,u.full_name AS updated_by_name FROM quality.control_plans g
  LEFT JOIN system.users u ON u.id=g.updated_by WHERE g.part_revision_id=CAST(:id AS bigint)${lock?' FOR UPDATE OF g':''}`,{id:revisionId},t))[0]??null;
 const rowsOf=(t,planId)=>query(`SELECT balloon_no,description,kind,nominal::text AS nominal,lower_limit::text AS lower_limit,upper_limit::text AS upper_limit,unit,instrument,is_key,key_interval,
  page_no,pos_x::text AS pos_x,pos_y::text AS pos_y,anchor_x::text AS anchor_x,anchor_y::text AS anchor_y
  FROM quality.characteristics WHERE plan_id=CAST(:id AS bigint) ORDER BY sort_order`,{id:planId},t).then(rows=>rows.map(present));
 async function detail(t,revisionId) {
  const [revision]=await query(`SELECT ${REVISION} FROM ${REVISION_FROM} WHERE r.id=CAST(:id AS bigint)`,{id:revisionId},t);
  if(!revision) return null;
  const plan=await planOf(t,revisionId);
  return {part_revision:presentRevision(revision),default_key_interval:await readSetting(db,'critical_measure_interval',t),
   plan:plan?{id:plan.id,version:plan.version,notes:plan.notes??null,updated_at:iso(plan.updated_at),updated_by:plan.updated_by_name??null,
    drawing:plan.drawing_sha256?{name:plan.drawing_name,sha256:plan.drawing_sha256,pages:plan.drawing_pages}:null}:null,
   characteristics:plan?await rowsOf(t,plan.id):[]};
 }
 return Object.freeze({
  // Parça revizyonları ve balon listesi durumu. list: with (listesi olan), without (listesi olmayan), all.
  async list(rawQuery) {
   onlyQuery(rawQuery,['q','list','limit','offset']);
   const filter=rawQuery.list??'all';
   if(!['with','without','all'].includes(filter)) throw bad('INVALID_FILTER');
   const q=searchText(rawQuery.q), page=paging(rawQuery), where=['p.active'], values={limit:page.limit+1,offset:page.offset};
   if(filter==='with') where.push('g.id IS NOT NULL'); else if(filter==='without') where.push('g.id IS NULL');
   if(q){where.push(`(p.part_no ILIKE :q ESCAPE '\\' OR p.name ILIKE :q ESCAPE '\\' OR c.code ILIKE :q ESCAPE '\\' OR r.revision ILIKE :q ESCAPE '\\')`);values.q=likePattern(q);}
   const rows=await transaction(t=>query(`SELECT ${REVISION},g.id::text AS plan_id,g.updated_at,u.full_name AS updated_by_name,
    (SELECT count(*)::int FROM quality.characteristics x WHERE x.plan_id=g.id) AS balloon_count,
    (SELECT count(*)::int FROM quality.characteristics x WHERE x.plan_id=g.id AND x.is_key) AS key_count,
    (SELECT max(w.number) FROM production.work_orders w WHERE w.part_revision_id=r.id) AS last_work_order
    FROM ${REVISION_FROM} LEFT JOIN quality.control_plans g ON g.part_revision_id=r.id LEFT JOIN system.users u ON u.id=g.updated_by
    WHERE ${where.join(' AND ')} ORDER BY p.part_no,COALESCE(r.revision,''),r.id LIMIT :limit OFFSET :offset`,values,t));
   return {items:rows.slice(0,page.limit).map(row=>({...presentRevision(row),has_list:row.plan_id!==null,balloon_count:row.balloon_count??0,key_count:row.key_count??0,
    updated_at:iso(row.updated_at),updated_by:row.updated_by_name??null,last_work_order:row.last_work_order??null})),has_more:rows.length>page.limit,limit:page.limit,offset:page.offset};
  },
  // Revizyonun balon listesi (liste yoksa plan null, satırlar boş).
  async detail(id) {
   const targetId=recordId(id);
   return {item:found(await transaction(t=>detail(t,targetId)))};
  },
  // Listeyi bütünüyle kaydeder. version null: ilk kayıt (liste varsa sürüm çakışması); değilse güncel sürüm olmalı.
  async save(context,id,body) {
   const targetId=recordId(id), input=saveInput(body);
   return runCommand(transaction,context,{name:'quality.control-plans.save',parts:{id:targetId,body:input},
    conflicts:{control_plans_part_revision_unique:'VERSION_CONFLICT',characteristics_balloon_unique:'DUPLICATE_BALLOON_NO'}},async t=>{
    const [revision]=await write(`SELECT r.id FROM production.part_revisions r WHERE r.id=CAST(:id AS bigint) FOR SHARE`,{id:targetId},t);
    if(!revision) throw new HttpError(404,'NOT_FOUND');
    const current=await planOf(t,targetId,{lock:true});
    if((current?.version??null)!==input.version) throw new HttpError(409,'VERSION_CONFLICT');
    const before=current?await rowsOf(t,current.id):null;
    let planId=current?.id;
    const drawing={drawingName:input.drawing?.name??null,drawingSha:input.drawing?.sha256??null,drawingPages:input.drawing?.pages??null};
    if(current) {
     await write(`UPDATE quality.control_plans SET notes=:notes,drawing_name=:drawingName,drawing_sha256=:drawingSha,drawing_pages=:drawingPages,version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
      {id:planId,notes:input.notes,...drawing,actorId:context.actor.id},t);
     await write('DELETE FROM quality.characteristics WHERE plan_id=CAST(:id AS bigint) RETURNING id',{id:planId},t);
    } else {
     [{id:planId}]=await write(`INSERT INTO quality.control_plans(created_by,updated_by,part_revision_id,notes,drawing_name,drawing_sha256,drawing_pages)
      VALUES(:actorId,:actorId,CAST(:id AS bigint),:notes,:drawingName,:drawingSha,:drawingPages) RETURNING id::text AS id`,{id:targetId,notes:input.notes,...drawing,actorId:context.actor.id},t);
    }
    if(input.characteristics.length) await write(`INSERT INTO quality.characteristics(created_by,plan_id,sort_order,balloon_no,description,kind,nominal,lower_limit,upper_limit,unit,instrument,is_key,key_interval,
      page_no,pos_x,pos_y,anchor_x,anchor_y)
     SELECT :actorId,CAST(:planId AS bigint),x.sort_order,x.balloon_no,x.description,x.kind,x.nominal,x.lower_limit,x.upper_limit,x.unit,x.instrument,x.is_key,x.key_interval,
      x.page_no,x.pos_x,x.pos_y,x.anchor_x,x.anchor_y
     FROM jsonb_to_recordset(CAST(:rows AS jsonb)) AS x(sort_order int,balloon_no text,description text,kind text,nominal numeric,lower_limit numeric,upper_limit numeric,unit text,instrument text,is_key boolean,key_interval int,
      page_no int,pos_x numeric,pos_y numeric,anchor_x numeric,anchor_y numeric)
     RETURNING id`,{actorId:context.actor.id,planId,rows:JSON.stringify(input.characteristics.map(({position,...ch},index)=>({sort_order:index+1,...ch,
      page_no:position?.page??null,pos_x:position?.x??null,pos_y:position?.y??null,anchor_x:position?.anchor_x??null,anchor_y:position?.anchor_y??null})))},t);
    const saved=await detail(t,targetId);
    await appendAudit(t,{action:current?'quality.control-plan.updated':'quality.control-plan.created',entityType:'quality.control_plans',entityId:planId,
     actorId:context.actor.id,requestId:context.requestId,
     before:current?{version:current.version,notes:current.notes??null,drawing_name:current.drawing_name??null,balloon_count:before.length,characteristics:before}:null,
     after:{part_no:saved.part_revision.part.part_no,revision:saved.part_revision.revision,version:saved.plan.version,notes:input.notes,drawing_name:input.drawing?.name??null,
      balloon_count:saved.characteristics.length,characteristics:saved.characteristics}});
    return {status:current?200:201,body:{item:saved}};
   });
  },
  // production modülü için (iş emri planı): revizyonun balon listesi, çağıranın transaction'ında. Liste yoksa null.
  async forPartRevision(t,revisionId) {
   const plan=await planOf(t,revisionId);
   // Balon konumu planda gerekmez (iş emri ölçüsü konum tutmaz).
   return plan?{version:plan.version,updated_at:iso(plan.updated_at),characteristics:(await rowsOf(t,plan.id)).map(({position:_p,...ch})=>ch)}:null;
  },
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: quality modülü / balon listesi (K-090) doğrulama + veri erişimi + komut. Kalite, parçanın resim revizyonu için balonlu ölçü listesini
 * bir kez girer (Excel'den yapıştırma ekranda ayrıştırılır, sunucuya yalnız satırlar gelir). İş emri hazırlığında planlamacı listeden adımlara
 * balon seçer; seçilen satır iş emri ölçüsüne kopyalanır (production.work_order_characteristics), bağlantı tutulmaz: listedeki sonraki
 * düzeltme geçmiş iş emirlerinin ölçüm kayıtlarını değiştirmez. Kayıt bütün listeyi yeniler; iyimser kilit başlıktaki sürümle, eşzamanlı
 * ilk kayıt tekil kısıtla (409 VERSION_CONFLICT). Audit önceki ve yeni listenin tamamını tutar (AS9100 izlenebilirliği). Teknik resim saklanmaz (Q08).
 */
