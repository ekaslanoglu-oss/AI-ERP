// Ham SQL sonuç tipi.
import { QueryTypes } from 'sequelize';
// Etkin transaction denetimi.
import { requireTransaction } from '../../core/transaction.js';
// LIKE kaçışı.
import { likePattern } from '../../core/validation.js';
// Audit yazıcı.
import { appendAudit } from '../../core/audit/append.js';
// Sistem ayarları (K-139).
import { readSetting } from '../../core/app-settings.js';
// Parça sütunları (müşteri adı yalnız gösterim için JOIN ile).
const PART_COLUMNS=`p.id::text AS id,p.customer_id::text AS customer_id,c.code AS customer_code,pa.legal_name AS customer_name,p.part_no,p.name,p.material_grade,
 p.material_size,p.active,p.is_critical,p.version,p.created_at,p.updated_at,
 COALESCE((SELECT json_agg(json_build_object('id',r.id::text,'revision',r.revision,'status',r.status,'created_at',r.created_at) ORDER BY r.id) FROM production.part_revisions r WHERE r.part_id=p.id),'[]'::json) AS revisions`;
const PART_FROM=`production.parts p JOIN sales.customers c ON c.id=p.customer_id JOIN accounting.parties pa ON pa.id=c.party_id`;
// İş emri satırı: termin, kafile no ve malzeme sipariş kaleminden okunur (tek kaynak).
const WORK_ORDER_COLUMNS=`w.id::text AS id,w.order_id::text AS order_id,w.order_line_id::text AS order_line_id,w.number,w.status,w.is_urgent,w.urgent_note,
 w.method,w.first_article_required,w.released_at,w.completed_at,w.completed_quantity::text AS completed_quantity,
 (SELECT json_build_object('step_no',cop.step_no,'name',COALESCE(cot.name,cpt.name),'status',cop.status) FROM production.work_order_operations cop
  LEFT JOIN production.operation_types cot ON cot.id=cop.operation_type_id LEFT JOIN external.process_types cpt ON cpt.id=cop.process_type_id
  WHERE cop.work_order_id=w.id AND cop.status<>'completed' ORDER BY cop.step_no LIMIT 1) AS current_step,
 (SELECT string_agg(COALESCE(ot.name,pt.name),' → ' ORDER BY op.step_no) FROM production.work_order_operations op
  LEFT JOIN production.operation_types ot ON ot.id=op.operation_type_id LEFT JOIN external.process_types pt ON pt.id=op.process_type_id
  WHERE op.work_order_id=w.id AND (ot.category IS NULL OR ot.category IN ('machining','manual'))) AS routing_summary,
 w.quantity::text AS quantity,w.version,w.created_at,w.cancelled_at,w.cancel_reason,l.line_no,
 (SELECT COALESCE(sum(s.quantity),0)::text FROM sales.shipments s WHERE s.work_order_id=w.id AND s.status='shipped') AS shipped_quantity,l.part_no,COALESCE((SELECT pc.is_critical FROM production.parts pc WHERE pc.id=l.part_id),false) AS part_critical,l.description,l.drawing_revision,
 to_char(COALESCE(l.due_date,(SELECT o2.due_date FROM sales.orders o2 WHERE o2.id=l.order_id)),'YYYY-MM-DD') AS due_date,l.lot_no,l.material_grade,l.material_standard,l.material_size,
 COALESCE((SELECT json_agg(json_build_object('stage',x.stage,'name',t.name,'notes',x.notes) ORDER BY x.sort_order) FROM sales.order_line_processes x
  JOIN external.process_types t ON t.id=x.process_type_id WHERE x.order_line_id=l.id),'[]'::json) AS processes`;
// Production veri erişimi: parça kartı, revizyon, iş emri.
export function createProductionRepository(db) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 return {
  transaction:work=>db.transaction(work),
  audit:(entry,transaction)=>appendAudit(transaction,entry),
  // İstanbul yılı (iş emri numarası yılı).
  async year(transaction) {
   const [row]=await query(`SELECT extract(year FROM (now() AT TIME ZONE 'Europe/Istanbul'))::int AS year`,{},transaction);
   return row.year;
  },
  // Parça listesi.
  async listParts(filter,transaction) {
   const where=[],replacements={limit:filter.limit,offset:filter.offset};
   if(filter.q){where.push('(p.part_no ILIKE :q OR p.name ILIKE :q OR c.code ILIKE :q OR pa.legal_name ILIKE :q)');replacements.q=likePattern(filter.q);}
   if(filter.customerId){where.push('p.customer_id=CAST(:customerId AS bigint)');replacements.customerId=filter.customerId;}
   if(filter.active!==null){where.push('p.active=:active');replacements.active=filter.active;}
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   const items=await query(`SELECT ${PART_COLUMNS} FROM ${PART_FROM} ${sql} ORDER BY c.code,p.part_no LIMIT :limit OFFSET :offset`,replacements,transaction);
   const [{total}]=await query(`SELECT count(*)::int AS total FROM ${PART_FROM} ${sql}`,replacements,transaction);
   return {items,total};
  },
  // Tek parça (lock ile satır kilitlenir).
  async getPart(id,transaction,{lock=false}={}) {
   if(lock) await write('SELECT id FROM production.parts WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},transaction);
   const [row]=await query(`SELECT ${PART_COLUMNS} FROM ${PART_FROM} WHERE p.id=CAST(:id AS bigint)`,{id},transaction);
   return row??null;
  },
  async productionRows(type,filter,t){
   const rev=type==='part-revisions';
   const clauses=[],args={limit:filter.limit+1,offset:filter.offset};
   if(filter.id){clauses.push('x.id=:id');args.id=filter.id;}
   if(filter.part){clauses.push('x.part_id=:part');args.part=filter.part;}
   if(filter.work){clauses.push('x.work_order_id=:work');args.work=filter.work;}
   if(filter.status){clauses.push('x.status=:status');args.status=filter.status;}
   if(filter.q){
    clauses.push(rev?'(p.part_no ILIKE :q OR rtrim(x.revision) ILIKE :q OR c.code ILIKE :q)':
     '(w.number ILIKE :q OR l.part_no ILIKE :q OR ot.name ILIKE :q OR pt.name ILIKE :q OR x.description ILIKE :q OR m.code ILIKE :q)');
    args.q=likePattern(filter.q);
   }
   // Revizyon durumu, rota ve reçete (K-116).
   const selection=rev?`SELECT x.id::text AS id,x.revision,x.created_at,p.id::text AS part_id,p.part_no,p.name AS part_name,c.code AS customer_code,
    x.status,x.notes,x.version,x.released_at,ru.full_name AS released_by_name,x.obsoleted_at,ou.full_name AS obsoleted_by_name,x.obsolete_reason,
    (SELECT count(*)::int FROM sales.order_lines sl WHERE sl.part_revision_id=x.id) AS lines,
    (SELECT count(*)::int FROM production.work_orders w WHERE w.part_revision_id=x.id) AS work_orders,
    (SELECT r.id::text FROM production.routings r WHERE r.part_revision_id=x.id) AS routing_id,
    (SELECT b.id::text FROM production.boms b WHERE b.part_revision_id=x.id) AS bom_id
    FROM production.part_revisions x JOIN production.parts p ON p.id=x.part_id JOIN sales.customers c ON c.id=p.customer_id
    LEFT JOIN system.users ru ON ru.id=x.released_by LEFT JOIN system.users ou ON ou.id=x.obsoleted_by`:
    `SELECT x.id::text AS id,x.work_order_id::text AS work_order_id,w.number,w.status AS work_status,l.part_no,l.drawing_revision,
     x.step_no,x.execution,x.status,coalesce(ot.name,pt.name,x.description) AS name,m.code AS machine,x.description,
     x.planned_quantity::text AS planned_quantity,x.started_at,x.completed_at,x.document_no
     FROM production.work_order_operations x JOIN production.work_orders w ON w.id=x.work_order_id
     JOIN sales.order_lines l ON l.id=w.order_line_id LEFT JOIN production.operation_types ot ON ot.id=x.operation_type_id
     LEFT JOIN external.process_types pt ON pt.id=x.process_type_id LEFT JOIN system.machines m ON m.id=x.machine_id`;
   const order=rev?'x.id DESC':'x.work_order_id DESC,x.step_no,x.id';
   return query(selection+(clauses.length?' WHERE '+clauses.join(' AND '):'')+' ORDER BY '+order+' LIMIT :limit OFFSET :offset',args,t);
  },
  // Fiyatsız geçmiş. Eski ayrıntı çağrısı ilk 100 satırı almaya devam eder.
  partOrders:(partId,transaction,{limit=100,offset=0,revision=null}={})=>query(`SELECT l.id::text AS id,o.id::text AS order_id,o.customer_po,o.work_order_number,o.status AS order_status,l.status,l.drawing_revision,
   l.quantity::text AS quantity,to_char(COALESCE(l.due_date,o.due_date),'YYYY-MM-DD') AS due_date,l.lot_no,
   (SELECT w.number FROM production.work_orders w WHERE w.order_line_id=l.id ORDER BY w.id DESC LIMIT 1) AS work_order
   FROM sales.order_lines l JOIN sales.orders o ON o.id=l.order_id WHERE l.part_id=CAST(:partId AS bigint) AND (CAST(:revision AS bigint) IS NULL OR l.part_revision_id=CAST(:revision AS bigint))
   ORDER BY o.confirmed_at DESC NULLS LAST,l.id DESC LIMIT :limit OFFSET :offset`,{partId,revision,limit,offset},transaction),
  // Parça kartını sürüm koşuluyla günceller.
  async updatePart(id,version,values,actorId,transaction) {
   const [row]=await write(`UPDATE production.parts SET name=:name,material_grade=:material_grade,material_size=:material_size,active=:active,is_critical=:is_critical,version=version+1,
    updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) AND version=:version RETURNING version`,{...values,id,version,actorId},transaction);
   return row??null;
  },
  // Müşteri + parça no listesine göre parça kartları (sipariş önerisi).
  findParts:(customerId,partNos,transaction)=>partNos.length?query(`SELECT id::text AS id,part_no,name,material_grade,material_size,active FROM production.parts
   WHERE customer_id=CAST(:customerId AS bigint) AND part_no IN (:partNos)`,{customerId,partNos},transaction):Promise.resolve([]),
  // Müşteri + parça no satırını kilitleyerek okur (yoksa null).
  async lockPartByNumber(customerId,partNo,transaction) {
   const [row]=await write(`SELECT id::text AS id,part_no,name,material_grade,material_size,active,version FROM production.parts
    WHERE customer_id=CAST(:customerId AS bigint) AND part_no=:partNo FOR UPDATE`,{customerId,partNo},transaction);
   return row??null;
  },
  // Parça kartı ekler; eşzamanlı eklemede kazanan kalır (null döner, çağıran kilitli okur).
  async insertPart({customerId,partNo,name,materialGrade,materialSize},actorId,transaction) {
   const [row]=await write(`INSERT INTO production.parts(created_by,updated_by,customer_id,part_no,name,material_grade,material_size)
    VALUES(:actorId,:actorId,CAST(:customerId AS bigint),:partNo,:name,:materialGrade,:materialSize) ON CONFLICT (customer_id,part_no) DO NOTHING
    RETURNING id::text AS id`,{customerId,partNo,name,materialGrade,materialSize,actorId},transaction);
   return row?.id??null;
  },
  // Malzeme önerisini son siparişin değeriyle günceller.
  async updatePartMaterial(id,{materialGrade,materialSize},actorId,transaction) {
   await write(`UPDATE production.parts SET material_grade=:materialGrade,material_size=:materialSize,version=version+1,updated_at=now(),updated_by=:actorId
    WHERE id=CAST(:id AS bigint) RETURNING id`,{id,materialGrade,materialSize,actorId},transaction);
  },
  // Revizyon (yoksa null). NULL revizyon "revizyonsuz" kayıttır.
  async findRevision(partId,revision,transaction) {
   const [row]=await query(`SELECT id::text AS id,status FROM production.part_revisions WHERE part_id=CAST(:partId AS bigint) AND revision IS NOT DISTINCT FROM CAST(:revision AS text) FOR SHARE`,
    {partId,revision},transaction);
   return row??null;
  },
  async insertRevision(partId,revision,actorId,transaction) {
   const [row]=await write(`INSERT INTO production.part_revisions(created_by,updated_by,part_id,revision) VALUES(:actorId,:actorId,CAST(:partId AS bigint),CAST(:revision AS text))
    RETURNING id::text AS id`,{partId,revision,actorId},transaction);
   return row.id;
  },
  // İş emri ekler.
  async insertWorkOrder({number,orderId,orderLineId,partRevisionId,quantity},actorId,transaction) {
   const [row]=await write(`INSERT INTO production.work_orders(created_by,updated_by,number,order_id,order_line_id,part_revision_id,quantity)
    VALUES(:actorId,:actorId,:number,CAST(:orderId AS bigint),CAST(:orderLineId AS bigint),CAST(:partRevisionId AS bigint),CAST(:quantity AS numeric))
    RETURNING id::text AS id`,{number,orderId,orderLineId,partRevisionId,quantity,actorId},transaction);
   return row.id;
  },
  // Kalemlerin açık iş emirlerini kilitleyerek okur.
  lockOpenWorkOrders:(orderLineIds,transaction)=>orderLineIds.length?write(`SELECT id::text AS id,number,status,order_line_id::text AS order_line_id FROM production.work_orders
   WHERE order_line_id IN (:orderLineIds) AND status<>'cancelled' ORDER BY number FOR UPDATE`,{orderLineIds},transaction):Promise.resolve([]),
  // Herhangi bir adımı başlamış iş emirleri (Adım 11; iptal kısıtı).
  startedWorkOrders:(ids,transaction)=>ids.length?query(`SELECT DISTINCT work_order_id::text AS id FROM production.work_order_operations
   WHERE work_order_id IN (:ids) AND status<>'planned' AND NOT skipped`,{ids},transaction):Promise.resolve([]),
  // Bitmiş ürün deposundan parça çekilmiş veya onay bekleyen isteği olan iş emirleri (K-132).
  finishedLinked:(ids,transaction)=>ids.length?query(`SELECT DISTINCT work_order_id::text AS id FROM stock.finished_requests WHERE work_order_id IN (:ids) AND status IN ('pending','approved')`,{ids},transaction):Promise.resolve([]),
  // İş emirlerini iptal eder.
  async cancelWorkOrders(ids,reason,actorId,transaction) {
   if(!ids.length) return;
   await write(`UPDATE production.work_orders SET status='cancelled',cancelled_at=now(),cancelled_by=:actorId,cancel_reason=:reason,version=version+1,updated_at=now(),updated_by=:actorId
    WHERE id IN (:ids) RETURNING id`,{ids,reason,actorId},transaction);
  },
  // Siparişin iş emirleri (sipariş ekranı için kısa).
  orderWorkOrders:(orderId,transaction)=>query(`SELECT id::text AS id,order_line_id::text AS order_line_id,number,status,is_urgent FROM production.work_orders
   WHERE order_id=CAST(:orderId AS bigint) ORDER BY number`,{orderId},transaction),
  // Gruplu iş emri listesi: süzgece uyan iş emri olan siparişler (sayfalı) ve bu siparişlerin bütün iş emirleri.
  dueSoonDays:transaction=>readSetting(db,'work_order_due_days',transaction),
  async listWorkOrderGroups(filter,transaction) {
   const where=[],replacements={limit:filter.limit,offset:filter.offset};
   if(filter.status==='open') where.push(`w.status IN ('planned','released')`);
   if(filter.status==='cancelled') where.push(`w.status='cancelled'`);
   if(filter.status==='completed') where.push(`w.status='completed'`);
   if(filter.urgent) where.push(`w.is_urgent AND w.status IN ('planned','released')`);
   if(filter.q){where.push('(w.number ILIKE :q OR o.customer_po ILIKE :q OR l.part_no ILIKE :q OR l.lot_no ILIKE :q OR c.code ILIKE :q OR pa.legal_name ILIKE :q)');replacements.q=likePattern(filter.q);}
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   const matched=`SELECT DISTINCT w.order_id FROM production.work_orders w JOIN sales.order_lines l ON l.id=w.order_line_id JOIN sales.orders o ON o.id=w.order_id
    JOIN sales.customers c ON c.id=o.customer_id JOIN accounting.parties pa ON pa.id=c.party_id ${sql}`;
   const groups=await query(`SELECT o.id::text AS order_id,o.work_order_number,o.customer_po,to_char(o.order_date,'YYYY-MM-DD') AS order_date,o.status AS order_status,
    c.code AS customer_code,pa.legal_name AS customer_name,
    COALESCE(bool_or(w.is_urgent AND w.status<>'cancelled'),false) AS has_urgent,to_char(min(COALESCE(l.due_date,o.due_date)) FILTER (WHERE w.status<>'cancelled'),'YYYY-MM-DD') AS nearest_due
    FROM (${matched}) m JOIN sales.orders o ON o.id=m.order_id JOIN production.work_orders w ON w.order_id=o.id JOIN sales.order_lines l ON l.id=w.order_line_id
    JOIN sales.customers c ON c.id=o.customer_id JOIN accounting.parties pa ON pa.id=c.party_id
    GROUP BY o.id,c.code,pa.legal_name ORDER BY has_urgent DESC,min(COALESCE(l.due_date,o.due_date)) FILTER (WHERE w.status<>'cancelled') ASC NULLS LAST,o.work_order_number
    LIMIT :limit OFFSET :offset`,replacements,transaction);
   const [{total,active_count,overdue_count}]=await query(`SELECT count(DISTINCT w.order_id)::int AS total,
    count(*) FILTER (WHERE w.status IN ('planned','released'))::int AS active_count,
    count(*) FILTER (WHERE w.status IN ('planned','released') AND COALESCE(l.due_date,o.due_date) <
      (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Istanbul')::date)::int AS overdue_count
    FROM production.work_orders w JOIN sales.order_lines l ON l.id=w.order_line_id JOIN sales.orders o ON o.id=w.order_id
    JOIN sales.customers c ON c.id=o.customer_id JOIN accounting.parties pa ON pa.id=c.party_id ${sql}`,replacements,transaction);
   const ids=groups.map(group=>group.order_id);
   const rows=ids.length?await query(`SELECT ${WORK_ORDER_COLUMNS} FROM production.work_orders w JOIN sales.order_lines l ON l.id=w.order_line_id
    WHERE w.order_id IN (:ids) ORDER BY w.number`,{ids},transaction):[];
   return {groups,rows,total,active_count,overdue_count};
  },
  // Tek iş emri (sipariş ve müşteri bilgisiyle; lock ile satır kilitlenir).
  async getWorkOrder(id,transaction,{lock=false}={}) {
   if(lock) await write('SELECT id FROM production.work_orders WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},transaction);
   const [row]=await query(`SELECT ${WORK_ORDER_COLUMNS},o.work_order_number,o.customer_po,c.code AS customer_code,pa.legal_name AS customer_name
    FROM production.work_orders w JOIN sales.order_lines l ON l.id=w.order_line_id JOIN sales.orders o ON o.id=w.order_id
    JOIN sales.customers c ON c.id=o.customer_id JOIN accounting.parties pa ON pa.id=c.party_id WHERE w.id=CAST(:id AS bigint)`,{id},transaction);
   return row??null;
  },
  // Acil işareti (sürüm koşuluyla, yalnız planlanmış iş emri).
  async setUrgent(id,version,{urgent,note},actorId,transaction) {
   const [row]=await write(`UPDATE production.work_orders SET is_urgent=:urgent,urgent_note=:note,version=version+1,updated_at=now(),updated_by=:actorId
    WHERE id=CAST(:id AS bigint) AND version=:version AND status IN ('planned','released') RETURNING version`,{id,version,urgent,note,actorId},transaction);
   return row??null;
  },
 };
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: production modülü / repository (Adım 09): production.parts, part_revisions, work_orders.
 * İş emri termin, kafile no, malzeme ve dış prosesleri sipariş kaleminden okur (JOIN; tek kaynak). Etkin termin =
 * COALESCE(kalem termini, sipariş termini). Sipariş, müşteri ve
 * dış proses türü tabloları yalnız gösterim için okunur; bu tablolara buradan yazılmaz. Gruplu liste: süzgece uyan iş emri
 * olan siparişler sayfalanır (acil olan önce, sonra en yakın termin), her grubun bütün iş emirleri (iptaller dahil) döner.
 */
