## 15 Dosya güvenliği barındırma ve işletim

StorageProvider tutulur. Mevcut ZIP S3 öneriyor, M83 varsayılan disk öneriyor. Seçim dosya boyutundan ibaret değil: erişim, yedek, veri konumu, sürümleme, müşteri sözleşmesi ve işletim sorumlusu belirler. App’in geçici dosya sistemine üretim evrakı bırakılmaz. Disk seçilecekse kalıcı volume ve sunucu dışı doğrulanmış yedek; S3 seçilecekse private bucket, gerekli erişim ve retention politikası uygulanır. İçerik hash’i bütünlük kontrolüdür; erişim yetkisi veya değiştirilemezlik garantisi değildir.

Üretim için önerilen hedef: tek uygulama origin’i, TLS/nginx, Express API ve worker, PostgreSQL, Redis, özel dosya deposu, ayrı backup hedefi; Edge fabrikada. Bunun Türkiye’deki kiralık sunucu mu şirket içi makine mi olacağı henüz iş sahibi/BT kararıdır. Türkiye’de barındırmak tek başına tüm gizlilik ve sözleşme şartlarını çözmez. Savunma müşterisine ait çizimlerde müşteri sınıflandırması, sözleşme ve paylaşım yetkisi ayrıca belirlenmelidir. Gerçek hassas çizimler için onaylı barındırma kararı oluşmadan test ortamına yükleme yapılmamalı; geliştirme sentetik verilerle yürütülebilir.

Mevcut Netlify–Render–Neon bağlantısı öğrenme/prototip altyapısı olarak değerlidir. M83’teki hedef işletim kurulumu ile eşdeğer sayılmaz. Önce staging ve restore denemesi; sonra kontrollü cutover. Yeni ortam çalışmadan mevcut ortam kapatılmaz. Kullanıcının cloud seçimini daha sonra yapma tercihi korunur; bu rapor bulut hesabı açma veya servis taşıma işlemi değildir.

### İşletim ölçütleri

- API liveness süreç; readiness bağımlılıkların hizmet vermeye yeterliliği. Her health çağrısında gereksiz büyük dosya yazımı yapılmaz; güvenli, sınırlı probe kullanılır.
- Outbox gecikmesi, DEAD teslim, kuyruk büyümesi, Edge son görülme, disk doluluk, hata oranı, DB pool, backup başarı/yaş ve restore süresi izlenir.
- DB PITR/WAL kadar dosya yedek sıklığı da ölçülür. RPO/RTO bir ayar değil, test sonucu olmalıdır.
- Deploy migration tek yürütücü; önce yedek ve uyumluluk kontrolü. Yeni kod eski şemaya, eski kod yeni eklemelere dayanacak geçiş tasarlanır.
- Redis Pub/Sub iş defteri değildir. Kritik iş niyetleri DB’de tutulur; kuyruk yeniden oluşturulabilir.
- Oturum, Edge, SMTP ve DB sırları servis bazlı dağıtılır; loglarda redaction. Önceki görüşmede paylaşılmış gerçek kimlik bilgileri varsa değiştirilme durumu ayrıca kontrol edilir; bu raporda hiçbir sır yer almaz.

