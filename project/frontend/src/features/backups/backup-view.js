// Sunucunun mevcut durum sözleşmesini kullanıcı diline çevirir. API çağrısı yapmaz.
export const kinds={manual:'Manuel yedek',daily:'Günlük otomatik yedek',weekly:'Haftalık otomatik yedek',monthly:'Aylık otomatik yedek',release:'Sürüm güvenlik yedeği'};
export const backupKind=name=>String(name??'').split('-')[0];
export const backupLabel=name=>kinds[backupKind(name)]??'Yedek';
export function dateLabel(value){
 const d=new Date(value??NaN);
 return Number.isNaN(d.getTime())?'Kayıt yok':d.toLocaleString('tr-TR',{timeZone:'Europe/Istanbul',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'});
}
export function sizeLabel(bytes){
 if(typeof bytes!=='number'||!Number.isFinite(bytes)||bytes<0)return 'Ölçülemedi';
 const [divisor,unit]=bytes>=1e9?[1e9,'GB']:bytes>=1e6?[1e6,'MB']:bytes>=1e3?[1e3,'KB']:[1,'B'];
 return (bytes/divisor).toLocaleString('tr-TR',{maximumFractionDigits:2})+' '+unit;
}
export function actorLabel(actor,user){
 if(actor==='scheduler')return 'Otomatik sistem';
 if(actor==='cli')return 'Yönetici komutu';
 if(actor!=null&&user?.id!=null&&String(actor)===String(user.id))return user.full_name||'Siz';
 return actor==null?'Bilinmiyor':'Yetkili kullanıcı';
}
export const eventName=e=>typeof e?.name==='string'?e.name:typeof e?.name?.name==='string'?e.name.name:'—';
const operations={create:'Yedekleme',copy:'İkinci kopya',offsite:'Uzak kopya',documents:'Belge sürümü çıkarma',verify:'Bütünlük kontrolü',download:'Yedek indirme',restore:'İzole geri yükleme',cleanup:'Kurtarma temizliği',prune:'Otomatik saklama temizliği',expire:'Eski yerel kopya temizliği',alert:'E-posta bildirimi'};
const states={start:'başladı',ok:'başarılı',failed:'başarısız',request:'istendi'};
export function eventParts(e){const [op,state]=String(e?.event??'').split('.');return {op,state};}
export function eventLabel(e){
 const {op,state}=eventParts(e);
 if(op==='create'&&e.actor==='scheduler'&&state==='ok')return 'Otomatik yedekleme kontrolü tamamlandı';
 if(op==='download'&&state==='request')return 'Şifreli indirme istendi';
 return (operations[op]??'Diğer işlem')+' '+(states[state]??'— durum bilinmiyor');
}
// Olaylarda işlem kimliği yok. Sadece bitişik, aynı aktör ve dosyaya ait
// start → copy → ok/failed dizilerini birleştir; eksik/şüpheli kayıtları ayrı bırak.
export function groupEvents(events=[]){
 const rows=[...events].reverse(); const groups=[];
 for(let i=0;i<rows.length;){
  const first=rows[i]; const {op,state}=eventParts(first); const name=eventName(first);
  let end=i;
  if(state==='start'&&name!=='—'){
   let j=i+1;
   if(op==='create'&&j<rows.length&&rows[j].actor===first.actor&&eventName(rows[j])===name&&['copy.ok','copy.failed'].includes(rows[j].event))j++;
   if(j<rows.length&&rows[j].actor===first.actor&&eventName(rows[j])===name&&[op+'.ok',op+'.failed'].includes(rows[j].event))end=j;
  }
  const entries=rows.slice(i,end+1); const terminal=entries.at(-1);
  groups.push({entries,terminal,hasFailure:entries.some(e=>eventParts(e).state==='failed')});
  i=end+1;
 }
 return groups.reverse();
}
export function filterBackups(items,filter){
 return items.filter(i=>filter==='all'||(filter==='auto'?['daily','weekly','monthly'].includes(backupKind(i.name)):backupKind(i.name)===filter));
}
export function backupSummary(data){
 const items=data?.items??[];
 const reachable=data?.mirrorState==='reachable';
 return {total:items.reduce((sum,i)=>sum+i.bytes,0),copies:reachable?items.filter(i=>i.copyPresent===true).length:null,latest:items[0]??null};
}
export function health(data,stale=false){
 if(!data||stale)return {tone:'warn',title:'Güncel durum doğrulanamadı',detail:'Sunucuya yeniden bağlanmak için ekranı yenileyin. Önceki bilgiler güncel olmayabilir.'};
 if(data.busy)return {tone:'neutral',title:'Yedek işlemi devam ediyor',detail:'İşlem bitince durumu yenileyin. Yeni yedekleme veya doğrulama başlatılamaz.'};
 if(data.capacity&&Object.values(data.capacity).some(x=>x&&typeof x==='object'&&['critical','warning','unknown'].includes(x.state)))return {tone:'warn',title:'Depolama kapasitesi kontrolü gerekli',detail:'Boş alan düşük veya ölçülemedi. Canlı PostgreSQL WAL dosyalarını elle silmeyin; IT sorumlusuna başvurun.'};
 if(data.offsiteState==='unavailable'||data.offsiteState==='reachable'&&data.items?.some(i=>i.offsitePresent!==true))return {tone:'warn',title:'Uzak kopyalar kontrol edilmeli',detail:'Yerel arşivleri koruyun. Uzak depo ve eksik kopyaları IT sorumlusu incelemeli.'};
 if(data.overdue||!data.lastCheck)return {tone:'warn',title:'Otomatik kontrol incelenmeli',detail:'Son 26 saatte doğrulanmış planlı kontrol bulunamadı. Windows zamanlayıcısını kontrol edin.'};
 if(data.mirrorState==='unavailable')return {tone:'warn',title:'İkinci konuma ulaşılamıyor',detail:'Yerel yedekleri koruyun ve sistem yöneticinize bildirin.'};
 if(!data.items?.length)return {tone:'warn',title:'Henüz yedek bulunmuyor',detail:'Yedek oluşturun veya sistem yöneticinizden yardım alın.'};
 if(data.mirrorState==='reachable'&&data.items.some(i=>i.copyPresent!==true))return {tone:'warn',title:'Eksik ikinci kopyalar var',detail:'Sistem yöneticisi ikinci kopyaları kontrol etmeli.'};
 if(data.mirrorState!=='reachable'||!data.documents||!data.alertConfigured)return {tone:'warn',title:'Son otomatik kontrol başarılı, koruma ayarları eksik',detail:'İkinci konum, belge ve bildirim ayarlarını aşağıda inceleyin.'};
 return {tone:'ok',title:'Son otomatik kontrol başarılı',detail:'Bu sonuç son kontrolü gösterir; gelecekteki zamanlayıcı çalışmasını veya tam kurtarmayı garanti etmez.'};
}
