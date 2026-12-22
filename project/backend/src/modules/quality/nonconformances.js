// Ortak biçim yardımcıları (core/format.js).
import { iso,units,unitsText } from '../../core/format.js';
// Ham SQL sonuç tipi.
import { QueryTypes } from 'sequelize';
// İstemciye gösterilebilir hata.
import { HttpError } from '../../core/http-error.js';
// Etkin tanım kaydı denetimi (neden listesi).
import { activeReference } from '../../core/definitions.js';
// Komut çatısı (yalnız found).
import { found } from '../../core/command.js';
// Girdi doğrulayıcıları.
import { bad,onlyQuery,paging,searchText,recordId,likePattern } from '../../core/validation.js';
// Etkin transaction denetimi.
import { requireTransaction } from '../../core/transaction.js';
// Belge numarası sayacı.
import { nextNumber } from '../../core/numbering/index.js';
// Audit yazıcı.
import { appendAudit } from '../../core/audit/append.js';
// Hurda kararında hurda kaydı (K-125).
import { scrapFromNonconformance } from './scrap.js';
// Sabit listeler.
export const NC_STATUSES=Object.freeze(['open','rework','closed']);
export const DISPOSITIONS=Object.freeze(['scrap','rework','use_as_is','return']);
// incoming: dış proses dönüşünde GKK reddi (K-077); kararı veren hesabın bağlı olduğu kalite personeli tespit eden olarak yazılır.
// customer_return: müşteri iadesi (K-115; sales modülü teslim almada açar).
// quality_hold: kalite blokajı reddi (K-121; ayar / adet kaydı yok); adet adımın sağlamından düşer.
// customer_inspection: sevkiyatta müşteri / denetçi muayenesi reddi (K-122; sales modülü denetim kaydında açar); adet adımın sağlamından düşer.
export const NC_SOURCES=Object.freeze(['first_piece','production','inspection','incoming','customer_return','quality_hold','customer_inspection']);
// UYG-YYYY-NNNN.
export const formatNonconformanceNumber=(year,value)=>`UYG-${year}-${String(value).padStart(4,'0')}`;
// Rapor satırı: iş emri, parça, adım, kişiler (fiyat yok).
const COLUMNS=`n.id::text AS id,n.number,n.source,n.quantity::text AS quantity,n.description,n.status,n.disposition,n.disposition_note,n.customer_deviation_no,
 n.recovered_quantity::text AS recovered_quantity,n.detected_at,n.disposition_at,n.closed_at,n.close_note,n.version,
 n.work_order_id::text AS work_order_id,w.number AS work_order_number,w.quantity::text AS work_order_quantity,l.part_no,l.description AS part_name,l.drawing_revision,l.lot_no,
 c.code AS customer_code,n.operation_id::text AS operation_id,op.step_no,COALESCE(ot.name,pt.name) AS operation_name,op.description AS operation_description,
 n.setup_id::text AS setup_id,su.setup_no,m.code AS machine_code,n.entry_id::text AS entry_id,e.entry_no,
 ds.full_name AS detected_by_name,dj.name AS detected_by_title,ps.full_name AS disposition_by_name,cs.full_name AS closed_by_name,
 n.reason_id::text AS reason_id,sr.code AS reason_code,sr.name AS reason_name`;
const FROM=`quality.nonconformances n JOIN production.work_orders w ON w.id=n.work_order_id JOIN sales.order_lines l ON l.id=w.order_line_id
 JOIN sales.orders o ON o.id=w.order_id JOIN sales.customers c ON c.id=o.customer_id
 JOIN production.work_order_operations op ON op.id=n.operation_id LEFT JOIN production.operation_types ot ON ot.id=op.operation_type_id
 LEFT JOIN external.process_types pt ON pt.id=op.process_type_id LEFT JOIN production.operation_setups su ON su.id=n.setup_id LEFT JOIN system.machines m ON m.id=su.machine_id
 LEFT JOIN production.operation_entries e ON e.id=n.entry_id JOIN system.staff ds ON ds.id=n.detected_by_staff_id JOIN system.job_titles dj ON dj.id=ds.job_title_id
 LEFT JOIN system.staff ps ON ps.id=n.disposition_by_staff_id LEFT JOIN system.staff cs ON cs.id=n.closed_by_staff_id
 LEFT JOIN system.scrap_reasons sr ON sr.id=n.reason_id`;
// Yanıt biçimi.
export const presentNonconformance=row=>({id:row.id,number:row.number,source:row.source,quantity:row.quantity,description:row.description,status:row.status,
 disposition:row.disposition??null,disposition_note:row.disposition_note??null,customer_deviation_no:row.customer_deviation_no??null,recovered_quantity:row.recovered_quantity,
 // Hurda / uygunsuzluk nedeni (K-117; listeden, isteğe bağlı).
 reason:row.reason_id?{id:row.reason_id,code:row.reason_code,name:row.reason_name}:null,
 detected_at:iso(row.detected_at),disposition_at:iso(row.disposition_at),closed_at:iso(row.closed_at),close_note:row.close_note??null,version:row.version,
 work_order:{id:row.work_order_id,number:row.work_order_number,quantity:row.work_order_quantity,part_no:row.part_no,part_name:row.part_name,drawing_revision:row.drawing_revision??null,
  lot_no:row.lot_no??null,customer_code:row.customer_code},
 operation:{id:row.operation_id,step_no:row.step_no,name:[row.operation_name,row.operation_description].filter(Boolean).join(' / ')},
 setup_no:row.setup_no??null,machine_code:row.machine_code??null,entry_no:row.entry_no??null,
 detected_by:{name:row.detected_by_name,job_title:row.detected_by_title},disposition_by:row.disposition_by_name??null,closed_by:row.closed_by_name??null,
 ...(row.measurements?{measurements:row.measurements}:{})});
// Liste süzgeci.
export function nonconformanceListQuery(query={}) {
 onlyQuery(query,['q','status','limit','offset']);
 if(query.status!==undefined && !['open','closed','all'].includes(query.status)) throw bad('INVALID_FILTER');
 return {q:searchText(query.q),status:query.status??'open',...paging(query)};
}
// Uygunsuzluk raporu veri erişimi ve işlemleri.
// correctiveActions (isteğe bağlı): ayrıntıda raporun DÖF'ü gösterilir.
export function createNonconformances(db,correctiveActions=null) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 const audit=(transaction,meta,entry)=>appendAudit(transaction,{...entry,entityType:'quality.nonconformances',actorId:meta.actorId,requestId:meta.requestId,reason:meta.reason??null});
 async function get(id,transaction,{lock=false}={}) {
  if(lock) await write('SELECT id FROM quality.nonconformances WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},transaction);
  const [row]=await query(`SELECT ${COLUMNS} FROM ${FROM} WHERE n.id=CAST(:id AS bigint)`,{id},transaction);
  return row??null;
 }
 // Raporun ölçümleri (ilk parça: ayarın; üretim: kaydın). Tolerans dışı olanlar işaretli.
 const measurements=(row,transaction)=>row.setup_id||row.entry_id?query(`SELECT ch.balloon_no,ch.description,ch.kind,ch.nominal::text AS nominal,ch.lower_limit::text AS lower_limit,
  ch.upper_limit::text AS upper_limit,ch.unit,q.piece_no,q.value::text AS value,q.attribute_ok,q.result,q.instrument,s.full_name AS measured_by,q.measured_at
  FROM quality.measurements q JOIN production.work_order_characteristics ch ON ch.id=q.characteristic_id JOIN system.staff s ON s.id=q.measured_by_staff_id
  WHERE ${row.entry_id?'q.entry_id=CAST(:entry AS bigint)':`q.setup_id=CAST(:setup AS bigint) AND q.context='first_piece'`} ORDER BY q.piece_no,ch.sort_order,q.id`,
  {entry:row.entry_id,setup:row.setup_id},transaction).then(rows=>rows.map(r=>({...r,measured_at:iso(r.measured_at)}))):Promise.resolve([]);
 return Object.freeze({
  // Rapor açar (çağıranın transaction'ında): numara + kayıt + audit.
  async open(transaction,{workOrderId,operationId,setupId=null,entryId=null,source,quantity,description,staffId},meta) {
   if(!NC_SOURCES.includes(source)) throw new Error('Geçersiz kaynak');
   const [{year}]=await query(`SELECT extract(year FROM (now() AT TIME ZONE 'Europe/Istanbul'))::int AS year`,{},transaction);
   const number=formatNonconformanceNumber(year,await nextNumber(transaction,{kind:'quality.nonconformance',year,actorId:meta.actorId}));
   const [row]=await write(`INSERT INTO quality.nonconformances(created_by,updated_by,number,work_order_id,operation_id,setup_id,entry_id,source,quantity,description,detected_by_staff_id)
    VALUES(:actorId,:actorId,:number,CAST(:workOrderId AS bigint),CAST(:operationId AS bigint),CAST(:setupId AS bigint),CAST(:entryId AS bigint),:source,CAST(:quantity AS numeric),
    :description,CAST(:staffId AS bigint)) RETURNING id::text AS id`,{actorId:meta.actorId,number,workOrderId,operationId,setupId,entryId,source,quantity,description,staffId},transaction);
   await audit(transaction,meta,{action:'quality.nonconformance.opened',entityId:row.id,after:{number,work_order_id:workOrderId,operation_id:operationId,source,quantity,
    detected_by_staff_id:staffId}});
   return {id:row.id,number};
  },
  get,
  // Karar: hurda/iade → kapanır; olduğu gibi kullan → kapanır, adet kurtarılır; yeniden işlem → beklemede (kontrol sonrası kapanır).
  async decide(transaction,id,{disposition,note,deviationNo,staffId,reasonId=null},meta) {
   const row=found(await get(id,transaction,{lock:true}));
   if(row.status!=='open') throw new HttpError(409,'NONCONFORMANCE_NOT_OPEN');
   // Neden listesi (K-117): etkin hurda / uygunsuzluk nedeni.
   await activeReference(transaction,'system.scrap_reasons',reasonId,'INVALID_REASON_CODE');
   if(disposition==='use_as_is' && !deviationNo) throw new HttpError(422,'DEVIATION_NO_REQUIRED');
   const status=disposition==='rework'?'rework':'closed', recovered=disposition==='use_as_is'?row.quantity:'0';
   await write(`UPDATE quality.nonconformances SET status=:status,disposition=:disposition,disposition_note=:note,customer_deviation_no=:deviationNo,reason_id=CAST(:reasonId AS bigint),
    disposition_by_staff_id=CAST(:staffId AS bigint),disposition_at=now(),recovered_quantity=CAST(:recovered AS numeric),
    ${status==='closed'?'closed_at=now(),closed_by_staff_id=CAST(:staffId AS bigint),':''}
    version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
    {id,status,disposition,note,deviationNo:disposition==='use_as_is'?deviationNo:null,staffId,recovered,reasonId,actorId:meta.actorId},transaction);
   await audit(transaction,meta,{action:'quality.nonconformance.dispositioned',entityId:id,before:{status:'open'},
    after:{number:row.number,status,disposition,customer_deviation_no:disposition==='use_as_is'?deviationNo:null,recovered_quantity:recovered,decided_by_staff_id:staffId,reason_id:reasonId}});
   // Hurda kararı: bütün adet için hurda kaydı (hurdaya ayrıldı; K-125).
   if(disposition==='scrap') await scrapFromNonconformance(transaction,{ncId:id,quantity:row.quantity,reasonId,actorId:meta.actorId,requestId:meta.requestId});
   return {...row,status,disposition};
  },
  // Yeniden işlem sonrası kalite kontrolü: kabul edilen adet sağlama döner, kalan hurda sayılır.
  async closeRework(transaction,id,{accepted,note,staffId},meta) {
   const row=found(await get(id,transaction,{lock:true}));
   if(row.status!=='rework') throw new HttpError(409,'NONCONFORMANCE_NOT_IN_REWORK');
   await write(`UPDATE quality.nonconformances SET status='closed',recovered_quantity=CAST(:accepted AS numeric),close_note=:note,closed_at=now(),
    closed_by_staff_id=CAST(:staffId AS bigint),version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint)
    AND CAST(:accepted AS numeric)<=quantity RETURNING id`,{id,accepted,note,staffId,actorId:meta.actorId},transaction).then(rows=>{if(!rows.length) throw new HttpError(422,'INVALID_ACCEPTED_QUANTITY');});
   await audit(transaction,meta,{action:'quality.nonconformance.rework-closed',entityId:id,before:{status:'rework'},
    after:{number:row.number,status:'closed',recovered_quantity:accepted,closed_by_staff_id:staffId}});
   // Yeniden işlemde kabul edilmeyen adet hurdadır (K-125; varsayım).
   const rejected=units(row.quantity)-units(accepted);
   if(rejected>0n) await scrapFromNonconformance(transaction,{ncId:id,quantity:unitsText(rejected),reasonId:row.reason_id??null,actorId:meta.actorId,requestId:meta.requestId});
   return row;
  },
  // Adımların raporları (atölye ve iş emri ilerlemesi için kısa).
  forOperations:(operationIds,transaction)=>operationIds.length?query(`SELECT n.id::text AS id,n.number,n.operation_id::text AS operation_id,n.setup_id::text AS setup_id,
   n.entry_id::text AS entry_id,n.source,n.quantity::text AS quantity,n.recovered_quantity::text AS recovered_quantity,n.status,n.disposition,n.description,n.detected_at,
   s.full_name AS detected_by_name FROM quality.nonconformances n JOIN system.staff s ON s.id=n.detected_by_staff_id
   WHERE n.operation_id IN (:operationIds) ORDER BY n.id`,{operationIds},transaction).then(rows=>rows.map(r=>({...r,detected_at:iso(r.detected_at)}))):Promise.resolve([]),
  // Açık ve yeniden işlemdeki raporlar (kalite kutusu).
  openList:transaction=>query(`SELECT ${COLUMNS} FROM ${FROM} WHERE n.status IN ('open','rework') ORDER BY n.id`,{},transaction),
  // Sayfalı liste (ofis ekranı).
  async list(rawQuery) {
   const filter=nonconformanceListQuery(rawQuery);
   const where=[],replacements={limit:filter.limit,offset:filter.offset};
   if(filter.status==='open') where.push(`n.status IN ('open','rework')`);
   if(filter.status==='closed') where.push(`n.status='closed'`);
   if(filter.q){where.push('(n.number ILIKE :q OR w.number ILIKE :q OR l.part_no ILIKE :q OR l.lot_no ILIKE :q OR c.code ILIKE :q)');replacements.q=likePattern(filter.q);}
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   return db.transaction(async t=>{
    const rows=await query(`SELECT ${COLUMNS} FROM ${FROM} ${sql} ORDER BY n.id DESC LIMIT :limit OFFSET :offset`,replacements,t);
    const [{total}]=await query(`SELECT count(*)::int AS total FROM ${FROM} ${sql}`,replacements,t);
    const capas=new Map(correctiveActions?(await correctiveActions.forNonconformances(rows.map(r=>r.id),t)).map(c=>[c.nonconformance_id,{id:c.id,number:c.number,status:c.status}]):[]);
    return {items:rows.map(row=>({...presentNonconformance(row),corrective_action:capas.get(row.id)??null})),total,limit:filter.limit,offset:filter.offset};
   });
  },
  // Ayrıntı (rapor çıktısı için ölçümlerle).
  async detail(id) {
   const value=recordId(id);
   return db.transaction(async t=>{
    const row=found(await get(value,t));
    const capa=correctiveActions?(await correctiveActions.forNonconformances([row.id],t))[0]??null:null;
    return {item:{...presentNonconformance({...row,measurements:await measurements(row,t)}),corrective_action:capa?{id:capa.id,number:capa.number,status:capa.status}:null}};
   });
  },
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: quality modülü / uygunsuzluk (UYG) raporu (Adım 11, K-049, B04).
 * Rapor, atölye adet kaydında hatalı adet girilince veya ilk parça reddedilince production modülünün transaction'ında açılır
 * (open). Numara UYG-YYYY-NNNN (yıllık sayaç, transaction'la geri alınır). Etkilenen adet, karar verilene kadar sağlama
 * sayılmaz (bloke). Kalite kararı: hurda / iade (kapanır, kurtarma yok), olduğu gibi kullan (müşteri sapma no zorunlu, adet
 * kurtarılır), yeniden işlem (kontrol sonrası kabul edilen adet kurtarılır). Kurtarılan adet, adımın sağlam adedine eklenir.
 * Karar ve kapanış komutları PIN'li kalite personeliyle production atölye uçlarından çağrılır; bu dosya iş verisini ve audit'i yazar.
 */
