// Kaydedilmemiş form değişiklikleri (teklif, sipariş taslağı): başka ekrana geçip dönünce kaybolmasın diye oturum boyunca BELLEKTE tutulur.
// Tarayıcı deposuna (localStorage / sessionStorage) yazılmaz: fiyat ve müşteri bilgisi cihazda kalmaz; çıkışta ve oturum bitince silinir,
// sayfa yenilenince / kapanınca gider (o durumda tarayıcı uyarı gösterir).
const drafts=new Map();
// Değişiklik varsa saklar, yoksa siler. version: kaydın sunucudaki sürümü; base: değişikliklerin üzerine yapıldığı kayıtlı form (JSON).
export function rememberDraft(key,{version,base,form}) {
 if(form && base && JSON.stringify(form)!==base) drafts.set(key,{version,base,form});
 else drafts.delete(key);
}
export const forgetDraft=key=>{drafts.delete(key);};
// Kayıt yüklenince: aynı sürüm ve aynı kayıtlı form üzerine yapılmış değişiklik varsa döner. Kayıt bu arada başka yerden değiştiyse
// eski değişiklikler atılır ve {stale:true} döner (ekran kullanıcıya söyler).
export function restoreDraft(key,{version,base}) {
 const draft=drafts.get(key);
 if(!draft) return null;
 if(draft.version===version && draft.base===base) return {form:draft.form};
 drafts.delete(key);
 return {stale:true};
}
export const hasUnsavedDrafts=()=>drafts.size>0;
export const clearUnsavedDrafts=()=>{drafts.clear();};
// Kaydedilmemiş değişiklik varken sayfa yenilenir / kapatılırsa tarayıcı onay ister.
if(typeof window!=='undefined') window.addEventListener('beforeunload',event=>{if(drafts.size){event.preventDefault();event.returnValue='';}});

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / ortak yardımcı. Teklif ve sipariş taslağı ekranları kaydedilmemiş formu kayıt kimliğiyle burada tutar; ekran yeniden açılınca
 * sunucudaki sürüm aynıysa geri yükler. Çıkış ve oturum sonu App.jsx'te clearUnsavedDrafts ile temizlenir. Asıl kayıt her zaman sunucudadır.
 */
