# Paket 04 — Depolar, sayım fişleri ve transferler

Paket 03 uygulanmışsa yalnız 04 arşivini, orijinal proje için 01–04 birleşik arşivini proje köküne açın. İki arşivi birlikte uygulamak gerekmez. Birleşik arşivde önceki paketlerin notlarını da izleyin.

## Test ortamında kurulum

1. Kodun ve veritabanının yedeğini alın. Ayrı test ortamında backend klasöründe `npm run db:migrate:status` ile bekleyen işlemleri kontrol edin. `npm run db:migrate` ile sırasıyla uygulayın. Bu paketteki yeni migration 20261214000200-stock-documents.js. Depo kaydı oluştuktan sonra otomatik geri alma engellenir.
2. Sistem yöneticisine 11 izin eklenir. Diğer rollere görevlerine göre stock.items.read ile ilgili bölümün okuma ve işlem izinlerini verin. Depo için stock.warehouses.read/create/update, sayım için stock.stocktakes.read/create/count/approve ve transfer için stock.transfers.read/create/dispatch/receive kullanılır. Oturumu yenileyin.
3. Depolar sekmesinde depo oluşturun. Mevcut aktif rafları doğru depoya bağlayın. Otomatik atama yapılmaz. Ekranda bağlı rafı başka depoya taşıma yoktur.

## Kabul kontrolleri

- Her fişte tek lot işlenir. Sayım fişine fiziksel miktarı girin. Fark varsa gerekçe girin. Bakiyenin ancak onayda değiştiğini doğrulayın. Arada hareket varsa yeniden sayın. Tahsis altına inen sayım onaylanmamalı.
- Serbest bırakılmış, tahsissiz bir lotu başka bir aktif rafa gönderin. Tek raf ilişkisini korumak için sadece tam lot taşınır. Gönderimde kaynak bakiyesi düşer, teslim alınana kadar lot yoldadır ve kullanılabilir stokta görünmez. Hedefte teslim alınca aynı lot ve GKK numarasıyla bakiye geri gelir. İkinci teslim denemesi ek hareket oluşturmamalı.
- Mevcut doğrudan sayım düzeltmesi kendi izniyle çalışmaya devam eder. Yeni sayım onayı bu eski işlemi kapsamaz.

## Doğrulama

115 backend ve 10 frontend testi geçti. Model kontrolü ve 267 frontend kaynak dosyasının sözdizimi kontrolü geçti. PostgreSQL entegrasyon testi eklendi. Ayrı test veritabanı olmadığı için migration ve entegrasyon testi çalıştırılmadı. Canlı veritabanını test için kullanmayın. Linux Rollup bağımlılığı eksik olduğundan frontend üretim derlemesi ve tarayıcı kabul testi bekliyor. Uyumlu bağımlılıklarla frontend klasöründe npm run build çalıştırın ve yukarıdaki kontrolleri tamamlayın.
