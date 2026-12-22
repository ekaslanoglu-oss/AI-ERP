// Her gözlemi mevcut güvenlik sınırlarını koruyarak kullanıcı eylemine çevirir.
export function protectionGuidance(check){
 const issue=check?.tone==='warn'||check?.tone==='bad';
 const advice={
  schedule:issue?'Son planlı kontrolü ve Windows görevini inceleyin.':'Son planlı kontrol başarılı; sonraki çalışma ayrıca izlenir.',
  mirror:issue?'İkinci konumu ve eksik dosyaları kontrol edin.':'Dosya var; bağımsız disk ve bütünlük ayrıca doğrulanır.',
  remote:issue?'Ayrı bir uzak depoyu ve erişimini hazırlayın.':'Dosya var; uzak bağımsızlık ve kurtarma ayrıca sınanır.',
  docs:issue?'Teknik belge klasörünü yapılandırın ve erişimi kontrol edin.':'Yedekteki dosya sayısı ve tarih uyumu ayrıca sınanır.',
  alerts:issue?'Bildirim alıcısını ayarlayın ve gerçek gönderimi sınayın.':'Alıcı tanımlı; teslimat ayrıca sınanır.',
  empty:'Uygunsa Şimdi yedek al ile ilk arşivi oluşturun.',
  pitr:issue?'Zaman aralığını ve zincir durumunu IT ile inceleyin.':'Arşiv gözlendi; seçilen hedefe dönüş ayrıca sınanır.',
  'pitr-drill':'Ayrı ortamda gerçek hedef zaman provası yapın.',
  'pitr-remote':'Fiziksel yedek ve WAL için ayrı uzak arşiv hazırlayın.',
  'pitr-protection':'Son koruma görevi hatasını inceleyin.',
  versions:issue?'Belge sürümü saklama ayarını IT ile değerlendirin.':'Kayıt zamanları, saniye düzeyi dosya kurtarma garantisi değildir.',
  quarantine:'Dış gönderimler mutabakat tamamlanana kadar kapalı kalmalıdır.'
 };
 const disk=String(check?.id??'').startsWith('disk-');
 return {text:disk?'Boş alanı ve saklama politikasını kontrol edin. WAL dosyalarını elle silmeyin.':advice[check?.id]||check?.detail||'Güncel durumu inceleyin.',owner:issue?(check?.id==='empty'?'Yetkili ERP yöneticisi':check?.id==='quarantine'?'ERP / IT yöneticisi':'IT sorumlusu'):null};
}
