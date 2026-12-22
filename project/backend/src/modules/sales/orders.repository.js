// Ham SQL sonuç tipi.
import { QueryTypes } from 'sequelize';
// Etkin transaction denetimi.
import { requireTransaction } from '../../core/transaction.js';
// LIKE özel karakter kaçışı.
import { likePattern } from '../../core/validation.js';
// Audit yazıcı.
import { appendAudit } from '../../core/audit/append.js';
// İstanbul takvim günü.
const TODAY=`(now() AT TIME ZONE 'Europe/Istanbul')::date`;
// Açık kalemlerin toplamı (iptal edilen kalem toplama girmez).
const SUBTOTAL=`(SELECT COALESCE(sum(round(l.quantity*l.unit_price,2)),0) FROM sales.order_lines l WHERE l.order_id=o.id AND l.status<>'cancelled')`;
// Başlık sütunları.
const ORDER_COLUMNS=`o.id::text AS id,o.customer_po,to_char(o.order_date,'YYYY-MM-DD') AS order_date,
 to_char(o.due_date,'YYYY-MM-DD') AS due_date,to_char(o.original_due_date,'YYYY-MM-DD') AS original_due_date,o.currency,o.vat_rate::text AS vat_rate,o.delivery_place,o.freight_by,
 o.payment_terms,o.notes,o.status,o.work_order_number,o.confirmed_at,o.confirmed_by::text AS confirmed_by,cu.full_name AS confirmed_by_name,
 o.cancelled_at,o.cancelled_by::text AS cancelled_by,xu.full_name AS cancelled_by_name,o.cancel_reason,o.version,o.created_at,o.updated_at,
 o.customer_id::text AS customer_id,c.code AS customer_code,p.legal_name AS customer_name,p.active AS customer_active,
 o.quote_id::text AS quote_id,q.number AS quote_number,q.revision AS quote_revision,q.status AS quote_status,
 c.party_id::text AS customer_party_id,q.contact_name AS quote_contact_name,q.contact_email AS quote_contact_email,
 (SELECT count(*)::int FROM sales.order_lines l WHERE l.order_id=o.id AND l.status<>'cancelled') AS line_count,
 (SELECT to_char(min(COALESCE(l.due_date,o.due_date)),'YYYY-MM-DD') FROM sales.order_lines l WHERE l.order_id=o.id AND l.status='open') AS nearest_due,
 ${SUBTOTAL}::text AS subtotal,round(${SUBTOTAL}*o.vat_rate/100,2)::text AS vat_amount,(${SUBTOTAL}+round(${SUBTOTAL}*o.vat_rate/100,2))::text AS total`;
const ORDER_FROM=`sales.orders o JOIN sales.customers c ON c.id=o.customer_id JOIN accounting.parties p ON p.id=c.party_id JOIN sales.quotes q ON q.id=o.quote_id
 LEFT JOIN system.users cu ON cu.id=o.confirmed_by LEFT JOIN system.users xu ON xu.id=o.cancelled_by`;
// Kalem sütunları: dış prosesler, iş emri, teklif adedi, başka siparişlerdeki adet, kafile tekrarı.
const LINE_COLUMNS=`l.id::text AS id,l.line_no,l.quote_line_id::text AS quote_line_id,l.part_no,l.description,l.drawing_revision,l.part_id::text AS part_id,
 l.part_revision_id::text AS part_revision_id,l.quantity::text AS quantity,l.unit_price::text AS unit_price,round(l.quantity*l.unit_price,2)::text AS line_total,
 to_char(l.original_due_date,'YYYY-MM-DD') AS original_due_date,to_char(l.due_date,'YYYY-MM-DD') AS due_date,
 to_char(COALESCE(l.due_date,o.due_date),'YYYY-MM-DD') AS effective_due_date,to_char(COALESCE(l.original_due_date,o.original_due_date),'YYYY-MM-DD') AS effective_original_due_date,l.lot_no,l.material_grade,l.material_standard,l.material_size,l.customer_inspection_required,l.status,
 l.cancelled_at,l.cancel_reason,ql.quantity::text AS quote_quantity,
 (SELECT COALESCE(sum(l2.quantity),0)::text FROM sales.order_lines l2 JOIN sales.orders o2 ON o2.id=l2.order_id
  WHERE l2.quote_line_id=l.quote_line_id AND l2.order_id<>l.order_id AND l2.status<>'cancelled' AND o2.status<>'cancelled') AS ordered_elsewhere,
 (l.lot_no IS NOT NULL AND EXISTS (SELECT 1 FROM sales.order_lines l3 JOIN sales.orders o3 ON o3.id=l3.order_id WHERE l3.id<>l.id AND l3.status<>'cancelled'
  AND o3.status<>'cancelled' AND o3.customer_id=o.customer_id AND l3.part_no=l.part_no AND lower(l3.lot_no)=lower(l.lot_no))) AS lot_no_reused,
 COALESCE((SELECT json_agg(json_build_object('process_type_id',x.process_type_id::text,'name',t.name,'active',t.active,'stage',x.stage,'standard',x.standard,'notes',x.notes) ORDER BY x.sort_order)
  FROM sales.order_line_processes x JOIN external.process_types t ON t.id=x.process_type_id WHERE x.order_line_id=l.id),'[]'::json) AS processes,
 (SELECT json_build_object('id',w.id::text,'number',w.number,'status',w.status,'is_urgent',w.is_urgent) FROM production.work_orders w
  WHERE w.order_line_id=l.id ORDER BY w.id DESC LIMIT 1) AS work_order`;
// Sipariş veri erişimi.
export function createOrdersRepository(db) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 return {
  transaction:work=>db.transaction(work),
  audit:(entry,transaction)=>appendAudit(transaction,entry),
  // İstanbul günü.
  async today(transaction) {
   const [row]=await query(`SELECT to_char(${TODAY},'YYYY-MM-DD') AS date`,{},transaction);
   return row.date;
  },
  // Sayfalı liste.
  async listOrders(filter,transaction) {
   const where=[],replacements={limit:filter.limit,offset:filter.offset};
   if(filter.q){where.push(`(o.customer_po ILIKE :q OR o.work_order_number ILIKE :q OR p.legal_name ILIKE :q OR c.code ILIKE :q OR q.number ILIKE :q
    OR EXISTS (SELECT 1 FROM sales.order_lines l WHERE l.order_id=o.id AND (l.part_no ILIKE :q OR l.lot_no ILIKE :q)))`);replacements.q=likePattern(filter.q);}
   if(filter.customerId){where.push('o.customer_id=CAST(:customerId AS bigint)');replacements.customerId=filter.customerId;}
   if(filter.status){where.push('o.status=:status');replacements.status=filter.status;}
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   const items=await query(`SELECT ${ORDER_COLUMNS} FROM ${ORDER_FROM} ${sql} ORDER BY o.id DESC LIMIT :limit OFFSET :offset`,replacements,transaction);
   const [{total}]=await query(`SELECT count(*)::int AS total FROM sales.orders o JOIN sales.customers c ON c.id=o.customer_id JOIN accounting.parties p ON p.id=c.party_id
    JOIN sales.quotes q ON q.id=o.quote_id ${sql}`,replacements,transaction);
   return {items,total};
  },
  // Başlık (lock ile satır kilitlenir).
  async getOrder(id,transaction,{lock=false}={}) {
   if(lock) await write('SELECT id FROM sales.orders WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},transaction);
   const [row]=await query(`SELECT ${ORDER_COLUMNS} FROM ${ORDER_FROM} WHERE o.id=CAST(:id AS bigint)`,{id},transaction);
   return row??null;
  },
  // Kalemler (sıra numarasına göre).
  getLines:(orderId,transaction)=>query(`SELECT ${LINE_COLUMNS} FROM sales.order_lines l JOIN sales.orders o ON o.id=l.order_id JOIN sales.quote_lines ql ON ql.id=l.quote_line_id
   WHERE l.order_id=CAST(:orderId AS bigint) ORDER BY l.line_no`,{orderId},transaction),
  // Güncelleme için kalemleri kilitleyerek okur (ham değerler ve dış prosesler).
  lockLines:(orderId,transaction)=>write(`SELECT l.id::text AS id,l.line_no,l.quote_line_id::text AS quote_line_id,l.part_no,l.description,l.drawing_revision,
   l.quantity::text AS quantity,l.unit_price::text AS unit_price,to_char(l.due_date,'YYYY-MM-DD') AS due_date,l.lot_no,l.material_grade,l.material_standard,l.material_size,l.customer_inspection_required,l.status,
   COALESCE((SELECT json_agg(json_build_object('process_type_id',x.process_type_id::text,'stage',x.stage,'standard',x.standard,'notes',x.notes) ORDER BY x.sort_order)
    FROM sales.order_line_processes x WHERE x.order_line_id=l.id),'[]'::json) AS processes
   FROM sales.order_lines l WHERE l.order_id=CAST(:orderId AS bigint) ORDER BY l.line_no FOR UPDATE`,{orderId},transaction),
  // Teklifin kalemleri (sipariş kalemine kopyalanacak alanlar).
  quoteLines:(quoteId,transaction)=>query(`SELECT id::text AS id,line_no,part_no,description,drawing_revision,material_grade,material_size,quantity::text AS quantity,unit_price::text AS unit_price
   FROM sales.quote_lines WHERE quote_id=CAST(:quoteId AS bigint) ORDER BY line_no`,{quoteId},transaction),
  // Teklif başlığı (dönüşüm için; satır paylaşımlı kilitlenir: eşzamanlı revizyon/iptal beklenir).
  async lockQuote(quoteId,transaction) {
   const [row]=await write(`SELECT q.id::text AS id,q.number,q.status,q.customer_id::text AS customer_id,q.currency,q.vat_rate::text AS vat_rate,q.delivery_place,q.freight_by,
    q.payment_terms,p.active AS customer_active FROM sales.quotes q JOIN sales.customers c ON c.id=q.customer_id JOIN accounting.parties p ON p.id=c.party_id
    WHERE q.id=CAST(:quoteId AS bigint) FOR SHARE OF q`,{quoteId},transaction);
   return row??null;
  },
  // Aynı müşteri ve parça no için son onaylı siparişteki dış prosesler (yalnız etkin türler; öneri).
  async lastProcesses(customerId,partNos,transaction) {
   if(!partNos.length) return new Map();
   const rows=await query(`SELECT DISTINCT ON (l.part_no) l.part_no,
     (SELECT json_agg(json_build_object('process_type_id',x.process_type_id::text,'stage',x.stage,'standard',x.standard,'notes',x.notes) ORDER BY x.sort_order)
      FROM sales.order_line_processes x JOIN external.process_types t ON t.id=x.process_type_id WHERE x.order_line_id=l.id AND t.active) AS processes
    FROM sales.order_lines l JOIN sales.orders o ON o.id=l.order_id
    WHERE o.customer_id=CAST(:customerId AS bigint) AND l.part_no IN (:partNos) AND o.status IN ('confirmed','completed') AND l.status<>'cancelled'
     AND EXISTS (SELECT 1 FROM sales.order_line_processes x WHERE x.order_line_id=l.id)
    ORDER BY l.part_no,o.confirmed_at DESC,l.id DESC`,{customerId,partNos},transaction);
   return new Map(rows.map(row=>[row.part_no,row.processes??[]]));
  },
  // Sipariş başlığı ekler.
  async insertOrder(values,transaction) {
   const [row]=await write(`INSERT INTO sales.orders(created_by,updated_by,customer_id,quote_id,customer_po,order_date,currency,vat_rate,delivery_place,freight_by,payment_terms)
    VALUES(:actorId,:actorId,CAST(:customerId AS bigint),CAST(:quoteId AS bigint),:customer_po,CAST(:order_date AS date),:currency,CAST(:vat_rate AS numeric),
    :delivery_place,:freight_by,:payment_terms) RETURNING id::text AS id`,values,transaction);
   return row.id;
  },
  // Taslak başlığı (sürüm koşuluyla; version her zaman artar: kalem değişikliği de sürüm sayılır).
  async updateHeader(id,version,header,actorId,transaction) {
   const [row]=await write(`UPDATE sales.orders SET customer_po=:customer_po,order_date=CAST(:order_date AS date),due_date=CAST(:due_date AS date),delivery_place=:delivery_place,freight_by=:freight_by,
    payment_terms=:payment_terms,notes=:notes,version=version+1,updated_at=now(),updated_by=:actorId
    WHERE id=CAST(:id AS bigint) AND version=:version AND status='draft' RETURNING version`,{...header,id,version,actorId},transaction);
   return row??null;
  },
  // Kalem düzeyindeki değişikliklerde sipariş sürümü artar (eski ekran üzerine yazamasın).
  async bumpVersion(id,version,actorId,transaction) {
   const [row]=await write(`UPDATE sales.orders SET version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) AND version=:version RETURNING version`,
    {id,version,actorId},transaction);
   return row??null;
  },
  // Onay: iş emri numarası ve onaylayan.
  async confirm(id,version,workOrderNumber,actorId,transaction) {
   const [row]=await write(`UPDATE sales.orders SET status='confirmed',work_order_number=:workOrderNumber,confirmed_at=now(),confirmed_by=:actorId,original_due_date=due_date,version=version+1,
    updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) AND version=:version AND status='draft' RETURNING version`,{id,version,workOrderNumber,actorId},transaction);
   return row??null;
  },
  // İptal (taslak veya onaylı).
  async cancel(id,version,reason,actorId,transaction) {
   const [row]=await write(`UPDATE sales.orders SET status='cancelled',cancelled_at=now(),cancelled_by=:actorId,cancel_reason=:reason,version=version+1,updated_at=now(),updated_by=:actorId
    WHERE id=CAST(:id AS bigint) AND (CAST(:version AS int) IS NULL OR version=CAST(:version AS int)) AND status IN ('draft','confirmed') RETURNING version`,
    {id,version,reason,actorId},transaction);
   return row??null;
  },
  // Kalem ekler.
  async insertLine(orderId,line,actorId,transaction) {
   const [row]=await write(`INSERT INTO sales.order_lines(created_by,updated_by,order_id,line_no,quote_line_id,part_no,description,drawing_revision,quantity,unit_price,
    due_date,lot_no,material_grade,material_standard,material_size,customer_inspection_required) VALUES(:actorId,:actorId,CAST(:orderId AS bigint),:line_no,CAST(:quote_line_id AS bigint),:part_no,:description,:drawing_revision,
    CAST(:quantity AS numeric),CAST(:unit_price AS numeric),CAST(:due_date AS date),:lot_no,:material_grade,:material_standard,:material_size,:customer_inspection_required) RETURNING id::text AS id`,
    {...line,orderId,actorId},transaction);
   return row.id;
  },
  // Taslak kalemini günceller.
  async updateLine(line,actorId,transaction) {
   await write(`UPDATE sales.order_lines SET line_no=:line_no,quantity=CAST(:quantity AS numeric),due_date=CAST(:due_date AS date),lot_no=:lot_no,material_grade=:material_grade,
    material_standard=:material_standard,material_size=:material_size,customer_inspection_required=:customer_inspection_required,version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,{...line,actorId},transaction);
  },
  // Onaylı kalemin üretim bilgileri (kafile, malzeme).
  async updateLineInfo(id,info,actorId,transaction) {
   await write(`UPDATE sales.order_lines SET lot_no=:lot_no,material_grade=:material_grade,material_standard=:material_standard,material_size=:material_size,customer_inspection_required=:customer_inspection_required,version=version+1,updated_at=now(),updated_by=:actorId
    WHERE id=CAST(:id AS bigint) RETURNING id`,{...info,id,actorId},transaction);
  },
  // Onayda: parça bağı ve ilk termin.
  async setLinePart(id,{partId,partRevisionId},actorId,transaction) {
   await write(`UPDATE sales.order_lines SET part_id=CAST(:partId AS bigint),part_revision_id=CAST(:partRevisionId AS bigint),original_due_date=due_date,version=version+1,
    updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,{id,partId,partRevisionId,actorId},transaction);
  },
  // Sipariş termini değişikliği (sürüm koşuluyla; ilk termin korunur).
  // Sonradan gelen PO (K-105): yalnız boşken yazılır.
  async setCustomerPo(id,version,customerPo,actorId,transaction) {
   const [row]=await write(`UPDATE sales.orders SET customer_po=:customerPo,version=version+1,updated_at=now(),updated_by=:actorId
    WHERE id=CAST(:id AS bigint) AND version=:version AND customer_po IS NULL RETURNING version`,{id,version,customerPo,actorId},transaction);
   return row??null;
  },
  async changeOrderDue(id,version,dueDate,actorId,transaction) {
   const [row]=await write(`UPDATE sales.orders SET due_date=CAST(:dueDate AS date),version=version+1,updated_at=now(),updated_by=:actorId
    WHERE id=CAST(:id AS bigint) AND version=:version AND status='confirmed' RETURNING version`,{id,version,dueDate,actorId},transaction);
   return row??null;
  },
  // Kalem termini değişikliği (null = sipariş terminine uyar; ilk termin korunur).
  async changeDue(id,dueDate,actorId,transaction) {
   await write(`UPDATE sales.order_lines SET due_date=CAST(:dueDate AS date),version=version+1,updated_at=now(),updated_by=:actorId WHERE id=CAST(:id AS bigint) RETURNING id`,
    {id,dueDate,actorId},transaction);
  },
  // Kalem iptali.
  async cancelLines(ids,reason,actorId,transaction) {
   if(!ids.length) return;
   await write(`UPDATE sales.order_lines SET status='cancelled',cancelled_at=now(),cancelled_by=:actorId,cancel_reason=:reason,version=version+1,updated_at=now(),updated_by=:actorId
    WHERE id IN (:ids) AND status='open' RETURNING id`,{ids,reason,actorId},transaction);
  },
  // Taslak kalemini dış prosesleriyle siler.
  async deleteLine(id,transaction) {
   await write('DELETE FROM sales.order_line_processes WHERE order_line_id=CAST(:id AS bigint) RETURNING id',{id},transaction);
   await write('DELETE FROM sales.order_lines WHERE id=CAST(:id AS bigint) RETURNING id',{id},transaction);
  },
  // Kalemin dış proseslerini bütünüyle yeniden yazar.
  async replaceProcesses(lineId,processes,actorId,transaction) {
   await write('DELETE FROM sales.order_line_processes WHERE order_line_id=CAST(:lineId AS bigint) RETURNING id',{lineId},transaction);
   for(const [index,item] of processes.entries())
    await write(`INSERT INTO sales.order_line_processes(created_by,updated_by,order_line_id,sort_order,stage,process_type_id,standard,notes)
     VALUES(:actorId,:actorId,CAST(:lineId AS bigint),:sort,:stage,CAST(:process_type_id AS bigint),:standard,:notes) RETURNING id`,{...item,standard:item.standard??null,sort:index+1,lineId,actorId},transaction);
  },
  // Teklife bağlı siparişler (teklif ekranı için).
  ordersForQuote:(quoteId,transaction)=>query(`SELECT o.id::text AS id,o.customer_po,o.work_order_number,o.status FROM sales.orders o
   WHERE o.quote_id=CAST(:quoteId AS bigint) ORDER BY o.id`,{quoteId},transaction),
 };
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: sales modülü / sipariş repository (Adım 09).
 * Tutarlar PostgreSQL NUMERIC ile hesaplanır ve string döner; iptal edilen kalem toplama girmez. Kalem satırı teklif adedini,
 * aynı teklif kaleminin diğer (iptal olmayan) siparişlerdeki toplamını ve kafile no tekrarını (aynı müşteri + parça no) taşır;
 * bunlar ekranda uyarıdır, engel değildir. İş emri numarası ve parça kartı production modülünün işlemleriyle yazılır;
 * production tabloları burada yalnız gösterim için okunur.
 */
