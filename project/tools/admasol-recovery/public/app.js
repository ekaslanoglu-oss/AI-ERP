'use strict';
const $=id=>document.getElementById(id);
let token='',timer=null,polling=false,latest=null,defaultsSet=false;
const states={idle:'Arşiv bekleniyor.',verifying:'Şifreli arşiv doğrulanıyor…',verified:'Arşiv bütünlüğü doğrulandı.',preflight:'Hedef ve PostgreSQL araçları kontrol ediliyor…',extract:'Arşiv ayrı geçici klasöre açılıyor…',initialize:'Yeni PostgreSQL kümesi oluşturuluyor…',start:'Ayrı PostgreSQL başlatılıyor…',create_database:'Sınırlı veritabanı hesabı oluşturuluyor…',restore_database:'Veritabanı geri yükleniyor…',validate:'Tablolar ve iş kayıtları doğrulanıyor…',stop:'Kurtarma ortamı güvenli şekilde kapatılıyor…',complete:'Kurtarma tamamlandı.',failed:'İşlem tamamlanamadı.'};
const errors={ACCESS_DENIED:'Erişim kodu doğru değil.',INVALID_KEY:'Anahtar dosyasının biçimi geçersiz.',INVALID_ARCHIVE:'Arşiv geçerli değil.',ORIGINAL_NAME_REQUIRED:'Orijinal arşiv adını eksiksiz yazın.',INVALID_BUNDLE:'Arşiv içeriği desteklenmiyor veya bozuk.',RECOVERY_FAILED:'İşlem doğrulanamadı. Dosya yolu, anahtar, orijinal ad ve ortamı kontrol edin.',PG_VERSION_MISMATCH:'PostgreSQL araçları aynı ve 17 veya daha yeni ana sürümde olmalı.',PG_DUMP_VERSION_NEWER:'Arşiv daha yeni PostgreSQL ile alınmış. Uygun PostgreSQL sürümünü kurun.',PG_DUMP_VERSION_UNVERIFIED:'PostgreSQL dump sürümü okunamadı.',PG_TOOL_UNAVAILABLE:'PostgreSQL aracı başlatılamadı.',PG_TOOL_FAILED:'PostgreSQL işlemi başarısız. Sonuç raporunu ve özel kurtarma klasöründeki kayıtları inceleyin.',PORT_BUSY:'Seçilen port başka bir uygulama tarafından kullanılıyor.',PORT_REQUIRED:'Mevcut ERP portlarından farklı ve geçerli bir port seçin.',PASSWORD_POLICY:'Yeni parolalar en az 16 karakter, birbirinden farklı ve belirtilen karakterlerden oluşmalı.',DISK_SPACE_LOW:'Kurtarma için disk alanı yetersiz.',ARCHIVE_CHANGED:'Arşiv doğrulamadan sonra değişmiş; yeniden doğrulayın.',VERIFY_FIRST:'Önce arşivi doğrulayın.',BUSY:'Başka bir işlem devam ediyor.',LOCAL_PATH_REQUIRED:'Tam, yerel dosya veya klasör yolu girin.',DIRECTORY_REQUIRED:'Var olan bir klasörü seçin.',REGULAR_FILE_REQUIRED:'Normal bir dosya seçin.',CLUSTER_ID_MISMATCH:'Yeni kümenin kimliği doğrulanamadı. İşlem durduruldu.',CLUSTER_STOP_UNVERIFIED:'Kurtarma PostgreSQL durumu doğrulanamadı. Yönetici incelemeli.'};
function add(parent,tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;parent.append(e);return e;}
function detail(parent,rows){const dl=add(parent,'dl',undefined,'details');for(const [k,v] of rows){add(dl,'dt',k);add(dl,'dd',String(v??'Bilinmiyor'));}return dl;}
function fmtDate(v){if(!v)return 'Bilinmiyor';return new Date(v).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'});}
function fmtSize(n){return (n/1000000).toLocaleString('tr-TR',{maximumFractionDigits:2})+' MB';}
async function api(path,data){
 const headers={'X-Recovery-Token':token};
 if(data!==undefined)headers['Content-Type']='application/json';
 const r=await fetch(path,{method:data===undefined?'GET':'POST',headers,body:data===undefined?undefined:JSON.stringify(data),cache:'no-store',signal:AbortSignal.timeout(12000)});
 const s=await r.json();if(!r.ok)throw Error(s.error||'RECOVERY_FAILED');return s;
}
function disableForms(value){for(const id of ['verifyForm','restoreForm'])for(const x of $(id).elements)x.disabled=value;}
function render(s){
 latest=s;const phase=s.phase;const busy=s.busy===true;
 if(!defaultsSet){for(const k of ['outputParent','pgBin','port'])$(k).value=s.defaults[k];defaultsSet=true;}
 $('stateText').textContent=states[phase]||'Durum bilinmiyor.';
 $('progress').hidden=!busy;
 $('stateHelp').textContent=busy?'Bilgisayarı ve kurtarma penceresini kapatmayın.':phase==='failed'?(errors[s.error]||'Teknik hata: '+(s.error||'Bilinmiyor')):phase==='complete'?'Sonuç dosyasını saklayın. ERP etkinleştirmesi henüz yapılmadı.':'Canlı ERP değiştirilmez.';
 disableForms(busy);
 const current=phase==='complete'||phase==='failed'&&s.report?'step3':s.verified||busy&&phase!=='verifying'?'step2':'step1';
 for(const id of ['step1','step2','step3'])$(id).classList.toggle('current',id===current);
 const v=s.verified||s.archive||s.report?.archive;
 $('verified').hidden=!v;
 if(v){
  const e=$('verified');e.replaceChildren();add(e,'h3','Şifreli arşiv doğrulandı');
  detail(e,[['Arşiv',v.name],['Boyut',fmtSize(v.bytes)],['Harici dosyalar',v.documents],['Yedekleme başlangıcı',v.metadata?fmtDate(v.metadata.startedAt):'Eski arşiv; doğrulanmış tarih yok'],['SHA-256',v.sha256]]);
  if(v.metadata?.pointInTime)detail(e,[['PITR hedefi',fmtDate(v.metadata.pointInTime.targetAt)],['Belge zaman uyumu',v.metadata.pointInTime.documents==='operator-confirmed'?'IT sorumlusu onayı; otomatik zaman eşleşmesi değil':'Harici belge klasörü tanımlı değildi']]);
  add(e,'p','Bu adımın başarısı tek başına veritabanının geri yüklenebildiğini göstermez.');
 }
 $('targetCard').hidden=!(s.verified||busy&&phase!=='verifying');
 $('resultCard').hidden=!(phase==='failed'||phase==='complete');
 if(phase==='failed'||phase==='complete'){
  const e=$('result');e.replaceChildren();
  const r=s.report;
  if(phase==='failed'){
   add(e,'h3','Başarısız — canlı ERP değiştirilmedi','error');
   add(e,'p',errors[s.error]||'Teknik hata: '+s.error,'error');
   if(r){detail(e,[['Aşama',states[r.failedPhase]||r.failedPhase],['Kurtarma klasörü',r.folder],['PostgreSQL aracı',r.diagnostic?.tool||'—'],['Araç çıkış kodu',r.diagnostic?.exitCode??'—'],['Tanı kategorisi',r.diagnostic?.hint||'—'],['Yeni PostgreSQL durduruldu',r.postgres?.stopped===true?'Evet':r.postgres?.stopped===false?'Doğrulanamadı':'Başlatılmadı']]);add(e,'p','Yeni kurtarma klasörünü incelemeden kullanmayın. Bu kayıt başarı değildir.','warn');}
   else add(e,'p','Yeni hedef oluşturulmamış olabilir. Arşivi yeniden doğrulamadan işlem tekrar başlatılmaz.');
  }else if(r){
   add(e,'h3','Veritabanı ve belgeler kurtarıldı');
   add(e,'p','Yeni PostgreSQL kapatıldı. Aktif ERP ve dış hizmetler değiştirilmedi.');
   const d=r.database,c=add(e,'div',undefined,'counts');
   for(const [label,n] of [['Tablo',d.tables],['Migration',d.migrationCount],['Harici dosya',r.documentFileCount]]){const b=add(c,'div');add(b,'strong',String(n));add(b,'small',label);}
   detail(e,[['Kurtarma klasörü',r.folder],['Veritabanı',r.postgres.database],['Bağlantı',r.postgres.host+':'+r.postgres.port],['ERP rolü',r.postgres.appRole],['Küme kimliği',r.postgres.systemIdentifier],['Teknik belgeler',r.documentsDirectory||'Arşivde belge yok'],['Rapor','recovery-report.json']]);
   add(e,'h3','Sürüm uyumu');
   add(e,'p',d.compatible?'Sürüm migration listesi ve seçili iş tabloları eşleşiyor. İşlevsel ERP kabul testi hâlâ gerekir.':d.missing.length+' eksik, '+d.unknown.length+' tanınmayan migration. Canlı kullanım öncesinde değerlendirilmelidir.',d.compatible?'':'warn');
   if(d.missing.length||d.unknown.length){const l=add(e,'details');add(l,'summary','Migration ayrıntıları');const ul=add(l,'ul');for(const n of d.missing)add(ul,'li','Eksik: '+n);for(const n of d.unknown)add(ul,'li','Tanınmayan: '+n);}
   add(e,'h3','İş verileri kontrolü');detail(e,d.business.map(x=>[x.label,x.count===null?'Tablo yok':x.count+' kayıt']));
   if(r.documentFiles.length){const l=add(e,'details');add(l,'summary','Kurtarılan belgeler ve SHA-256 (ilk 100)');for(const f of r.documentFiles){add(l,'p',f.name+' · '+f.bytes+' bayt · '+f.sha256);}}
   add(e,'p','Sonraki adım: IT sorumlusu, kurulum kılavuzundaki devreye alma kontrol listesine göre ERP’yi bu yeni ortama bağlar.');
  }
 }
}
async function update(){
 if(polling||!token)return;polling=true;
 try{render(await api('/api/status'));}catch(e){disableForms(true);$('stateText').textContent='Bağlantı bekleniyor. İşlem sonucu doğrulanamadı.';$('stateHelp').textContent='Yeniden istek göndermeyin. Araç penceresini kontrol edin.';}
 finally{polling=false;}
}
$('login').addEventListener('submit',async e=>{e.preventDefault();token=$('token').value.trim();try{const s=await api('/api/status');$('token').value='';$('auth').hidden=true;$('work').hidden=false;render(s);timer=setInterval(update,1500);}catch(err){token='';$('authError').textContent=errors[err.message]||'Kurtarma aracına bağlanılamadı.';}});
async function submit(path,data){
 if(latest?.busy)return;disableForms(true);
 try{await api(path,data);await update();}
 catch(e){$('stateText').textContent=errors[e.message]||'İstek sonucu doğrulanamadı.';await update();}
}
$('verifyForm').addEventListener('submit',e=>{e.preventDefault();$('confirmed').checked=false;void submit('/api/verify',{archive:$('archive').value,key:$('key').value,originalName:$('originalName').value});});
$('restoreForm').addEventListener('submit',e=>{e.preventDefault();if(!latest?.verificationId)return;const data={verificationId:latest.verificationId,outputParent:$('outputParent').value,pgBin:$('pgBin').value,port:Number($('port').value),adminPassword:$('adminPassword').value,appPassword:$('appPassword').value,confirmed:$('confirmed').checked};$('adminPassword').value='';$('appPassword').value='';$('confirmed').checked=false;void submit('/api/restore',data).finally(()=>{data.adminPassword='';data.appPassword='';});});
