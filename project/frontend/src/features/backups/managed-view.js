// Pure state interpretation: a reachable API or an unrelated operation is not
// proof that the particular requested transition succeeded.
export function maintenanceView(status,intent,now=Date.now()){
 if(!status){
  return intent?{show:true,title:'Bağlantı bekleniyor',detail:'İşlemin sonucu henüz doğrulanamadı. Yeniden geçiş isteği göndermeyin.',canReturn:false}:{show:false};
 }
 if(status.managed!==true){
  return intent?{show:true,title:'Yönetilen işlem doğrulanamadı',detail:'Hizmet yöneticisi doğrulanamadı. Aktif ERP durumunu kontrol edin.',canReturn:status.apiReady===true}:{show:false};
 }
 if(status.phase==='needs_operator')return {show:true,title:'Yönetici incelemesi gerekli',detail:'Geçişin veya ERP açılışının sonucu doğrulanamadı. Veritabanını elle değiştirmeyin. Sistem yöneticinize başvurun.',canReturn:false};
 if(status.busy===true){
  const labels={queued:'İstek kabul edildi',draining:'ERP güvenli şekilde durduruluyor',switching:'Güvenlik yedeği, doğrulama ve geçiş',starting:'ERP yeniden başlatılıyor'};
  return {show:true,title:labels[status.phase]||'ERP bakımda',detail:'ERP hizmeti bakımda. Tarayıcı kapansa da işlem yerel hizmet yöneticisinde devam eder. Bilgisayarı veya hizmeti kapatmayın.',canReturn:false};
 }
 if(status.apiReady!==true)return {show:true,title:'ERP bağlantısı bekleniyor',detail:'Hizmet henüz hazır değil. Sistem yöneticinize başvurun; tekrar işlem başlatmayın.',canReturn:false};
 if(!intent)return {show:false};
 if(status.matched===true&&status.phase==='complete')return {show:true,title:'Geçiş tamamlandı',detail:'ERP yeniden açıldı. Yeniden oturum açın ve iş kayıtlarını kontrol edin. E-posta ve otomatik teslimler karantinada kalır.',canReturn:true,success:true};
 if(status.matched===true&&status.phase==='failed')return {show:true,title:'Geçiş tamamlanamadı',detail:'ERP erişilebilir, ancak istenen geçiş başarılı olarak doğrulanmadı. Aktif sistem durumunu incelemeden tekrar işlem başlatmayın.',canReturn:true};
 if(now-intent.at<15000)return {show:true,title:'İşlem sonucu bekleniyor',detail:'İstek durumunu doğruluyoruz. Tekrar göndermeyin.',canReturn:false};
 return {show:true,title:'İşlem sonucu doğrulanamadı',detail:'Bu isteğe ait tamamlanma kaydı bulunamadı. Aktif ERP durumunu kontrol edin.',canReturn:true};
}
