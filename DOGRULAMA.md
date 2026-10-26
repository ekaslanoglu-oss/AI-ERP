# Paket doğrulaması — 26 Ekim 2026

- 563 JavaScript/MJS dosyası Node.js v24.22.1 `node --check` kontrolünden geçti.
- Yerel JavaScript import hedefleri kontrol edildi; eksik hedef yok.
- 805 proje dosyasının SHA-256 manifest kontrolü geçti.
- 183 tablo adayı ve 292 FK hedefi kontrol edildi; hedefi olmayan FK yok.
- 474 endpoint yöntemi/yolu benzersiz; izin referansları eşleşiyor. Login erişimi mevcut oturum şartına bağlanmadı.
- 6 paket davranış testi geçti: katalog kontrolü; önizlemede yazmama/mevcut dosyayı koruma/tekrar çalıştırma; symlink reddi; değiştirilmiş kaynağı yazmadan reddetme; taslakların sahte başarı vermemesi; transaction taşıma/hata yayılımı.
- 1495 eski proje dosyası geçiş envanterine alındı. Birebir otomatik semantik dönüşüm yapılmadı.
- Gerçek .env, DB parolası veya storage erişim anahtarı pakete konmadı.

Yeniden kontrol:

```powershell
node kontrol.mjs
node --test tests/package.test.mjs
```

Bu kontroller ERP işlevlerini doğrulamaz. Gerçek PostgreSQL, Redis, tarayıcı React build, dış cihaz, SMTP veya e-belge entegrasyonu çalıştırılmadı. JSX sayfaları statik taslak; frontend build bu paketle test edilmedi. Node 24 burada kullanılan test ortamıdır; kullanıcının runtime/lock uyumu ayrıca doğrulanacak.

Installer yerel proje üzerinde tek kullanıcı çalıştırması içindir. Çalıştırırken başka süreçlerin hedef klasörü/symlinkleri değiştirmemesi gerekir. Çok dosyalı kopya atomik değildir; kesilirse tekrar çalıştırılabilir. Çakışan mevcut dosya otomatik güncellenmez. Manifest yanlışlıkla bozulmayı tespit eder; dijital imza veya güven zinciri değildir.
