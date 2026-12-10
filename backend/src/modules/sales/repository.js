// Ham SQL sorgusunun satır listesi döndürmesi için.
import { QueryTypes } from 'sequelize';
// Denetim izi yazıcısı.
import { appendAudit } from '../../core/audit/append.js';
// Etkin transaction zorunluluğu.
import { requireTransaction } from '../../core/transaction.js';
// LIKE kaçışı.
import { likePattern } from '../../core/validation.js';
// Müşteri listesi sütunları: profil + tarafın özet alanları (okuma amaçlı birleşim; taraf yazımı accounting modülündedir).
const CUSTOMER_COLUMNS=`c.id::text AS id,c.code,c.payment_term_days,c.version,c.created_at,c.updated_at,c.party_id::text AS party_id,
 p.kind AS party_kind,p.legal_name AS party_legal_name,p.country_code AS party_country_code,p.tax_id AS party_tax_id,p.tax_office AS party_tax_office,p.active AS party_active,
 p.version AS party_version,p.created_at AS party_created_at,p.updated_at AS party_updated_at,
 (SELECT count(*)::int FROM sales.customer_requirements r WHERE r.customer_id=c.id AND r.active) AS requirement_count`;
// Şart satırı sütunları.
const REQUIREMENT_COLUMNS=`r.id::text AS id,r.customer_id::text AS customer_id,r.code,r.description,r.required,r.active,r.version,r.created_at,r.updated_at`;
// sales modülünün DB erişimi (müşteri ve müşteri şartları).
export function createSalesRepository(db) {
 // Parametreli sorgu.
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 // Yazma: transaction zorunlu.
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 // Repository fonksiyonları.
 return {
  // Verilen işi yeni bir transaction içinde çalıştırır.
  transaction:work=>db.transaction(work),
  // Süzgeçli müşteri sayfası ve toplam.
  async listCustomers(filter,transaction) {
   // Koşullar.
   const where=[],replacements={limit:filter.limit,offset:filter.offset};
   // Arama: kod, unvan veya vergi no.
   if(filter.q){where.push('(c.code ILIKE :q OR p.legal_name ILIKE :q OR p.tax_id ILIKE :q)');replacements.q=likePattern(filter.q);}
   // Etkinlik (taraf üzerinden).
   if(filter.active!==null){where.push('p.active=:active');replacements.active=filter.active;}
   // WHERE metni.
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   // Sayfa (koda göre) ve toplam.
   const items=await query(`SELECT ${CUSTOMER_COLUMNS} FROM sales.customers c JOIN accounting.parties p ON p.id=c.party_id ${sql} ORDER BY c.code,c.id LIMIT :limit OFFSET :offset`,replacements,transaction);
   const [{total}]=await query(`SELECT count(*)::int AS total FROM sales.customers c JOIN accounting.parties p ON p.id=c.party_id ${sql}`,replacements,transaction);
   // Sayfa.
   return {items,total};
  // listCustomers sonu.
  },
  // Tek müşteri (özet alanlarla); lock verilirse müşteri satırı kilitlenir.
  async getCustomer(id,transaction,{lock=false}={}) {
   // Kilitli okuma.
   if(lock) await write('SELECT id FROM sales.customers WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},transaction);
   // Satır.
   const [row]=await query(`SELECT ${CUSTOMER_COLUMNS} FROM sales.customers c JOIN accounting.parties p ON p.id=c.party_id WHERE c.id=CAST(:id AS bigint)`,{id},transaction);
   // Satır veya null.
   return row??null;
  // getCustomer sonu.
  },
  // Taraf zaten müşteri mi?
  async partyIsCustomer(partyId,transaction) {
   // Var olan profil.
   return (await query('SELECT 1 FROM sales.customers WHERE party_id=CAST(:partyId AS bigint)',{partyId},transaction)).length>0;
  // partyIsCustomer sonu.
  },
  // Verilen kodlardan kullanılanlar (K-074: kod tekil).
  async takenCustomerCodes(codes,transaction) {
   if(!codes.length) return [];
   return (await query('SELECT code FROM sales.customers WHERE code IN (:codes)',{codes},transaction)).map(row=>row.code);
  // takenCustomerCodes sonu.
  },
  // Kod seçimini sıraya sokar: eşzamanlı iki kayıt aynı boş kodu seçmez (kilit transaction sonunda bırakılır).
  async lockCustomerCodes(transaction) {
   await write(`SELECT pg_advisory_xact_lock(hashtext('sales.customers.code'))`,{},transaction);
  // lockCustomerCodes sonu.
  },
  // Yeni müşteri profili; kimliği döner.
  async insertCustomer({partyId,code,paymentTermDays,actorId},transaction) {
   // Ekleme.
   const [row]=await write(`INSERT INTO sales.customers(created_by,updated_by,party_id,code,payment_term_days) VALUES(:actorId,:actorId,CAST(:partyId AS bigint),:code,:paymentTermDays)
    RETURNING id::text AS id`,{actorId,partyId,code,paymentTermDays},transaction);
   // Kimlik.
   return row.id;
  // insertCustomer sonu.
  },
  // Müşteri profilini iyimser kilitle günceller (vade verilmese de sürüm artar); sürüm uymazsa null.
  async updateCustomer(id,version,fields,actorId,transaction) {
   // Alanlar.
   const sets=[],replacements={id,version,actorId};
   if(fields.paymentTermDays!==undefined){sets.push('payment_term_days=:paymentTermDays');replacements.paymentTermDays=fields.paymentTermDays;}
   // Ortak alanlar.
   sets.push('version=version+1','updated_at=now()','updated_by=:actorId');
   // Güncelleme.
   const rows=await write(`UPDATE sales.customers SET ${sets.join(',')} WHERE id=CAST(:id AS bigint) AND version=:version RETURNING id::text AS id,version`,replacements,transaction);
   // Satır veya null.
   return rows[0]??null;
  // updateCustomer sonu.
  },
  // Müşterinin şartları (ayrıntı için; koda göre).
  customerRequirements:(customerId,transaction)=>query(`SELECT ${REQUIREMENT_COLUMNS} FROM sales.customer_requirements r WHERE r.customer_id=CAST(:customerId AS bigint) ORDER BY r.code`,{customerId},transaction),
  // Süzgeçli şart sayfası.
  async listRequirements(filter,transaction) {
   // Koşullar.
   const where=[],replacements={limit:filter.limit,offset:filter.offset};
   if(filter.customerId){where.push('r.customer_id=CAST(:customerId AS bigint)');replacements.customerId=filter.customerId;}
   if(filter.active!==null){where.push('r.active=:active');replacements.active=filter.active;}
   // WHERE metni.
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   // Sayfa ve toplam.
   const items=await query(`SELECT ${REQUIREMENT_COLUMNS} FROM sales.customer_requirements r ${sql} ORDER BY r.customer_id,r.code LIMIT :limit OFFSET :offset`,replacements,transaction);
   const [{total}]=await query(`SELECT count(*)::int AS total FROM sales.customer_requirements r ${sql}`,replacements,transaction);
   // Sayfa.
   return {items,total};
  // listRequirements sonu.
  },
  // Tek şart; lock verilirse satır kilitlenir.
  async getRequirement(id,transaction,{lock=false}={}) {
   // Kilitli okuma.
   if(lock) await write('SELECT id FROM sales.customer_requirements WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},transaction);
   // Satır.
   const [row]=await query(`SELECT ${REQUIREMENT_COLUMNS} FROM sales.customer_requirements r WHERE r.id=CAST(:id AS bigint)`,{id},transaction);
   // Satır veya null.
   return row??null;
  // getRequirement sonu.
  },
  // Aynı müşteride aynı şart kodu var mı?
  async requirementCodeTaken(customerId,code,transaction) {
   // Eşleşen satır.
   return (await query('SELECT 1 FROM sales.customer_requirements WHERE customer_id=CAST(:customerId AS bigint) AND code=:code',{customerId,code},transaction)).length>0;
  // requirementCodeTaken sonu.
  },
  // Yeni şart.
  async insertRequirement({customerId,code,description,required,actorId},transaction) {
   // Ekleme.
   const [row]=await write(`INSERT INTO sales.customer_requirements(created_by,updated_by,customer_id,code,description,required,active)
    VALUES(:actorId,:actorId,CAST(:customerId AS bigint),:code,:description,:required,true) RETURNING id::text AS id`,{actorId,customerId,code,description,required},transaction);
   // Kimlik.
   return row.id;
  // insertRequirement sonu.
  },
  // Şartı iyimser kilitle günceller; sürüm uymazsa null.
  async updateRequirement(id,version,fields,actorId,transaction) {
   // Allowlist alanlar.
   const sets=[],replacements={id,version,actorId};
   for(const key of ['description','required','active']) if(fields[key]!==undefined){sets.push(`${key}=:${key}`);replacements[key]=fields[key];}
   // Ortak alanlar.
   sets.push('version=version+1','updated_at=now()','updated_by=:actorId');
   // Güncelleme.
   const rows=await write(`UPDATE sales.customer_requirements SET ${sets.join(',')} WHERE id=CAST(:id AS bigint) AND version=:version RETURNING id::text AS id`,replacements,transaction);
   // Satır veya null.
   return rows[0]??null;
  // updateRequirement sonu.
  },
  // Denetim izine kayıt ekler (iş transaction'ında).
  audit:(entry,transaction)=>appendAudit(transaction,entry),
 // Repository nesnesi sonu.
 };
// createSalesRepository sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: sales modülü / repository (müşteri ve müşteri şartları). SQL yalnız burada; değerler parametrelidir.
 * Müşteri satırları accounting.parties ile salt okuma amaçlı birleştirilir (ad, vergi no, etkinlik); tarafın yazımı yalnız
 * accounting modülünün public işlemleriyle yapılır. Güncellemeler iyimser kilitlidir; müşteri kodu güncellenmez.
 */
