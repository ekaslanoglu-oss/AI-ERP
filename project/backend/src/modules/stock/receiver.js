// Girdi doğrulayıcıları.
import { bad,bodyId } from '../../core/validation.js';
// Depodan çıkışta teslim alan personel (K-103): personel listeden seçilir, kendi atölye PIN'iyle onaylar.
// PIN biçimi atölye komutlarıyla aynıdır (4–6 rakam; eski kısa PIN'li kişi önce 6 haneli PIN belirler).
export function receiverInput(body) {
 const staffId=bodyId(body.received_by_staff_id,'RECEIVER_REQUIRED');
 if(typeof body.pin!=='string' || !/^[0-9]{4,6}$/.test(body.pin)) throw bad('INVALID_PIN');
 return {receivedByStaffId:staffId,pin:body.pin};
}
// PIN doğrulaması komut transaction'ından ÖNCE ve dışında yapılır (scrypt; deneme sınırı ve kilit users modülünde).
// Dönen kişi komutta teslim alan olarak yazılır. İstek özetine (idempotency) PIN girmez: çağıran "pin" alanını parts'tan çıkarır.
export async function verifyReceiver(pins,context,input) {
 const person=await pins.verify(context,input.receivedByStaffId,input.pin);
 return {id:person.id,full_name:person.full_name};
}
// Teslim alabilecek personel: etkin ve PIN'i belirlenmiş (geçici / kilitli olanlar işaretlenir; seçilebilir ama PIN değişikliği veya kilit açma gerekir).
export const presentReceiver=row=>({id:row.id,full_name:row.full_name,employee_no:row.employee_no??null,job_title:row.job_title_name??null,
 pin_temporary:row.pin_temporary===true,pin_locked:row.pin_locked===true});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: stock modülü / teslim alan doğrulaması (K-103). Malzeme çıkış fişi (stock.js issue) ve yarı mamul üretime verme (semi-finished.js issue)
 * teslim alanı serbest isim yerine personel + PIN ile kaydeder. PIN doğrulaması users modülünün buildStaffPins'i ile (public index), deneme sınırı
 * (terminal oturumu / IP) ve personel kilidi (15→30→60 dk) atölyeyle ortaktır.
 */
