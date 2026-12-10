// Ham SQL sorgusunun satır listesi döndürmesi için.
import { QueryTypes } from 'sequelize';
// Etkin transaction zorunluluğu.
import { requireTransaction } from '../transaction.js';
// Sayaç türü: 'modül.belge' + isteğe bağlı ':ÖNEK' (DB CHECK ile aynı).
const KIND=/^[a-z][a-z0-9_.-]*(:[A-Z0-9]{1,10})?$/;
// Tür ve yıl doğrulaması (programlama hatası).
function counterKey(kind,year) {
 // Tür biçimi ve uzunluğu.
 if(typeof kind!=='string' || kind.length>100 || !KIND.test(kind)) throw new TypeError('Sayaç türü geçersiz.');
 // Yıl: 0 (yılsız) veya 2000–2999.
 if(!Number.isInteger(year) || (year!==0 && (year<2000 || year>2999))) throw new TypeError('Sayaç yılı geçersiz.');
 // Doğrulanmış anahtar.
 return {kind,year};
// counterKey sonu.
}
// Sayacı çağıranın transaction'ında bir artırır ve yeni değeri (metin) döndürür. İlk çağrıda 1.
export async function nextNumber(transaction,{kind,year=0,actorId=null}) {
 // Numara iş verisiyle aynı transaction'da alınır: işlem geri alınırsa numara da geri alınır (boşluk yok).
 requireTransaction(transaction);
 // Satır kilidi: aynı sayacı isteyen eşzamanlı işlem, bu transaction bitene kadar bekler.
 const [row]=await transaction.sequelize.query(`INSERT INTO core.number_counters(created_by,updated_by,kind,year,last_value)
  VALUES(CAST(:actorId AS bigint),CAST(:actorId AS bigint),:kind,:year,1)
  ON CONFLICT (kind,year) DO UPDATE SET last_value=core.number_counters.last_value+1,updated_at=now(),
   updated_by=EXCLUDED.updated_by,version=core.number_counters.version+1
  RETURNING last_value::text AS value`,{transaction,type:QueryTypes.SELECT,replacements:{...counterKey(kind,year),actorId}});
 // Yeni değer.
 return row.value;
// nextNumber sonu.
}
// Sayacı değiştirmeden sıradaki değeri gösterir (ön izleme; kesin numara değildir).
export async function peekNumber(db,{kind,year=0}) {
 // Kayıt yoksa 1.
 const [row]=await db.query(`SELECT COALESCE((SELECT last_value FROM core.number_counters WHERE kind=:kind AND year=:year),0)+1 AS value`,
  {type:QueryTypes.SELECT,replacements:counterKey(kind,year)});
 // Metin değer.
 return String(row.value);
// peekNumber sonu.
}

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Çekirdek (core) / belge numarası sayacı (core.number_counters).
 * nextNumber yalnız iş transaction'ında çalışır: INSERT ... ON CONFLICT DO UPDATE satırı kilitler, eşzamanlı istekler sıraya
 * girer; işlem geri alınırsa sayaç da geri alınır, numara boşluğu oluşmaz. Biçimleme (ön ek, dolgu) çağıran modülün işidir.
 * peekNumber yalnız ön izlemedir; iki form aynı anda aynı numarayı görebilir, kesin numara kayıt anında verilir.
 * Sayaç türleri: 'sales.customer:ASE' (müşteri kodu ön eki başına, year=0). İleride teklif/sipariş yıllık sayaçları.
 */
