# Çevrimdışı acil durum — ADMASOL 10.10.11
1. Veri kaybı şüphesinde ERP'de yeni yazma işlemlerini durdurun; IT'ye haber verin. Orijinal DB/veri klasörü, anahtarlar ve yedeklerin değişmez kopyasını koruyun.
2. ERP çalışıyorsa Veri Güvenliği Merkezi → Yedek Arşivi → Doğrula → Kurtarmaya seç; ERP çalışmıyorsa düzeltme/kurulum yapmadan bağımsız Recovery Tool kullanın: tools/admasol-recovery/ADMASOL-Recovery.cmd. Ayrıntılar aynı klasörde OKU-BENI.md'de. Node.js ve PostgreSQL 17 ikilileri, doğru anahtar ve orijinal .erp adı gerekir.
3. Üçüncü hedeften alınan şifreli arşiv yanlış anahtar veya arşiv adıyla doğrulanmıyorsa durun. Korumayı atlamayın. Key dosyasını hiçbir destek yazışmasına koymayın.
4. Tool'da yeni/benzersiz boş hedef ve boş ayrı port oluşturun; mevcut DB'ye veya data dizinine yöneltmeyin. Doğrulama ardından gerçek kurtarma ve sonuç raporunu alın. Başarısız rapor, açık dump veya yarım hedef üretimde kullanılmaz.
5. Sadece yeni hedefte iş kayıtları, migration, belge hash, kullanıcı yetkileri, stok/sipariş ve raporlar karşılaştırılır. E-posta/outbox karantinada kalır. PITR gerekirse PAKET-10.8-KURULUM.md üzerinden yetkili IT tarafından izole tatbikat yürütülür.
6. Aktif geçiş için iş sahibi onayı, canlı kaynak güvenlik yedeği, geri dönüş planı ve mevcut kontrollü geçiş prosedürü şart. Yanlış hedefse yönetilen rollback; DB'leri otomatik birleştirmeyin, eski ERP'yi silmeyin.
7. Zaman, neden, arşiv adı, kontrol sonucu, hedef küme kimliği, RPO/RTO, onay ve geri dönüş kararını kanıt tutanağına kaydedin.
