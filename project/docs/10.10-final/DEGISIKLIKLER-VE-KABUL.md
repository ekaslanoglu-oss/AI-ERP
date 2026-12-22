> Geçmiş 10.10.7 sürümü belgesi. 10.10.11 için proje kökündeki KURULUM-10.10.11.md ve FINAL-10.10.11.md geçerlidir; burada geçen eski test sayıları ve ekranlar bu son sürümün kabul kanıtı değildir.

# 10.10.7 Final · Değişiklikler ve kabul

| Paket | Sonuç |
| --- | --- |
| 10.10.1 | Genel bakış, mevcut kurumsal mavi tema ve 10 bölüm navigasyonu korunarak iyileştirildi. |
| 10.10.2 | Arşiv filtrelerinde Türkçe tarih biçimi, gerçek arşiv doğrulama sonucu, indirme, kurtarmaya seçim. |
| 10.10.3 | Gerçek beş adımlı akış, sunucu/dosya kaynakları, doğrulamaya bağlı onay, filtreli geçmiş, iş kaydı ve belge önizleme, çalışma kopyası yönetimi. |
| 10.10.4 | Aday aralık ve sınanmış hedef ayrımı, tarih/saat/port kontrolü, gerçek komut oluşturma, belge geçmişi ve IT yönlendirmesi. |
| 10.10.5 | Bağımsız aktif sistem geçişi ve rollback bölümü, seçili kurtarma kaydı, yetki, parola ve kontrol listeleri, çalışma alanı çakışması uyarısı. |
| 10.10.6 | Üç depo, kopya durumu, ölçülmüş kapasite, otomatik görevler, saklama, şifreleme, felaket hazırlık listesi ve Recovery Tool rehberi. |
| 10.10.7 | Tema ve mobil düzenler, hatalar, güncel olmayan veri, işlem geçmişi filtreleri, yardım senaryoları, otomatik testler ve görsel kullanım rehberi. |

## Teknik kapsam

Mevcut API sözleşmeleri, veritabanı, migration, şifreleme, görev zamanlayıcısı, bağımsız Recovery Tool, managed bakım denetimi ve React Router değişmeden korunur. Yalnız yedekleme frontend bileşenleri, ilgili gösterim modelleri ve testler değişti. Aktif sistem işlemleri kendi bölümünde gösterilir. Aynı kaynak ve doğrulama kimliği eşleşmediğinde ayrı kurtarma onayı engellenir. API hatası ve güncel olmayan liste durumunda güvenli işlem seçenekleri kapatılır; sunucu kontrolleri nihai yetkidir.

PITR, geçmiş belge sürümü ve karantina yönetimi mevcut yetkili CLI akışına dayanır. Sahte API veya başarı üretimi eklenmedi. Uzak kopya mevcudiyeti, bütünlük ve bağımsız fiziksel konum ayrı kavramlardır. Arşiv ve kurtarma geçmişi mevcut API'nin döndürdüğü kayıtlarla sınırlıdır.

## Test kapsamı

- 68 frontend birim/sunum/navigasyon testi.
- 260 backend birim testi (tüm birim test dosyaları, kişisel .env çıkarılmış izole kaynak kopyasında).
- 22 bağımsız Recovery Tool testi.
- Vite üretim derlemesi, Chromium tarayıcı kabulü (örnek API ile).
- Tarayıcı: manuel yedek oluşturma isteği, arşiv doğrulama ve indirme, Türkçe tarih, kurtarmaya yönlendirme, hatalı doğrulama ve yeniden deneme, ayrı kurtarma, kayıt ve belge önizleme, hazırlık, çalışma alanı açma/kapatma, aktif geçiş onay bileti ve yönetilen rollback, dosyadan yükleme/doğrulama/kaldırma, PITR hedef sınırları, on bölüm, F5, Geri/İleri, koyu tema, 390px mobil genişlik, eski veri ve kısıtlı izin senaryosu.

350 otomatik birim testi; tarayıcı senaryosu ayrıca. Üretim derlemesi var olan büyük JavaScript parçası boyutu uyarısını veriyor. Gerçek müşteri PostgreSQL verileri, Windows hizmet kurulumu, PITR veya fiziksel felaket, uzak depo ve e-posta teslimi bu ortamda çalıştırılmadı. Canlı kabul ve dağıtım yetkili test planı ile müşterinin ortamında yapılmalıdır.
