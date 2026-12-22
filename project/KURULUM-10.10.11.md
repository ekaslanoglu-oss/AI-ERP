# ADMASOL ERP & MES — Veri Güvenliği Merkezi 10.10.11
22 Aralık 2026 · Tam kaynak teslimi · Kaynak: bu çalışmada verilen project(3).zip

Bu belge ve docs/10.10-final/FINAL-10.10.11.md önceki 10.10.7 belgelerinin teknik açıklamalarını günceller. Eski dökümanlar ve görseller geçmiş sürümlere aittir. Sistemin 10 bölümü, diğer ERP/MES modülleri, mevcut 53 migration, Recovery Tool ve mevcut görev/Windows hizmet yapılandırmaları korunmuştur. Bu yeni sürüm UI ve backend değişiklikleri içerir; yeni migration veya npm bağımlılığı eklenmemiştir. Tam kaynak paketidir; üzerinde müşteri verisi yoktur.

## 1. Mevcut sistem
- Yetkili bakım penceresi belirleyin. Açık yedek/kurtarma, PITR ve aktif geçiş işlemlerinin tamamlanmasını bekleyin.
- Kaynak kod, gerçek .env dosyaları, yapılandırmalar, anahtarlar, PostgreSQL data dizinleri ve aktif durum/karantina kaydı için ayrı, güvenli kopya alın. Mümkünse release arşivi oluşturup orijinal adı ile doğrulayın.
- Canlı kaynak ve çalışır dist kopyasını ayırın. Yedek görevlerinin önceki durumunu kaydedin; eski PAKET-10.9-FINAL.md bölüm 1'deki bakım prosedürünü uygulayın. PostgreSQL data ve anahtar dizinleri asla silinmez.
- Yeni ZIP'i farklı bir klasöre çıkarın. Kaynak karşılaştırması ve testten sonra sadece dosyaları mevcut project köküne birleştirin; tüm backend/frontend klasörünü silmeyin. .env.example ile gerçek .env'yi değiştirmeyin.
- 10.10.11 yeni migration gerektirmez. Mevcut şema durumunu doğru hedefi doğrulayarak kontrol edebilirsiniz; sırf bu sürüm için migration çalıştırmayın.

## 2. Test ve derleme (Windows PowerShell, proje kökünden)
Node.js 24, mevcut platformun PostgreSQL 17 araçları ve uygun yetkili bakımı kullanın. Testler müşteri .env dosyaları olmadan ayrı kaynakta yürütülmelidir.

```powershell
cd backend
npm.cmd ci
npm.cmd test
npm.cmd run check
npm.cmd run models:check
cd ../frontend
npm.cmd ci
node --test tests/*.test.js
$env:VITE_API_BASE_URL='/api/v1'
npm.cmd run build
cd ..
node --test tools/admasol-recovery/test/*.test.mjs
```

ZIP'te göreli /api/v1 ile oluşturulmuş frontend/dist vardır. Canlı Netlify/imzalı proxy veya yerel Windows host için mevcut dağıtım prosedürünü ve SPA fallback'i koruyun. Sadece aktif yapılandırmanın API yolu farklıysa doğru güvenli değeri kullanarak yeniden derleyin. Mevcut backend ve frontend hizmetini yetkili prosedürle yeniden başlatın. Ortam doğrulanmadan otomatik görevleri yeniden etkinleştirmeyin.

## 3. Yeni ve mevcut ayarlar
- RECOVERY_UPLOAD_MAX_BYTES varsayılan 33554432 (32 MiB); örneğin 1073741824 (1 GiB), en çok 8589934592 (8 GiB) yalnız disk, proxy, güvenlik ve performans testi sonrası. Büyük dosyalarda 4 MiB parça; proxy'nin bu boyutu ve uygun zaman aşımını desteklemesi gerekir. Mevcut dosya adını değiştirmeyin. Kesintide aynı sahip hesabı ve aynı dosyayla bekleyen kayıttan devam edin. üç bekleyen yükleme kotası vardır.
- RECOVERY_WORKSPACE_ENABLED=true yalnız ayrı kurtarma kümesi gerçek kimlik/rol kontrolleri sağlanınca. Üretim için ayrıca RECOVERY_WORKSPACE_LOCAL_PRODUCTION=true, CLIENT_URL/aktif ve ayrı DB URL'lerinin tamamı loopback. Uzak üretim açılamaz. Varsayılan false.
- PITR_ENABLED / PITR_CONFIG_FILE, doküman gözlemleri, yerel birincil/ikinci depolar, scratch dizini mevcut 10.8–10.9 prosedürüne bağlıdır. Fiziksel PITR işlemleri yetkili CLI'da kalır.
- BACKUP_OFFSITE_DIR bağımsız fiziksel hedef olmalı. BACKUP_AUTO_PRUNE varsayılan false; gerçek tatbikat ve doğrulama olmadan otomatik saklamayı açmayın.
- BACKUP_MIN_FREE_MB / BACKUP_WARN_FREE_MB disk eşikleri. Anahtar ve arşiv konumlarını erişim yetkisi ile ayırın; örnek anahtar veya şifre üretime taşınmaz.
- Boş olarak yapılandırılmış belge kökü mevcut güvenlik kontratı gereği reddedilir. Gerçek belge kökünü doğrulayın veya IT prosedüründe bilerek belgesiz konfigürasyonu seçin.
- Tarayıcıda SHA-256/doğrulanmış indirme HTTPS veya güvenli loopback gerektirir. PDF/PNG/JPEG/WebP önizleme; tek belge başına 64 MiB. Önceki sürümün manifest hash'i bulunmayan kurtarma kaydı için aynı arşivi yeni ayrı hedefe yeniden kurtarın.

## 4. Başlatma ve kabul
```powershell
cd backend
npm.cmd run backup:check
npm.cmd run restore:active -- status
npm.cmd run pitr -- status "--config=ONAYLI_PITR_CONFIG_YOLU"
```
İlgili özellik kurulu değilse ilgili komutu çalıştırmayın. backup:check çıkış 2 inceleme gerektiren durumdur. Gerçek yedekle doğrula, ayrı hedefte kurtar, belge indir/önizle, sayı/versiyon karşılaştır, yetkiyi sınayın. Canlı geçiş ve rollback yalnız onaylı test ortamı ve yetkili iş sahibi ile yürütülür. Başarılı test sonrası daha önce etkin olan görevleri onaylı durumuna döndürün.

## 5. Geri alma
Geçişten önceki kaynak ve derlemeyi geri alın. Canlı DB, aktif işaretçi, iş kayıtları, anahtarlar ve karantina dosyalarını silmeyin. Kaynak geri alma, gerçek aktif DB geçişini geri almaz. Gerçek geçiş için mevcut yetkili rollback akışını kullanın; yeni sürümde oluşan kurtarma işleri eski sürümde kullanılmadan önce IT kontrolünden geçirilmelidir.

## 6. Ek belgeler
- ADMASOL_10.10.11_KURULUM_VE_KABUL.pdf — kullanım, kurulum, kabul.
- docs/10.10-final/FINAL-10.10.11.md — gereksinim ve test matrisi.
- docs/10.10-final/ACIL-DURUM-10.10.11.md — çevrimdışı kısa runbook.
- PAKET-10.8-KURULUM.md, PAKET-10.9-FINAL.md — fiziksel PITR ve 3 kopya altyapısı; mevcut sürüm notlarıyla beraber.
- tools/admasol-recovery/OKU-BENI.md — bağımsız Recovery Tool ayrıntılı prosedürü.
