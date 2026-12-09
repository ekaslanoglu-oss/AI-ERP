// Ham SQL sonuç tipi.
import { QueryTypes } from 'sequelize';
// Etkin transaction denetimi.
import { requireTransaction } from '../../core/transaction.js';
// LIKE özel karakter kaçışı.
import { likePattern } from '../../core/validation.js';
// Audit yazıcı.
import { appendAudit } from '../../core/audit/append.js';
// İstanbul takvim günü (DB UTC çalışır; teklif tarihi, numara yılı ve süre dolma bu güne göre).
const TODAY=`(now() AT TIME ZONE 'Europe/Istanbul')::date`;
// Kalemin birim maliyeti: doğrudan maliyet (adet başı satırlar + parti satırları / adet) × (1 + genel gider yüzdeleri / 100).
// Maliyet satırı yoksa NULL.
const UNIT_COST=`(SELECT sum(CASE WHEN c.basis='per_piece' THEN c.quantity*c.unit_cost WHEN c.basis='per_lot' THEN c.quantity*c.unit_cost/l.quantity ELSE 0 END)
 *(1+COALESCE(sum(CASE WHEN c.basis='percent' THEN c.quantity ELSE 0 END),0)/100)
 FROM sales.quote_cost_components c WHERE c.quote_line_id=l.id)`;
// Teklif toplamları: satır toplamı kuruşa yuvarlanır, KDV ara toplamdan hesaplanır.
const TOTALS=`(SELECT COALESCE(sum(round(l.quantity*l.unit_price,2)),0) FROM sales.quote_lines l WHERE l.quote_id=q.id)`;
// Başlık sütunları (müşteri ve hazırlayan bilgisiyle).
const QUOTE_COLUMNS=`q.id::text AS id,q.number,q.year,q.sequence,q.revision,q.status,q.currency,q.vat_rate::text AS vat_rate,q.validity_days,
 to_char(q.quote_date,'YYYY-MM-DD') AS quote_date,to_char(q.valid_until,'YYYY-MM-DD') AS valid_until,q.lead_time_value,q.lead_time_unit,q.delivery_place,
 q.freight_by,q.payment_terms,q.customer_rfq_no,q.contact_name,q.contact_email,q.notes,q.prepared_by::text AS prepared_by,pu.full_name AS prepared_by_name,
 q.decided_at,q.decided_by::text AS decided_by,du.full_name AS decided_by_name,q.decision_reference,q.decision_reason,q.version,q.created_at,q.updated_at,
 q.customer_id::text AS customer_id,c.code AS customer_code,c.party_id::text AS customer_party_id,c.payment_term_days AS customer_payment_term_days,
 p.legal_name AS customer_name,p.active AS customer_active,
 (q.status='sent' AND q.valid_until<${TODAY}) AS expired,
 (SELECT count(*)::int FROM sales.quote_lines l WHERE l.quote_id=q.id) AS line_count,
 ${TOTALS}::text AS subtotal,round(${TOTALS}*q.vat_rate/100,2)::text AS vat_amount,(${TOTALS}+round(${TOTALS}*q.vat_rate/100,2))::text AS total`;
const QUOTE_FROM=`sales.quotes q JOIN sales.customers c ON c.id=q.customer_id JOIN accounting.parties p ON p.id=c.party_id
 JOIN system.users pu ON pu.id=q.prepared_by LEFT JOIN system.users du ON du.id=q.decided_by`;
// Kalem sütunları: hesaplanan satır toplamı, birim maliyet, önerilen fiyat ve maliyet satırları.
const LINE_COLUMNS=`l.id::text AS id,l.line_no,l.part_no,l.description,l.drawing_revision,l.material_grade,l.material_size,l.quantity::text AS quantity,l.unit_price::text AS unit_price,
 l.price_source,l.margin_percent::text AS margin_percent,round(l.quantity*l.unit_price,2)::text AS line_total,
 round(${UNIT_COST},4)::text AS unit_cost,
 (SELECT COALESCE(sum(ol.quantity),0)::text FROM sales.order_lines ol JOIN sales.orders o ON o.id=ol.order_id
  WHERE ol.quote_line_id=l.id AND ol.status<>'cancelled' AND o.status<>'cancelled') AS ordered_quantity,
 CASE WHEN l.margin_percent IS NULL THEN NULL ELSE round(${UNIT_COST}*(1+l.margin_percent/100),2)::text END AS suggested_unit_price,
 COALESCE((SELECT json_agg(json_build_object('kind',c.kind,'description',c.description,'basis',c.basis,'quantity',c.quantity::text,'unit_cost',c.unit_cost::text,
  'amount',CASE WHEN c.basis='percent' THEN NULL ELSE round(c.quantity*c.unit_cost,4)::text END) ORDER BY c.sort_order) FROM sales.quote_cost_components c WHERE c.quote_line_id=l.id),'[]'::json) AS cost_components`;
// Teklif veri erişimi.
export function createQuotesRepository(db) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 return {
  transaction:work=>db.transaction(work),
  // İstanbul günü, yılı ve (gün sayısı verilirse) geçerlilik bitişi.
  async today(transaction,validityDays=0) {
   const [row]=await query(`SELECT to_char(${TODAY},'YYYY-MM-DD') AS date,extract(year FROM ${TODAY})::int AS year,
    to_char(${TODAY}+CAST(:days AS int),'YYYY-MM-DD') AS valid_until`,{days:validityDays},transaction);
   return row;
  },
  // Sayfalı liste.
  async listQuotes(filter,transaction) {
   const where=[],replacements={limit:filter.limit,offset:filter.offset};
   if(filter.q){where.push('(q.number ILIKE :q OR p.legal_name ILIKE :q OR c.code ILIKE :q OR q.customer_rfq_no ILIKE :q)');replacements.q=likePattern(filter.q);}
   if(filter.customerId){where.push('q.customer_id=CAST(:customerId AS bigint)');replacements.customerId=filter.customerId;}
   if(filter.status){where.push('q.status=:status');replacements.status=filter.status;}
   if(filter.year){where.push('q.year=:year');replacements.year=filter.year;}
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   const items=await query(`SELECT ${QUOTE_COLUMNS} FROM ${QUOTE_FROM} ${sql} ORDER BY q.id DESC LIMIT :limit OFFSET :offset`,replacements,transaction);
   const [{total}]=await query(`SELECT count(*)::int AS total FROM sales.quotes q JOIN sales.customers c ON c.id=q.customer_id JOIN accounting.parties p ON p.id=c.party_id ${sql}`,replacements,transaction);
   return {items,total};
  },
  // Başlık (lock ile satır kilitlenir).
  async getQuote(id,transaction,{lock=false}={}) {
   if(lock) await write('SELECT id FROM sales.quotes WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},transaction);
   const [row]=await query(`SELECT ${QUOTE_COLUMNS} FROM ${QUOTE_FROM} WHERE q.id=CAST(:id AS bigint)`,{id},transaction);
   return row??null;
  },
  // Kalemler (sıra numarasına göre).
  getLines:(quoteId,transaction)=>query(`SELECT ${LINE_COLUMNS} FROM sales.quote_lines l WHERE l.quote_id=CAST(:quoteId AS bigint) ORDER BY l.line_no`,{quoteId},transaction),
  // Güncelleme için kalemleri kilitleyerek okur (ham değerler).
  lockLines:(quoteId,transaction)=>write(`SELECT id::text AS id,line_no,part_no,description,drawing_revision,material_grade,material_size,quantity::text AS quantity,unit_price::text AS unit_price,
   price_source,margin_percent::text AS margin_percent,
   COALESCE((SELECT json_agg(json_build_object('kind',c.kind,'description',c.description,'basis',c.basis,'quantity',c.quantity::text,'unit_cost',c.unit_cost::text)
    ORDER BY c.sort_order) FROM sales.quote_cost_components c WHERE c.quote_line_id=l.id),'[]'::json) AS cost_components
   FROM sales.quote_lines l WHERE quote_id=CAST(:quoteId AS bigint) ORDER BY line_no FOR UPDATE`,{quoteId},transaction),
  // Teklif başlığı ekler.
  async insertQuote(values,transaction) {
   const [row]=await write(`INSERT INTO sales.quotes(created_by,updated_by,customer_id,number,year,sequence,currency,vat_rate,validity_days,lead_time_value,lead_time_unit,
    delivery_place,freight_by,payment_terms,customer_rfq_no,contact_name,contact_email,notes,prepared_by)
    VALUES(:actorId,:actorId,CAST(:customerId AS bigint),:number,:year,:sequence,:currency,CAST(:vat_rate AS numeric),:validity_days,:lead_time_value,:lead_time_unit,
    :delivery_place,:freight_by,:payment_terms,:customer_rfq_no,:contact_name,:contact_email,:notes,:actorId) RETURNING id::text AS id`,values,transaction);
   return row.id;
  },
  // Taslak başlığını sürüm koşuluyla günceller (version her zaman artar: kalem değişikliği de sürüm sayılır).
  async updateHeader(id,version,header,actorId,transaction) {
   const [row]=await write(`UPDATE sales.quotes SET currency=:currency,vat_rate=CAST(:vat_rate AS numeric),validity_days=:validity_days,lead_time_value=:lead_time_value,
    lead_time_unit=:lead_time_unit,delivery_place=:delivery_place,freight_by=:freight_by,payment_terms=:payment_terms,customer_rfq_no=:customer_rfq_no,
    contact_name=:contact_name,contact_email=:contact_email,notes=:notes,version=version+1,updated_at=now(),updated_by=:actorId
    WHERE id=CAST(:id AS bigint) AND version=:version AND status='draft' RETURNING version`,{...header,id,version,actorId},transaction);
   return row??null;
  },
  // Durum geçişi (gönder/revize/kabul/ret/iptal); izinli önceki durumlar ve sürüm koşuluyla.
  async transition(id,version,from,fields,actorId,transaction) {
   const sets=['status=:status','version=version+1','updated_at=now()','updated_by=:actorId'],replacements={id,version,from,actorId,status:fields.status};
   if(fields.revisionIncrement) sets.push('revision=revision+1');
   if(fields.stampDate) sets.push(`quote_date=${TODAY}`,`valid_until=${TODAY}+validity_days`);
   if(fields.clearDate) sets.push('quote_date=NULL','valid_until=NULL');
   if(fields.decide) {sets.push('decided_at=now()','decided_by=:actorId','decision_reference=:reference','decision_reason=:reason');Object.assign(replacements,{reference:fields.reference??null,reason:fields.reason??null});}
   if(fields.clearDecision) sets.push('decided_at=NULL','decided_by=NULL','decision_reference=NULL','decision_reason=NULL');
   const [row]=await write(`UPDATE sales.quotes SET ${sets.join(',')} WHERE id=CAST(:id AS bigint) AND version=:version AND status IN (:from)
    RETURNING version,revision`,replacements,transaction);
   return row??null;
  },
  // Kalem ekler.
  async insertLine(quoteId,line,actorId,transaction) {
   const [row]=await write(`INSERT INTO sales.quote_lines(created_by,updated_by,quote_id,line_no,part_no,description,drawing_revision,material_grade,material_size,quantity,unit_price,price_source,margin_percent)
    VALUES(:actorId,:actorId,CAST(:quoteId AS bigint),:line_no,:part_no,:description,:drawing_revision,:material_grade,:material_size,CAST(:quantity AS numeric),CAST(:unit_price AS numeric),:price_source,
    CAST(:margin_percent AS numeric)) RETURNING id::text AS id`,{...line,unit_price:line.unit_price??'0',quoteId,actorId},transaction);
   return row.id;
  },
  // Kalemi günceller.
  async updateLine(line,actorId,transaction) {
   await write(`UPDATE sales.quote_lines SET line_no=:line_no,part_no=:part_no,description=:description,drawing_revision=:drawing_revision,material_grade=:material_grade,material_size=:material_size,quantity=CAST(:quantity AS numeric),
    unit_price=CAST(:unit_price AS numeric),price_source=:price_source,margin_percent=CAST(:margin_percent AS numeric),version=version+1,updated_at=now(),updated_by=:actorId
    WHERE id=CAST(:id AS bigint) RETURNING id`,{...line,actorId},transaction);
  },
  // Kalemi maliyet satırlarıyla birlikte siler (yalnız taslakta çağrılır).
  async deleteLine(lineId,transaction) {
   await write('DELETE FROM sales.quote_cost_components WHERE quote_line_id=CAST(:lineId AS bigint) RETURNING id',{lineId},transaction);
   await write('DELETE FROM sales.quote_lines WHERE id=CAST(:lineId AS bigint) RETURNING id',{lineId},transaction);
  },
  // Kalemin maliyet satırlarını bütünüyle yeniden yazar.
  async replaceComponents(lineId,components,actorId,transaction) {
   await write('DELETE FROM sales.quote_cost_components WHERE quote_line_id=CAST(:lineId AS bigint) RETURNING id',{lineId},transaction);
   for(const [index,item] of components.entries())
    await write(`INSERT INTO sales.quote_cost_components(created_by,updated_by,quote_line_id,sort_order,kind,description,basis,quantity,unit_cost)
     VALUES(:actorId,:actorId,CAST(:lineId AS bigint),:sort,:kind,:description,:basis,CAST(:quantity AS numeric),CAST(:unit_cost AS numeric)) RETURNING id`,
     {...item,sort:index+1,lineId,actorId},transaction);
  },
  // Hesaplanan fiyatlı kalemlerin birim fiyatını maliyet satırları ve kâr oranından yeniden hesaplar; eksik kalem varsa sayısını döner.
  async recalculate(quoteId,transaction) {
   await write(`UPDATE sales.quote_lines l SET unit_price=round(${UNIT_COST}*(1+l.margin_percent/100),2)
    WHERE l.quote_id=CAST(:quoteId AS bigint) AND l.price_source='calculated' AND l.margin_percent IS NOT NULL
     AND EXISTS (SELECT 1 FROM sales.quote_cost_components c WHERE c.quote_line_id=l.id) RETURNING l.id`,{quoteId},transaction);
   const [row]=await query(`SELECT count(*)::int AS incomplete FROM sales.quote_lines l WHERE l.quote_id=CAST(:quoteId AS bigint) AND l.price_source='calculated'
    AND (l.margin_percent IS NULL OR NOT EXISTS (SELECT 1 FROM sales.quote_cost_components c WHERE c.quote_line_id=l.id))`,{quoteId},transaction);
   return row.incomplete;
  },
  // Dondurulmuş sürüm ekler (salt-ekleme tablo).
  async insertRevision({quoteId,revision,currency,subtotal,vatAmount,total,snapshot,actorId},transaction) {
   const [row]=await write(`INSERT INTO sales.quote_revisions(created_by,quote_id,revision,sent_by,currency,subtotal,vat_amount,total,snapshot)
    VALUES(:actorId,CAST(:quoteId AS bigint),:revision,:actorId,:currency,CAST(:subtotal AS numeric),CAST(:vatAmount AS numeric),CAST(:total AS numeric),CAST(:snapshot AS jsonb))
    RETURNING id::text AS id`,{quoteId,revision,currency,subtotal,vatAmount,total,snapshot:JSON.stringify(snapshot),actorId},transaction);
   return row.id;
  },
  audit:(entry,transaction)=>appendAudit(transaction,entry),
  // Tekliften doğan siparişler (teklif ekranı).
  listOrders:(quoteId,transaction)=>query(`SELECT o.id::text AS id,o.customer_po,o.work_order_number,o.status FROM sales.orders o
   WHERE o.quote_id=CAST(:quoteId AS bigint) ORDER BY o.id`,{quoteId},transaction),
  // Gönderilmiş sürümler (özet).
  listRevisions:(quoteId,transaction)=>query(`SELECT r.revision,r.sent_at,r.sent_by::text AS sent_by,u.full_name AS sent_by_name,r.currency,r.subtotal::text AS subtotal,
   r.vat_amount::text AS vat_amount,r.total::text AS total FROM sales.quote_revisions r JOIN system.users u ON u.id=r.sent_by
   WHERE r.quote_id=CAST(:quoteId AS bigint) ORDER BY r.revision DESC`,{quoteId},transaction),
  // Tek sürüm (belgesiyle); revision null ise en son sürüm.
  async getRevision(quoteId,revision,transaction) {
   const [row]=await query(`SELECT r.revision,r.sent_at,r.sent_by::text AS sent_by,u.full_name AS sent_by_name,r.currency,r.subtotal::text AS subtotal,
    r.vat_amount::text AS vat_amount,r.total::text AS total,r.snapshot FROM sales.quote_revisions r JOIN system.users u ON u.id=r.sent_by
    WHERE r.quote_id=CAST(:quoteId AS bigint) AND (CAST(:revision AS int) IS NULL OR r.revision=CAST(:revision AS int)) ORDER BY r.revision DESC LIMIT 1`,
    {quoteId,revision:revision??null},transaction);
   return row??null;
  },
 };
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: sales modülü / teklif repository (Adım 08).
 * Para hesapları PostgreSQL NUMERIC ile yapılır ve string döner: satır toplamı round(adet × birim fiyat, 2), KDV
 * round(ara toplam × oran / 100, 2); birim maliyet (adet başı satırlar + parti satırları / adet) × (1 + genel gider %); önerilen fiyat
 * round(birim maliyet × (1 + kâr / 100), 2). Tarih, numara yılı ve süre dolma Europe/Istanbul gününe göredir.
 * Durum geçişleri tek UPDATE ile sürüm ve izinli önceki durum koşuluna bağlanır (eşzamanlı iki geçişten biri kazanır).
 * Müşteri/taraf ve kullanıcı adları yalnız gösterim için okunur (JOIN); bu tablolara yazılmaz.
 */
