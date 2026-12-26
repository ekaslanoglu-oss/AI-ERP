// Kritik ölçü (K-145) ekran hesapları. Sıklık: "kaç parçada bir"; sunucudaki kuralla aynıdır (backend production/key-measurements.js).
// Bu kayıtta kaç parçada daha geçer ölçüm gerekir? characteristic: {key_interval, key_measured}, goodRecorded: adımda kayıtlı sağlam, adding: şimdi girilen sağlam.
export const keyNeed=(ch,goodRecorded,adding)=>ch.is_key?Math.min(adding,Math.max(0,Math.ceil((goodRecorded+adding)/ch.key_interval)-(ch.key_measured??0))):0;
// Girilen değer geçer mi? (virgüllü sayı ya da "true" / "false"; boş ve okunamayan: hayır)
export function passes(ch,value) {
 const text=String(value??'').trim();
 if(ch.kind!=='variable') return text==='true';
 const number=Number(text.replace(',','.'));
 return text!==''&&Number.isFinite(number)&&number>=Number(ch.lower_limit)&&number<=Number(ch.upper_limit);
}
// Kayıt formunun kritik ölçü durumu: [{id, balloon_no, interval, need, done}] (yalnız bu kayıtta ölçüm isteyenler).
export function keyProgress(op,adding,pieces) {
 return op.characteristics.filter(ch=>ch.is_key).map(ch=>({id:ch.id,balloon_no:ch.balloon_no,interval:ch.key_interval,need:keyNeed(ch,op.good_recorded??0,adding),
  done:new Set(pieces.filter(p=>passes(ch,p.values[ch.id])).map(p=>String(p.piece_no))).size})).filter(row=>row.need>0);
}
const key=value=>String(value??'').trim().toLocaleLowerCase('tr-TR');
// Balon listesinde kritik olup işlem sırasında hiçbir adımda kritik olarak bulunmayan balonlar.
export function unassignedKeys(balloonList,operations) {
 const used=new Set(operations.flatMap(op=>op.characteristics??[]).filter(ch=>ch.is_key).map(ch=>key(ch.balloon_no)));
 return (balloonList?.characteristics??[]).filter(ch=>ch.is_key&&!used.has(key(ch.balloon_no))).map(ch=>ch.balloon_no);
}
// Sıklık kutusu: metin ↔ sayı (boş: varsayılan).
export const intervalBody=ch=>ch.is_key&&String(ch.key_interval??'').trim()?Number(ch.key_interval):null;
