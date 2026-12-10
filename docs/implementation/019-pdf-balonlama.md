# Adım 19 — PDF otomatik balonlama (K-091)
28 Kasım 2026 • Durum: **uygulandı** (kod + Neon test branch'inde entegrasyon testi; ekran sentetik resimle denendi); canlı Neon'a migration
`20261128000200-balloon-positions` gönderimle uygulanır.

Kullanıcı kararları (27 Kasım 2026): müşteri teknik resimlerinin paylaşılması yasak; balonlu PDF **yalnız bilgisayara indirilir**, sistemde saklanmaz.
Firma ileride kendi sunucusuna geçecek; saklama o zaman yeniden değerlendirilebilir.

## Akış
Kalite → Balon listeleri → revizyon → **PDF'ten balonla**:
1. **PDF aç**: dosya kullanıcının bilgisayarından seçilir, yalnız tarayıcıda açılır (pdf.js). Sunucuya gönderilmez.
2. **Ölçüleri bul** (bu sayfa / tüm sayfalar): vektör PDF'teki yazılardan ölçü adayları (`balloon-detect.js`): Ø, R, SR, M (diş → uygun/uygun değil,
   mastar), □, Ra/Rz (0 … değer), açı, pah (0,5 x 45°), adet (2X), ±, +a/-b, 0/-b, yığılmış üst/alt sapma, geçme (H7 → uyarı). Satır birleştirme,
   döndürülmüş yazı, okuma sırası (yukarıdan aşağı, soldan sağa). Elenenler: kelime içeren yazılar (antet, notlar), tarih, ölçek, pafta kenarı
   harf/rakamları, yalın küçük tam sayılar. Toleransı yazılmamış ölçü turuncu ve uyarılı (genel tolerans otomatik uygulanmaz).
3. **Balon ekle**: resimde ölçü yazısına tıklanır, balon yanına konur (taranmış PDF için). Balon ve çizgi ucu sürüklenir; Sil tuşu, yeniden numarala.
4. **Balonlu PDF indir**: asıl sayfalara kırmızı balon + çizgi, sonuna balon tablosu sayfası (`balloon-export.js`, pdf-lib). Yalnız bilgisayara iner.
   Standart PDF yazı tipi ğ/ş/ı/İ yazamadığından tabloda bu harfler g/s/i/I olur.
5. **Listeye aktar** → düzenleyicide **Kaydet**: satırlar, balon konumları ve PDF'in adı + SHA-256 özeti + sayfa sayısı kaydedilir.
   Aynı PDF yeniden açılınca balonlar yerinde görünür; farklı PDF açılırsa uyarı ve "Konumları temizle".

## Kurallar
- Konum: sayfa no, balon merkezi ve ölçü yazısı (çizgi ucu), sayfa görünümüne göre 0–1 oran (döndürülmüş sayfa pdf.js görünümüyle çevrilir).
  Hepsi birlikte dolu ya da boş (DB kısıtı). Konumlu satır PDF bilgisi ister (`DRAWING_REQUIRED`); sayfa no PDF'in sayfa sayısını aşamaz (`INVALID_POSITION`).
- PDF bilgisi: ad (≤255), SHA-256 (küçük harf onaltılık), sayfa sayısı; hepsi dolu ya da boş. Konumsuz kayıtta PDF bilgisi temizlenir.
- İş emri planındaki liste konum taşımaz (iş emri ölçüsü kopyası değişmedi).
- pdf.js ve pdf-lib uygulamayla paketlenir, yalnız "PDF'ten balonla" açılınca yüklenir (ayrı parça); worker aynı kaynaktan; CSP değişmedi (`'self'`).
  Sınır: CSP WebAssembly'e izin vermediği için bazı görüntü sıkıştırmalı (JPX/JBIG2) taranmış PDF'lerde görüntü çizilemeyebilir.
- Şifreli / parolalı PDF açılmaz veya indirilemez (Türkçe hata). En çok 100 MB.

## Değişiklikler
- Migration `20261128000200-balloon-positions`: `quality.characteristics` (+ `page_no`, `pos_x`, `pos_y`, `anchor_x`, `anchor_y`),
  `quality.control_plans` (+ `drawing_name`, `drawing_sha256`, `drawing_pages`).
- `quality/control-plans.js`: `position` ve `drawing` doğrulaması, okuma/yazma, audit'te PDF adı.
- Frontend: `balloon-detect.js`, `balloon-export.js`, `balloon-pdf.js`, `pages/balloon-pdf.page.jsx`; düzenleyicide "PDF'ten balonla" ve Resim sütunu.
  Bağımlılık: `pdfjs-dist` 6 (Apache-2.0), `pdf-lib` 1 (MIT).

## Testler
Birim: konum oranı (0–1, 5 ondalık), sayfa sınırı, PDF zorunluluğu, PDF bilgisi biçimi. Entegrasyon: konum ve PDF bilgisinin kaydı/okunması, ret
durumları, DB kısıtları, plan listesinde konum olmaması, PDF'siz kayıtta temizlenmesi, audit. Tanıma ve dışa aktarma sentetik resimle (9/9 ölçü; antet,
pafta kenarı elendi) Node'da; ekran Edge ile önizlendi. Gerçek müşteri resmiyle deneme kullanıcıda (resim paylaşılmaz; kaçan/yanlış ölçüler tarif edilir).

## Sonraki
Kullanıcının gerçek resimleriyle tanıma ayarı; STEP AP242 / 3D PDF'ten ölçü okuma (araştırma); DÖF (CAPA).
