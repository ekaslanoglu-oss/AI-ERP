# Veri Güvenliği Merkezi — 10.10.11 teslim ve kabul
Kaynak: ADMASOL Veri Güvenliği Merkezi UI/UX Dönüşüm Projesi PDF ve verilen project(3).zip. Bu dosya eski 10.10.7 kabul notunu günceller.

| PDF işlev alanı | Teslim edilen uygulama |
| --- | --- |
| Genel bakış | 10 bölüm, durum/kapasite ve gerçek gözlem bilgisi korunuyor; güncel olmayan veri ve hata uyarıları. |
| Yedek arşivi | Hızlı tarih aralıkları, sabit tablo başlığı, arşiv doğrulama sonucu yeniden açılışta saklanır; dosya değişirse geçersiz olur. |
| Kurtarma | Kaynak seçimi, doğrulama ve ayrı hedef; parçalı, yeniden devam edilebilir büyük arşiv yükleme; kota ve disk kontrolü. |
| Kurtarma çalışma alanı | Salt okunur kayıtlar, belgeler ve aktif/hedef kayıt adetleri karşılaştırması; ayrı çalışma kopyası, loopback üretim opt-in. |
| Aktif ERP'ye geçiş | Mevcut korumalı onay, ayrı hazırlık, güvenlik yedeği, karantina ve yönetilen rollback korunur. |
| PITR | Sınanmış hedef ile aday aralık ayrımı, yetkili komut ve gözlemlenmiş belge geçmişi; fiziksel kurtarma CLI'da. |
| 3-2-1 koruma | Birincil, ikinci, uzak kopya, kapasite ve saklama; ikinci hedef kopyalama hatası üçüncüyü engellemez, kısmi başarı tam başarı değildir. |
| Belge geçmişi | Yerel eşleşen şifreli sürümler, sayfalı dosya/sürüm arama, SHA-256 + boyut karşılaştırma, PDF/resim önizleme ve güvenli indirme. |
| İşlem geçmişi | Yedek, yetkili kullanıcının kurtarma ve aktif geçiş kayıtları birleşik görünüm; kaynak erişim durumu, tarih, tür ve hata filtreleri. |
| Yardım / tasarım | Kısa yol, telefon genişliği için taşma düzenlemeleri, koyu arka plan, odak/azaltılmış hareket stili, A4 rehber ve acil durum runbook'u. |

## Güvenlik kararı ve sınırlar
- Kaynak yedek formatı, şifreleme ve migration şeması korunur. Yanlış anahtar/bozuk GCM, hatalı isim, yanlış hedef kümesi ve yetkisiz kurtarma engelleri kaldırılmadı.
- Arşiv makbuzu son doğrulama gözlemidir, anlık garanti değil. Uzak dosyanın bulunması ile ayrı fiziksel hata alanı ve başarılı kurtarma aynı şey değildir.
- Tarihsel belge aramasında istek başına üç şifreli arşiv doğrulanır, gözlem başına 50 sonuç gösterilir; arşiv sayfası 25. Büyük paketlerde işlem pahalıdır, arka arkaya sorgu yapmayın. Şifre çözümü özel scratch'te, geçici dosyalar finally ile temizlenir; ani güç kesintisinde IT temizliği gerekebilir. Sadece iki yerel depoda eşleşen arşivler web'e açılır; uzak-only arşiv CLI'da. Arama karşılaştırması hash ve boyuttur, görsel fark analizi değildir.
- Yeni ayrı kurtarma sonucunda manifest hash kaydedilir. Eski hash'siz kurtarma kayıtları yeni belge indirme için yeniden kurtarılmalıdır. Kayıt sayıları gözlemdir, satır bazlı mutabakat veya veri birleştirme değildir.
- Birleşik geçmiş son 400 kayıtla sınırlıdır; yedek/aktif günlüklerinden en çok 200'er, kurtarma için ilgili kullanıcının 200 kaydı. Erişilemeyen kaynaklar belirtilir; tam kurum denetim raporu değildir.
- Yükleme varsayılan 32 MiB, yapılandırılabilir 8 GiB üst sınır; doğrulama yine tam GCM. Gerçek 8 GiB aktarım, disk ve ağ testi müşteri kabulüne dahildir. Parça başlangıç/bitiş fingerprint'i oturum eşleştirme amaçlıdır; bütünlük kanıtı tam şifreli arşiv doğrulamasıdır.
- Boş yapılandırılmış belge kökünün reddi mevcut kontratın bilinçli parçasıdır, format değiştirilmedi.
- Gerçek .env ve .git, node_modules teslim edilmez. Müşteri ayarları korunur. frontend/dist göreli /api/v1 ile yeniden derlenmiştir.

## Otomatik doğrulama
269 backend + 73 frontend + 22 bağımsız Recovery Tool = 364 birim/HTTP testi. Vite üretim derlemesi başarılı (mevcut büyük JavaScript parçası uyarısı sürüyor). Gerçek şifreli sentetik arşiv, hatalı kopya, bozuk arşiv, devam etme, yetki, belge hash ve symlink, fiziksel belge gözlem geçmişi testleri eklendi. PostgreSQL dış süreçleri birim testlerinde taklit edildi. Son dağıtımda canlı veri, gerçek Windows hizmeti, harici depo/e-posta, PITR tatbikatı ve Chromium görsel kabulü yapılmadı. Önceki 10.10.7 görselleri eski sürüme aittir.

## Müşteri kabulü — henüz yapılmadı
Her satır için tarih, sorumlu, sonuç ve kanıt kaydedin.
- [ ] Gerçek release arşivi ve ikinci/uzak kopyadan şifreli doğrulama.
- [ ] Yanlış anahtar/bozuk yedek reddi ve canlı ERP'nin değişmediğinin kanıtı.
- [ ] Kesilmiş büyük yükleme, devam, tam doğrulama.
- [ ] Aynı arşivden bağımsız PostgreSQL kümesine gerçek pg_restore, kayıt ve belge karşılaştırmaları.
- [ ] İki belge sürümünün PDF/resim önizleme, indir ve hash karşılaştırması; yetkisiz kullanıcı reddi.
- [ ] Çalışma alanı hazırlama ve kapatma, gerçek Windows hizmet/scheduler.
- [ ] İzole test aktive etme, karantina, rollback, önceki ERP ve yeni ERP verilerinin korunması.
- [ ] Tam PITR base + WAL zinciri, belirli hedefe tatbikat; gerçek RPO/RTO ölçümü.
- [ ] Bağımsız temiz makinede Recovery Tool ile felaket tatbikatı.
- [ ] Masaüstü/mobil/koyu tema, klavye, F5/geri/ileri, yardım, proxy, 8 GiB politikası, mail ve uzak depoya erişim.
- [ ] İş sahibi ve IT onayı, geri dönüş planı, kanıt tutanağı.
