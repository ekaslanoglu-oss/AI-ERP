// Ham SQL sorgusunun satır listesi döndürmesi için.
import { QueryTypes } from 'sequelize';
// Denetim izi yazıcısı.
import { appendAudit } from '../../core/audit/append.js';
// Etkin transaction zorunluluğu.
import { requireTransaction } from '../../core/transaction.js';
// LIKE kaçışı.
import { likePattern } from '../../core/validation.js';
// Taraf satırı sütunları.
const PARTY_COLUMNS=`p.id::text AS id,p.kind,p.legal_name,p.country_code,p.tax_id,p.tax_office,p.active,p.version,p.created_at,p.updated_at`;
// Ayrıntı: adresler ve yetkililer (kimliğe göre sıralı JSON).
const PARTY_CHILDREN=`COALESCE((SELECT json_agg(json_build_object('id',a.id::text,'kind',a.kind,'address',a.address,'city',a.city,'country_code',a.country_code) ORDER BY a.id)
  FROM accounting.party_addresses a WHERE a.party_id=p.id),'[]'::json) AS addresses,
 COALESCE((SELECT json_agg(json_build_object('id',c.id::text,'name',c.name,'email',c.email,'phone',c.phone) ORDER BY c.id)
  FROM accounting.party_contacts c WHERE c.party_id=p.id),'[]'::json) AS contacts`;
// Alt tablolar (istemci girdisi tablo adı seçemez; yalnız bu sabitler).
const CHILD_TABLES=Object.freeze({
 // Adres: tablo ve karşılaştırılan sütunlar.
 addresses:{table:'accounting.party_addresses',columns:['kind','address','city','country_code']},
 // Yetkili.
 contacts:{table:'accounting.party_contacts',columns:['name','email','phone']},
// Sabitler sonu.
});
// accounting modülünün DB erişimi (şimdilik yalnız cari).
export function createAccountingRepository(db) {
 // Parametreli sorgu.
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 // Yazma: transaction zorunlu.
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 // Repository fonksiyonları.
 return {
  // Verilen işi yeni bir transaction içinde çalıştırır.
  transaction:work=>db.transaction(work),
  // Süzgeçli taraf sayfası ve toplam.
  async listParties(filter,transaction) {
   // Koşullar.
   const where=[],replacements={limit:filter.limit,offset:filter.offset};
   // Arama: unvan veya vergi no.
   if(filter.q){where.push('(p.legal_name ILIKE :q OR p.tax_id ILIKE :q)');replacements.q=likePattern(filter.q);}
   // Etkinlik ve tür.
   if(filter.active!==null){where.push('p.active=:active');replacements.active=filter.active;}
   if(filter.kind){where.push('p.kind=:kind');replacements.kind=filter.kind;}
   // WHERE metni.
   const sql=where.length?'WHERE '+where.join(' AND '):'';
   // Sayfa (unvana göre) ve toplam.
   const items=await query(`SELECT ${PARTY_COLUMNS} FROM accounting.parties p ${sql} ORDER BY lower(p.legal_name),p.id LIMIT :limit OFFSET :offset`,replacements,transaction);
   const [{total}]=await query(`SELECT count(*)::int AS total FROM accounting.parties p ${sql}`,replacements,transaction);
   // Sayfa.
   return {items,total};
  // listParties sonu.
  },
  // Tek taraf (adres ve yetkililerle); lock verilirse satır kilitlenir.
  async getParty(id,transaction,{lock=false}={}) {
   // Kilitli okuma.
   if(lock) await write('SELECT id FROM accounting.parties WHERE id=CAST(:id AS bigint) FOR UPDATE',{id},transaction);
   // Satır.
   const [row]=await query(`SELECT ${PARTY_COLUMNS},${PARTY_CHILDREN} FROM accounting.parties p WHERE p.id=CAST(:id AS bigint)`,{id},transaction);
   // Satır veya null.
   return row??null;
  // getParty sonu.
  },
  // Aynı ülke + vergi no başka tarafta var mı?
  async taxIdTaken(countryCode,taxId,excludeId,transaction) {
   // Kendisi hariç.
   return (await query(`SELECT 1 FROM accounting.parties WHERE country_code=:countryCode AND tax_id=:taxId AND (CAST(:excludeId AS bigint) IS NULL OR id<>CAST(:excludeId AS bigint))`,
    {countryCode,taxId,excludeId:excludeId??null},transaction)).length>0;
  // taxIdTaken sonu.
  },
  // Yeni taraf; kimliği döner.
  async insertParty({kind,legal_name:legalName,country_code:countryCode,tax_id:taxId,tax_office:taxOffice=null,actorId},transaction) {
   // Ekleme.
   const [row]=await write(`INSERT INTO accounting.parties(created_by,updated_by,kind,legal_name,country_code,tax_id,tax_office,active)
    VALUES(:actorId,:actorId,:kind,:legalName,:countryCode,:taxId,:taxOffice,true) RETURNING id::text AS id`,{actorId,kind,legalName,countryCode,taxId,taxOffice},transaction);
   // Kimlik.
   return row.id;
  // insertParty sonu.
  },
  // Taraf alanlarını iyimser kilitle günceller (alan verilmese de sürüm artar); sürüm uymazsa null.
  async updateParty(id,version,fields,actorId,transaction) {
   // Allowlist alanlar.
   const sets=[],replacements={id,version,actorId};
   for(const key of ['kind','legal_name','country_code','tax_id','tax_office','active']) if(fields[key]!==undefined){sets.push(`${key}=:${key}`);replacements[key]=fields[key];}
   // Ortak alanlar.
   sets.push('version=version+1','updated_at=now()','updated_by=:actorId');
   // Güncelleme.
   const rows=await write(`UPDATE accounting.parties SET ${sets.join(',')} WHERE id=CAST(:id AS bigint) AND version=:version RETURNING id::text AS id,version`,replacements,transaction);
   // Satır veya null.
   return rows[0]??null;
  // updateParty sonu.
  },
  // Alt listeyi (adres/yetkili) verilen tam listeye eşitler; {added, updated, removed} döner. Bilinmeyen id → {unknown:true}.
  async syncChildren(kind,partyId,items,actorId,transaction) {
   // Sabit tablo tanımı.
   const {table,columns}=CHILD_TABLES[kind];
   // Mevcut satırlar kilitlenerek okunur.
   const current=await write(`SELECT id::text AS id,${columns.join(',')} FROM ${table} WHERE party_id=CAST(:partyId AS bigint) ORDER BY id FOR UPDATE`,{partyId},transaction);
   // Kimlik → satır.
   const byId=new Map(current.map(row=>[row.id,row]));
   // Verilen id bu tarafa ait olmalı.
   if(items.some(item=>item.id && !byId.has(item.id))) return {unknown:true};
   // Sonuçlar.
   const kept=new Set(items.filter(item=>item.id).map(item=>item.id)), added=[], updated=[], removed=current.filter(row=>!kept.has(row.id));
   // Listede olmayanlar silinir.
   for(const row of removed) await write(`DELETE FROM ${table} WHERE id=CAST(:id AS bigint) RETURNING id`,{id:row.id},transaction);
   // Mevcutlar: değiştiyse güncellenir.
   for(const item of items.filter(entry=>entry.id)) {
    // Önceki hâl.
    const before=byId.get(item.id);
    // Değişiklik yoksa atlanır.
    if(columns.every(column=>(before[column]??null)===(item[column]??null))) continue;
    // Güncelleme.
    await write(`UPDATE ${table} SET ${columns.map(column=>`${column}=:${column}`).join(',')},version=version+1,updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:id AS bigint) RETURNING id`,{...Object.fromEntries(columns.map(column=>[column,item[column]??null])),id:item.id,actorId},transaction);
    // Kayıt.
    updated.push({id:item.id,before:Object.fromEntries(columns.map(column=>[column,before[column]??null])),after:Object.fromEntries(columns.map(column=>[column,item[column]??null]))});
   // Güncelleme döngüsü sonu.
   }
   // Yeniler eklenir.
   for(const item of items.filter(entry=>!entry.id)) {
    // Ekleme.
    const [row]=await write(`INSERT INTO ${table}(created_by,updated_by,party_id,${columns.join(',')}) VALUES(:actorId,:actorId,CAST(:partyId AS bigint),${columns.map(column=>':'+column).join(',')})
     RETURNING id::text AS id`,{...Object.fromEntries(columns.map(column=>[column,item[column]??null])),partyId,actorId},transaction);
    // Kayıt.
    added.push({id:row.id,...Object.fromEntries(columns.map(column=>[column,item[column]??null]))});
   // Ekleme döngüsü sonu.
   }
   // Değişiklikler.
   return {added,updated,removed};
  // syncChildren sonu.
  },
  // Denetim izine kayıt ekler (iş transaction'ında).
  audit:(entry,transaction)=>appendAudit(transaction,entry),
 // Repository nesnesi sonu.
 };
// createAccountingRepository sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: accounting modülü / repository (cari veri erişimi). SQL yalnız burada; tüm değerler parametrelidir. Alt tablo adı
 * yalnız CHILD_TABLES sabitinden gelir (istemci seçemez). Yazma fonksiyonları transaction'sız çalışmaz.
 * updateParty iyimser kilitlidir (version); syncChildren adres/yetkili listesini satır kilidi altında tam listeye eşitler ve
 * audit için eklenen/güncellenen/silinen satırları döndürür. Taraf silinmez; pasife alınır (active=false).
 */
