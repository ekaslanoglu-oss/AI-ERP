// Ham SQL sonuç tipi.
import { QueryTypes } from 'sequelize';
// Etkin transaction denetimi.
import { requireTransaction } from '../../core/transaction.js';
// Sütunlar.
const COLUMNS=`id::text AS id,name,default_stage,active,version,created_at,updated_at`;
// Dış proses türü veri erişimi (external.process_types).
export function createProcessTypesRepository(db) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 const write=(sql,replacements,transaction)=>{requireTransaction(transaction);return query(sql,replacements,transaction);};
 return {
  transaction:work=>db.transaction(work),
  // Liste: önce etkinler, aşama (öncesi → sonrası), ad.
  list:(transaction,{activeOnly=false}={})=>query(`SELECT ${COLUMNS} FROM external.process_types ${activeOnly?'WHERE active':''}
   ORDER BY active DESC,CASE default_stage WHEN 'pre' THEN 0 ELSE 1 END,lower(name)`,{},transaction),
  // Tek kayıt (lock ile satır kilitlenir).
  async get(id,transaction,{lock=false}={}) {
   const [row]=await (lock?write:query)(`SELECT ${COLUMNS} FROM external.process_types WHERE id=CAST(:id AS bigint)${lock?' FOR UPDATE':''}`,{id},transaction);
   return row??null;
  },
  // Kimliklere göre (sipariş doğrulaması için).
  getMany:(ids,transaction)=>ids.length?query(`SELECT ${COLUMNS} FROM external.process_types WHERE id IN (:ids)`,{ids},transaction):Promise.resolve([]),
  // Ekler; kimliği döner.
  async insert(values,actorId,transaction) {
   const [row]=await write(`INSERT INTO external.process_types(created_by,updated_by,name,default_stage) VALUES(:actorId,:actorId,:name,:default_stage)
    RETURNING id::text AS id`,{...values,actorId},transaction);
   return row.id;
  },
  // Siler (yalnız hiçbir sipariş kalemi veya iş emri adımı kullanmıyorsa; FK RESTRICT hatası çağırana gider).
  async remove(id,transaction) {
   const [row]=await write('DELETE FROM external.process_types WHERE id=CAST(:id AS bigint) RETURNING id',{id},transaction);
   return row??null;
  },
  // Sürüm koşuluyla günceller.
  async update(id,version,values,actorId,transaction) {
   const [row]=await write(`UPDATE external.process_types SET name=:name,default_stage=:default_stage,active=:active,version=version+1,updated_at=now(),updated_by=:actorId
    WHERE id=CAST(:id AS bigint) AND version=:version RETURNING version`,{...values,id,version,actorId},transaction);
   return row??null;
  },
 };
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: settings modülü / dış proses türü repository (Adım 09). Tablo external.process_types; sahibi settings.
 * sales modülü kayıtları yalnız buradaki okuyucu (process-types.service.js createProcessTypeReader) ile okur.
 */
