// Veri güvenliği merkezinin salt okunur gösterim modeli.
// Arşiv varlığı, konum erişimi, bütünlük ve kurtarma kanıtını birbirine karıştırmaz.
const validTime=value=>typeof value==='string'&&Number.isFinite(Date.parse(value));
const validFree=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0;
const row=(id,label,tone,value,detail,destination='protection')=>({id,label,tone,value,detail,destination});
export const centerSections=[
 {id:'overview',label:'Genel bakış',icon:'home'},
 {id:'archives',label:'Yedek arşivi',icon:'stock'},
 {id:'recovery',label:'Veri kurtarma',icon:'quality'},
 {id:'pitr',label:'Zamana dönüş',icon:'clock'},
 {id:'documents',label:'Belge koruma',icon:'orders'},
 {id:'protection',label:'Depolama ve koruma',icon:'server'},
 {id:'history',label:'İşlem geçmişi',icon:'report'},
 {id:'disaster',label:'Felaket kurtarma',icon:'life'},
 {id:'system',label:'Sistem geçişi',icon:'settings'},
 {id:'help',label:'Yardım',icon:'help'}
];
export function recoveryAllowed(user){
 return Boolean(user?.roles?.includes('system_admin')&&user?.permissions?.includes('backups.recovery.execute'));
}
export function copyObservation(items, state, key){
 if(state==='off')return {tone:'warn',value:'Tanımlı değil',count:null};
 if(state==='unavailable')return {tone:'bad',value:'Erişilemiyor',count:null};
 if(state!=='reachable'||!Array.isArray(items))return {tone:'warn',value:'Durum bilinmiyor',count:null};
 const count=items.filter(item=>item[key]===true).length;
 if(!items.length)return {tone:'warn',value:'Yedek yok',count};
 return {tone:count===items.length?'neutral':'warn',value:count+'/'+items.length+' dosya mevcut',count};
}
export function documentObservation(data,stale,pitr,pitrStale,allowed){
 const logical=stale||data?.configured!==true?null:data.documents===true?'configured':data.documents===false?'off':null;
 const versions=allowed&&!pitrStale&&pitr&&typeof pitr.documentSnapshots==='boolean'?pitr.documentSnapshots?'configured':'off':null;
 return {logical,versions};
}
export function pitrObservation(data,stale,allowed){
 if(!allowed)return {tone:'neutral',value:'Yetki gerekli',target:null,range:null,checked:null};
 if(stale||!data)return {tone:'warn',value:'Durum doğrulanamadı',target:null,range:null,checked:null};
 if(data.state==='off')return {tone:'warn',value:'Henüz etkin değil',target:null,range:null,checked:null};
 if(!['warning','observed'].includes(data.state))return {tone:'warn',value:'Durum doğrulanamadı',target:null,range:null,checked:null};
 const checked=data.checked;
 const target=checked?.drill===true&&[checked.target,checked.at,checked.from,checked.to].every(validTime)&&Date.parse(checked.from)<Date.parse(checked.target)&&Date.parse(checked.target)<Date.parse(checked.to)?checked.target:null;
 const candidate=data.candidate;
 const range=validTime(candidate?.from)&&validTime(candidate?.to)&&Date.parse(candidate.from)<Date.parse(candidate.to)?{from:candidate.from,to:candidate.to}:null;
 // Yeni zincir veya yeni aday, eski gerçek provanın yerine geçemez.
 return {tone:data.state==='warning'?'warn':'neutral',value:data.state==='warning'?'Yönetici kontrolü gerekli':'Arşivleme gözlendi',target,range,checked:validTime(checked?.at)?checked.at:null};
}
export function centerObservation({data,stale=false,refreshing=false,pitr=null,pitrStale=true,allowed=false,recovery=null}){
 const current=!stale&&data?.configured===true;
 const docs=documentObservation(data,stale,pitr,pitrStale,allowed);
 const point=pitrObservation(pitr,pitrStale,allowed);
 if(!current)return {current:false,checking:refreshing,headline:refreshing?'Güncel bilgiler alınıyor':'Güncel durum doğrulanamadı',
  tone:'warn',detail:'Arşiv ve koruma bilgisi doğrulanmadan hazır veya başarılı kabul edilmez.',checks:[],issues:[],point,docs};
 const items=Array.isArray(data.items)?data.items:[];
 const mirror=copyObservation(items,data.mirrorState,'copyPresent');
 const remote=copyObservation(items,data.offsiteState,'offsitePresent');
 const schedule=data.overdue===false&&validTime(data.lastCheck);
 const checks=[
  row('schedule','Otomatik kontrol',schedule?'ok':'warn',schedule?'Son kontrol başarılı':'Kontrol gerekli',schedule?'Son planlı kontrol; sonraki çalışmayı garanti etmez.':'Son doğrulanmış planlı kontrol eksik veya güncel değil.','archives'),
  row('mirror','İkinci kopya',mirror.tone,mirror.value,'Dosya varlığı; fiziksel bağımsızlık ve bütünlük ayrı doğrulanır.'),
  row('remote','Üçüncü / uzak kopya',remote.tone,remote.value,'Bağımsız uzak depoyu IT doğrulamalı.'),
  row('docs','Teknik belgeler',docs.logical==='configured'?'neutral':'warn',docs.logical==='configured'?'Klasör tanımlı':docs.logical==='off'?'Klasör tanımsız':'Durum bilinmiyor','Belge sayısı ve tarih uyumu ayrı kontrol edilir.','documents'),
  row('alerts','E-posta bildirimi',data.alertConfigured===true?'neutral':'warn',data.alertConfigured===true?'Alıcı tanımlı':data.alertConfigured===false?'Tanımlı değil':'Durum bilinmiyor','Alıcı tanımı, mesajın teslimini kanıtlamaz.')
 ];
 if(!items.length)checks.push(row('empty','Yedek arşivi','warn','Yedek yok','İlk yedeği oluşturun veya IT ile görüşün.','archives'));
 for(const [key,label,required] of [['local','Birincil depo',true],['mirror','İkinci depo',data.mirrorState==='reachable'],['offsite','Uzak depo',data.offsiteState==='reachable']]){
  if(!required)continue;
  const space=data.capacity?.[key];
  if(space?.state!=='ok'||!validFree(space.free))checks.push(row('disk-'+key,label,space?.state==='critical'?'bad':'warn',space?.state==='critical'?'Kritik boş alan':space?.state==='warning'?'Boş alan azaldı':'Boş alan doğrulanamadı','Depolamayı IT kontrol etmeli; WAL dosyalarını elle silmeyin.'));
 }
 if(allowed){
  checks.push(row('pitr','Zaman bazlı kurtarma',point.tone,point.value,'Gerçek hedef ve kesintisiz zincir ayrı sınanır.','pitr'));
  if(point.tone==='neutral'&&!point.target)checks.push(row('pitr-drill','PITR provası','warn','Sınanan hedef görünmüyor','Gerçek hedefe erişim ayrı ortamda sınanmalıdır.','pitr'));
  if(!pitrStale&&['observed','warning'].includes(pitr?.state)){
   if(pitr.offsiteConfigured!==true)checks.push(row('pitr-remote','PITR uzak arşivi','warn',pitr.offsiteConfigured===false?'Tanımlı değil':'Durum bilinmiyor','Fiziksel temel yedek ve WAL için ayrı uzak arşiv gerekir.','pitr'));
   if(pitr.lastProtection?.ok===false)checks.push(row('pitr-protection','PITR koruma görevi','bad','Son görev başarısız','Ayrıntıyı IT sorumlusu incelemeli.','pitr'));
  }
  checks.push(row('versions','Belge sürümleri',docs.versions==='configured'?'neutral':'warn',docs.versions==='configured'?'Planlanabilir':docs.versions==='off'?'Kapalı':'Durum bilinmiyor','Gözlem zamanı, saniye düzeyinde dosya kurtarma değildir.','documents'));
  if(recovery?.activation?.enabled===true&&recovery.activation.quarantine===true)checks.push(row('quarantine','Dış gönderimler','warn','Karantinada','E-posta ve otomatik teslimler mutabakat yapılana kadar kapalı.','system'));
 }
 const issues=checks.filter(c=>['warn','bad'].includes(c.tone));
 const working=data.busy===true||refreshing;
 const tone=working?'neutral':issues.some(c=>c.tone==='bad')?'bad':issues.length?'warn':'neutral';
 const headline=refreshing?'Arşiv bilgileri yenileniyor':data.busy===true?'Yedek işlemi devam ediyor':issues.length?'Koruma kontrolleri gerekli':'Son kontrollerde açık uyarı görülmedi';
 const detail=working?'İşlem tamamlanınca güncel bilgileri kontrol edin.':issues.length?'Aşağıdaki maddeleri inceleyin. Bu durum tüm yedeklerin başarısız olduğu anlamına gelmez.':'Görünen sonuçlar mevcut kontrolleri gösterir; tam kurtarma veya gelecekteki koruma garantisi değildir.';
 return {current:true,checking:working,headline,tone,detail,checks,issues,point,docs,mirror,remote};
}
