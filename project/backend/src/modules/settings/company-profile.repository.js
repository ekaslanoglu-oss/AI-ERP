// Ham SQL sonuç tipi.
import { QueryTypes } from 'sequelize';
// Etkin transaction denetimi.
import { requireTransaction } from '../../core/transaction.js';
// Profil alanları (sıra sabit; audit karşılaştırması da bunu kullanır).
export const PROFILE_FIELDS=Object.freeze(['legal_name','short_name','address','tax_office','tax_id','email','phone','form_code','form_published_on',
 'form_revision','default_quote_notes','wo_form_code','wo_form_published_on','wo_form_revision','default_production_manager_id','default_quality_manager_id',
 'default_planning_engineer_id','order_form_code','order_form_published_on','order_form_revision']);
// Okuma sütunu: tarihler metin (YYYY-MM-DD), kimlikler metin.
const READ_COLUMN=field=>field.endsWith('_published_on')?`to_char(${field},'YYYY-MM-DD') AS ${field}`:field.endsWith('_id')?`${field}::text AS ${field}`:field;
// Banka hesabı alanları.
const BANK_FIELDS=['currency','bank_name','branch','iban'];
// Firma profili veri erişimi. Bütün yazmalar çağıranın transaction'ında.
export function createCompanyProfileRepository(db) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 return {
  // Profil (yoksa null) ve banka hesapları; lock ile profil satırı kilitlenir.
  async getProfile(transaction,{lock=false}={}) {
   const [profile]=await query(`SELECT id,${PROFILE_FIELDS.map(READ_COLUMN).join(',')},
    version,created_at,updated_at FROM core.company_profile WHERE id=1 ${lock?'FOR UPDATE':''}`,{},transaction);
   const bankAccounts=await query(`SELECT id::text AS id,${BANK_FIELDS.join(',')},version FROM core.company_bank_accounts ORDER BY array_position(ARRAY['TRY','USD','EUR'],currency)`,{},transaction);
   return {profile:profile??null,bankAccounts};
  },
  // Profil oluşturur (tek satır, id = 1). Eşzamanlı ikinci oluşturma PK ihlali alır.
  async insertProfile(profile,actorId,transaction) {
   await write(`INSERT INTO core.company_profile(id,created_by,updated_by,${PROFILE_FIELDS.join(',')})
    VALUES(1,:actorId,:actorId,${PROFILE_FIELDS.map(field=>':'+field).join(',')}) RETURNING id`,{...profile,actorId},transaction);
  },
  // Profili sürüm koşuluyla günceller; sürüm eşleşmezse null.
  async updateProfile(profile,version,actorId,transaction) {
   const [row]=await write(`UPDATE core.company_profile SET ${PROFILE_FIELDS.map(field=>`${field}=:${field}`).join(',')},version=version+1,updated_at=now(),updated_by=:actorId
    WHERE id=1 AND version=:version RETURNING version`,{...profile,version,actorId},transaction);
   return row??null;
  },
  // Banka hesaplarını tam liste olarak eşitler; değişiklikleri döndürür. Başka kayıt kimliği gelirse {unknown:true}.
  async syncBankAccounts(items,actorId,transaction) {
   const current=await write(`SELECT id::text AS id,${BANK_FIELDS.join(',')} FROM core.company_bank_accounts ORDER BY id FOR UPDATE`,{},transaction);
   const byId=new Map(current.map(row=>[row.id,row]));
   if(items.some(item=>item.id && !byId.has(item.id))) return {unknown:true};
   const kept=new Set(items.filter(item=>item.id).map(item=>item.id)), removed=current.filter(row=>!kept.has(row.id)), added=[], changed=[];
   // Önce silme ve güncelleme, sonra ekleme: para birimi tekilliği ara adımda çakışmasın.
   for(const row of removed) await write('DELETE FROM core.company_bank_accounts WHERE id=CAST(:id AS bigint) RETURNING id',{id:row.id},transaction);
   for(const item of items.filter(entry=>entry.id)) {
    const before=byId.get(item.id);
    if(BANK_FIELDS.every(field=>(before[field]??null)===(item[field]??null))) continue;
    await write(`UPDATE core.company_bank_accounts SET ${BANK_FIELDS.map(field=>`${field}=:${field}`).join(',')},version=version+1,updated_at=now(),updated_by=:actorId
     WHERE id=CAST(:id AS bigint) RETURNING id`,{...item,actorId},transaction);
    changed.push({id:item.id,before:Object.fromEntries(BANK_FIELDS.map(field=>[field,before[field]??null])),after:Object.fromEntries(BANK_FIELDS.map(field=>[field,item[field]??null]))});
   }
   for(const item of items.filter(entry=>!entry.id)) {
    const [row]=await write(`INSERT INTO core.company_bank_accounts(created_by,updated_by,${BANK_FIELDS.join(',')}) VALUES(:actorId,:actorId,${BANK_FIELDS.map(field=>':'+field).join(',')})
     RETURNING id::text AS id`,{...item,actorId},transaction);
    added.push({id:row.id,...Object.fromEntries(BANK_FIELDS.map(field=>[field,item[field]??null]))});
   }
   return {added,changed,removed};
  },
 };
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: settings modülü / firma profili repository (Adım 08).
 * core.company_profile tek satırdır (id = 1); core.company_bank_accounts para birimi başına bir hesaptır.
 * Parametreli SQL; yazmalar etkin transaction ister. Banka hesapları Adım 07'deki adres eşitlemesiyle aynı tam liste modelini
 * kullanır. sales modülü profili okumak için bu dosyaya değil settings/index.js'in açtığı okuyucuya gider.
 */
