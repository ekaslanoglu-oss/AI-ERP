// Ortak biçim yardımcıları (core/format.js).
import { iso } from '../../core/format.js';
// Ham SQL sonuç tipi.
import { QueryTypes } from 'sequelize';
// Etkin transaction denetimi.
import { requireTransaction } from '../../core/transaction.js';
// Ölçüm sonucu: değişken → alt ≤ değer ≤ üst limit (sayısal karşılaştırma DB'de); nitelik → uygun/uygun değil.
// Ölçüm değerleri (quality.measurements): değişmez kayıt; tolerans dışı değer de saklanır (B06).
export function createMeasurements(db) {
 const query=(sql,replacements,transaction)=>db.query(sql,{replacements,transaction,type:QueryTypes.SELECT});
 return Object.freeze({
  // Ölçümleri ekler (çağıranın transaction'ında); sonuç DB'de limitlerle hesaplanır. Dönen: [{id, characteristic_id, piece_no, result}].
  async insert(transaction,rows,{actorId}) {
   requireTransaction(transaction);
   const saved=[];
   for(const row of rows) {
    const [item]=await query(`INSERT INTO quality.measurements(created_by,updated_by,characteristic_id,operation_id,context,setup_id,entry_id,piece_no,value,attribute_ok,result,
     instrument,measured_by_staff_id)
     SELECT :actorId,:actorId,ch.id,ch.operation_id,:context,CAST(:setupId AS bigint),CAST(:entryId AS bigint),:pieceNo,CAST(:value AS numeric),CAST(:ok AS boolean),
      CASE WHEN ch.kind='attribute' THEN CASE WHEN CAST(:ok AS boolean) THEN 'pass' ELSE 'fail' END
       WHEN CAST(:value AS numeric) BETWEEN ch.lower_limit AND ch.upper_limit THEN 'pass' ELSE 'fail' END,
      COALESCE(:instrument,ch.instrument),CAST(:staffId AS bigint)
     FROM production.work_order_characteristics ch WHERE ch.id=CAST(:characteristicId AS bigint)
     RETURNING id::text AS id,characteristic_id::text AS characteristic_id,piece_no,result`,
     {actorId,context:row.context,setupId:row.setupId??null,entryId:row.entryId??null,pieceNo:row.pieceNo,value:row.value??null,ok:row.ok??null,
      instrument:row.instrument??null,staffId:row.staffId,characteristicId:row.characteristicId},transaction);
    saved.push(item);
   }
   return saved;
  },
  // Adımların ölçümleri (atölye ayrıntısı, ilerleme ve kumpas formu).
  forOperations:(operationIds,transaction)=>operationIds.length?query(`SELECT q.id::text AS id,q.operation_id::text AS operation_id,q.characteristic_id::text AS characteristic_id,
   q.context,q.setup_id::text AS setup_id,q.entry_id::text AS entry_id,q.piece_no,q.value::text AS value,q.attribute_ok,q.result,q.instrument,q.measured_at,
   s.full_name AS measured_by_name FROM quality.measurements q JOIN system.staff s ON s.id=q.measured_by_staff_id
   WHERE q.operation_id IN (:operationIds) ORDER BY q.id`,{operationIds},transaction).then(rows=>rows.map(r=>({...r,measured_at:iso(r.measured_at)}))):Promise.resolve([]),
 });
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: quality modülü / ölçüm değerleri (Adım 11, K-048, B06). İlk parça (ayar) ve örnek (adet kaydı) ölçümleri production atölye
 * komutlarının transaction'ında eklenir. Sonuç (uygun / tolerans dışı) istemciden alınmaz; karakteristiğin limitleriyle DB'de
 * hesaplanır. Kayıtlar güncellenmez, silinmez: yeniden ölçüm yeni satırdır, tolerans dışı değer kanıt olarak kalır.
 */
