// Kritik ölçü sıklığı (K-145). Kural: adımda kaydedilen her "interval" sağlam parça için (başlayan her grup için) en az bir geçer ölçüm.
// good: önceki geçerli kayıtların sağlamı, passed: o kayıtlarda bu ölçüsü geçer bulunan parça sayısı, adding: şimdi kaydedilen sağlam adet.
// Bir kayıt en çok kendi sağlam adedi kadar ölçüm ister: kaydı iptal edilen parçaların eksiği başka kayda yüklenmez.
export const keyRequired=({interval,good,passed,adding})=>Math.min(adding,Math.max(0,Math.ceil((good+adding)/interval)-passed));
// Ölçüsü geçer bulunan parça sayısı (aynı kayıt içinde parça no tekildir).
export const passedPieces=(values,characteristicId)=>new Set(values.filter(v=>v.characteristic_id===characteristicId&&v.result==='pass').map(v=>(v.entry_id??'')+':'+v.piece_no)).size;
// Kaydedilen ölçümlerle eksik kalan kritik ölçüler: [{balloon_no, missing}].
export function missingKeyMeasurements({characteristics,previous,saved,good,adding}) {
 return characteristics.filter(ch=>ch.is_key).map(ch=>({balloon_no:ch.balloon_no,
  missing:keyRequired({interval:ch.key_interval,good,passed:passedPieces(previous,ch.id),adding})-passedPieces(saved,ch.id)})).filter(row=>row.missing>0);
}
