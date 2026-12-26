// Kalite şartları (K-144): formda hangi şartların seçili olduğu. Türüne uyan etkin şart kendiliğinden gelir; removed elle çıkarılanlar, added elle eklenenlerdir.
export const LINE_KIND_KEYS=['material','part','subcontract','external_process','service'];
export const fitsKinds=(requirement,kinds)=>kinds.some(k=>requirement['for_'+k]);
export const chosenRequirements=(all,{kinds,removed=[],added=[]})=>all.filter(r=>added.includes(r.id)||(r.active&&fitsKinds(r,kinds)&&!removed.includes(r.id)));
// Kayıtlı taslak açılırken: siparişteki şartlar aynen korunur (kendiliğinden gelecek ama siparişte olmayan = çıkarılmış).
export const requirementEdits=(all,saved,kinds)=>saved===null?{removed:[],added:[]}:{
 removed:all.filter(r=>r.active&&fitsKinds(r,kinds)&&!saved.some(x=>x.id===r.id)).map(r=>r.id),
 added:saved.filter(x=>{const r=all.find(y=>y.id===x.id);return !(r?.active&&fitsKinds(r,kinds));}).map(x=>x.id)};
// Şart siparişteki kalemlerin yalnız bir kısmı içinse o türler; hepsi içinse (ya da türü siparişte yoksa) boş.
export const appliesTo=(requirement,kinds)=>{const own=kinds.filter(k=>requirement.line_kinds.includes(k));return own.length&&own.length<kinds.length?own:[];};

/*
 * DOSYANIN MİMARİDEKİ GÖREVİ
 * --------------------------
 * Katman: Frontend / purchasing özelliği — sipariş formundaki şart seçimi (saf fonksiyonlar, testli). Asıl denetim ve kopyalama backend'dedir.
 */
