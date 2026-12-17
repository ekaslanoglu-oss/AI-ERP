# Paket 01 • Listeleme, filtreler ve ana sayfa

Taban sürüm project(3).zip. Bu arşiv yalnız değişiklikleri içerir. Mevcut projenin yedeğini alın. Arşivi backend ve frontend dizinlerinin yanına açın. İki tarafı birlikte güncelleyin. Veritabanı değişikliği, migration veya seed yok. Eski sürüme dönüş için yedek dosyaları geri yükleyin ve eklenen yardımcı dosya ile iki test dosyasını kaldırın.

## Kapsam

- BUG-001–003 ve 007. Sevk, dış proses, atölye, kalite ve mal kabul listeleri offset ile devam eder. next_offset null ise liste bitmiştir. Sonuç boş olsa bile devam işareti izlenir. Kalite kutusunda uygunsuzluklar ilk yanıtta bulunur. Dış proses operasyonları sayfa bazında toplu okunur.
- BUG-004. Aktif ve geciken iş sayıları tüm eşleşen işlerden hesaplanır. Gecikme için İstanbul tarihi kullanılır. Sipariş grubundaki iptal edilmiş ve tamamlanmış işler aktif özetinden çıkarılır. Liste önizlemesi sınırlıdır.
- BUG-005. Takip tablosunda filtre değişince devam düğmesi yeni listeleme yapılana kadar pasiftir. Eski istekten gelen yanıt yeni tabloyu ezmez.
- BUG-006. Tedarikçiler, dış proses geçmişi ve bekleyen dönüş listeleri devam sayfalarını izler.
- BUG-008 kapsam dışı. Kayıp kapatma ayrı pakette ele alınacak. Sipariş, numaralandırma, PIN ve kalite kararları değişmedi.

## Kontroller

Backend dizininde npm test ile 104 test geçti. npm run models:check başarılı. Frontend dizininde node --test tests/collect-pages.test.js ile 5 test geçti. 263 kaynak dosyası sözdizimi kontrolünden geçti. Yeni servis testleri örnek veri ve sahte veri erişim katmanı kullanıyor.

Temiz test kopyasında her dizinde kendi platformunuza uygun npm ci kurulumundan sonra frontend dizininde npm run build çalıştırın. Arşivdeki Windows bağımlılıkları Linux Rollup bileşenini içermediğinden bu derleme burada tamamlanamadı. Gerçek PostgreSQL entegrasyonu ve tarayıcı kabulü yapılmadı.

## Kabul senaryoları

1. İlk 300 sevk adayı uygun olmasın. 301. iş sevkiyat ekranında ve ana sayfa sayısında yer almalı.
2. 201. dış proses ve satın alma kalemi, 101. tedarikçi ve atölye işi seçilebilmeli. Her iki kalite kuyruğu 200 kaydı bağımsız aşabilmeli.
3. 100 grubu aşan ve açık, tamamlanmış, iptal edilmiş kalemleri bir arada içeren siparişlerde aktif ve gecikmiş sayıları veritabanı ile karşılaştırın. Ağ hatasında sıfır kayıt mesajı çıkmamalı.
4. Takip tablosunda filtre değiştirin. Listele öncesi eski satırlara yeni filtreli satırlar eklenmemeli.
5. Büyük listelerde açılış süresini ölçün. İstemci sayfaları otomatik topladığı için toplam veri hacmiyle bellek ve istek sayısı büyür. Eşzamanlı veri değişiminde offset sıralaması kayabilir. Listeyi yenileyin. Ortak doğrulayıcı en çok 100000 offset kabul eder.
