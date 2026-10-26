# Talaşlı İmalat ERP — mimari v3

Bu paket kodlanacak hedef mimaridir; çalışan veya üretime hazır ERP değildir. React + Vite + Tailwind, JavaScript/ESM, Express, Sequelize ve PostgreSQL korunur. 83 sayfalık M83 ana referanstır; P38/P25 ve eski ZIP karşılaştırma kaynaklarıdır. Açık iş kararları ve öneriler, onaylı kararlarla karıştırılmaz.

1. Önce `MIMARI-REHBERI.html` dosyasını tarayıcıda aç.
2. `proje/docs/v3/architecture.md`, `module-guide.md`, `data-dictionary.md` ve `open-questions.md` dosyalarını oku.
3. `DOSYA-INDEKSI.csv` her dosyanın amacını ve gerçek uygulama durumunu; `DOSYA-AGACI.txt` klasör yapısını gösterir.
4. Mevcut projeyi yedekle veya temiz Git commit al. ZIP'i mevcut proje üzerine topluca yapıştırma.
5. Bu ZIP'in açıldığı klasörde PowerShell terminali aç. Önizleme:

```powershell
node ekle.mjs --target "C:\Users\emrec\Desktop\talasli-imalat-erp"
```

Önizleme dosya yazmaz. `conflicts` mevcut ve farklı dosyalardır; otomatik değişmez. Listeyi inceleyip yalnız eksik dosyaları eklemek için:

```powershell
node ekle.mjs --target "C:\Users\emrec\Desktop\talasli-imalat-erp" --apply
```

Araç dosyaları silmez, üzerine yazmaz, paket yüklemez, migration çalıştırmaz veya deploy yapmaz. Kesilirse tekrar çalıştırılabilir. Aynı içerik atlanır. Yeni dosyalar henüz router'a bağlı değildir. Mevcut sağlık uçları ve bağlantı dosyaları elle korunur. Eklemek uygulamayı yeni mimariye taşımayı tamamlamaz.

## İlk kodlama sırası

1. Gerçek package.json, database.js, app.js, server.js ve mevcut lock dosyasını incele; tek Sequelize bağlantısına geçişi planla. `pg` ayrı pool değil Sequelize sürücüsü olabilir.
2. Minimum system/core + kullanıcı/rol/session/audit/idempotency migration'larını uygula. Şema ve yetkiler için geçici test DB kullan; canlıda sync/force/alter yok.
3. Login/logout/session rotation + permission_version + kayıt ve alan yetkisini uçtan uca tamamla.
4. Müşteri/parça/revizyon/rota/BOM ve stok/lot temelini yaz.
5. Sipariş → iş emri → rezerv → üretim bildirimi → kalite serbest bırakma → kısmi sevk dikey akışını tamamla.
6. Aynı transaction içinde iş değişikliği + audit + outbox yaz; abone teslimlerini ayrı worker ile işle.
7. Edge, tam QMS ve muhasebe kapsamını faz/onay kararlarına göre aç.

`PLANLANDI` dosyalar uygulanmamış işlevlerdir; backend taslakları hata verir. `SOZLESME` veri/sabit tanımıdır, uygulama değildir. `UYGULANDI` yalnız paket aracı ve küçük teknik yardımcılar içindir. Ayrıntı `DOGRULAMA.md` içindedir.
