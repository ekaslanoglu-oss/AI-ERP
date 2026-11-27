# Adım 18 — Balon listesi: parça revizyonu başına ölçü listesi, Excel'den yapıştırma, iş emri adımlarına dağıtma (K-090)
28 Kasım 2026 • Durum: **uygulandı** (kod + Neon test branch'inde entegrasyon testi); canlı Neon'a migration `20261128000100-control-plans` gönderimle uygulanır.

Kullanıcı kararları (27 Kasım 2026): firma teknik resimleri PDF programında elle balonluyor, ölçü listesi Excel'de tutuluyor; liste parçanın resim revizyonuna bağlı
olsun, her adım kendi balonlarını ölçsün; kalite modülünde sıra balon listesi → PDF otomatik balonlama → DÖF (CAPA). Teknik resimlerin paylaşılması yasak:
resim sisteme yüklenmez (Q08).

## Akış
1. **Parça ve revizyon** sipariş onaylanınca açılır (değişmedi).
2. **Kalite → Balon listeleri**: parça revizyonları listelenir (listesi olan / olmayan süzgeci). Revizyon açılır, satırlar girilir: balon no, tanım, tür
   (ölçü / uygun-uygun değil), nominal, alt ve üst sınır, birim, ölçü aleti, kritik işareti. Satırlar sıralanabilir.
3. **Excel'den yapıştır**: kaliteci Excel'deki tabloyu (başlık satırıyla) kopyalayıp yapıştırır. Hücreler yalnız tarayıcıda okunur (dosya yüklenmez).
   Sütunlar başlıklardan tahmin edilir, kullanıcı değiştirebilir. Tolerans üç biçimde okunur: alt/üst sınır sütunları; nominal + sapma (+/−) sütunları;
   tek hücrede metin (`±0,05`, `+0,1/-0,05`, `0/-0,1`, `25 ±0,05`). Virgüllü ondalık çevrilir. Hatalı satır (alt > üst, eksik tolerans, okunamayan
   `Ø25 H7`, tekrar eden balon) kırmızıyla gösterilir ve aktarılmaz. "Listeyi bununla değiştir" veya "Listenin sonuna ekle", ardından Kaydet.
4. **İş emri hazırlığı** (Üretim → İş emirleri → plan): ölçü alınan adımın Ölçüler bölümünde "Balon listesinden ekle"; balonlar seçilip adıma eklenir
   (başka adımda olan balon işaretlenir). İşlem sırası altında listede olup hiçbir adıma atanmamış balonlar görünür.
5. Atölye ölçümü, UYG ve FRM-10 kumpas formu değişmedi: adımın ölçüleri kullanılır.

## Kurallar
- Liste parça revizyonu başına tektir (`quality.control_plans.part_revision_id` tekil); kayıt bütün listeyi yeniler, iyimser kilit başlıktaki `version`
  ile (ilk kayıtta `version: null`; liste varsa veya sürüm eskiyse 409 `VERSION_CONFLICT`). Eşzamanlı ilk kayıtta tekil kısıt kazananı belirler.
- Satır kuralı iş emri ölçüsüyle aynı: ölçüde nominal, alt ≤ üst zorunlu (en çok 10 tam, 4 ondalık hane); uygun/uygun değilde değer yok. Balon no listede
  tekil (büyük/küçük harf ve baş/son boşluk farkı sayılmaz; DB'de `lower(balloon_no)` tekil indeksi). En çok 500 satır.
- İş emri adımı satırı **kopyalar** (bağlantı tutulmaz): listedeki sonraki düzeltme geçmiş iş emirlerinin ölçülerini ve ölçüm kayıtlarını değiştirmez.
  Kritik işareti iş emri ölçüsüne taşınmaz (FAI / son kalite adımında kullanılacak).
- Genel tolerans (ISO 2768 vb.) otomatik uygulanmaz: toleranssız ölçü hata verir; not alanına yazılabilir.
- Her kayıt Idempotency-Key, tek transaction ve audit'lidir (`quality.control-plan.created` / `.updated`; önceki ve yeni listenin tamamı).
- İzinler: `quality.control-plans.read` (görüntüleme), `quality.control-plans.update` (girme/düzeltme). İş emri planındaki liste
  `production.work-orders.read` ile gelir (planlamacının kalite izni gerekmez).

## Tablolar
`quality.control_plans` (başlık: revizyon, not, sürüm), `quality.characteristics` (satır: sıra, balon no, tanım, tür, nominal, alt/üst, birim, alet, kritik).

## Uçlar
- `GET /api/v1/quality/control-plans?q=&list=all|with|without&limit&offset` — parça revizyonları ve liste durumu (balon / kritik sayısı, son iş emri).
- `GET /api/v1/quality/control-plans/part-revisions/:id` — revizyonun listesi (liste yoksa `plan: null`).
- `POST /api/v1/quality/control-plans/part-revisions/:id/actions/save` — `{version, notes, characteristics[]}`.
- `GET /api/v1/production/work-orders/:id/plan` yanıtına `balloon_list` eklendi (`{version, updated_at, characteristics}` veya `null`).

## Testler
Birim (`tests/unit/control-plans.test.js`): satır kuralları, tekrar eden balon, 500 sınırı, sürüm. Entegrasyon (`tests/integration/control-plans.test.js`):
migration ve izinler, ilk kayıt / tekrar istek / sürüm çakışması / güncelleme / audit, doğrulama ve DB kısıtları, eşzamanlı kayıt, yetki, iş emri planında
liste (kalite izni olmayan planlamacı), adıma kopyalama ve listedeki düzeltmenin iş emrini değiştirmemesi. Excel ayrıştırıcısı
(`frontend/src/features/quality/balloon-import.js`) örnek tablolarla elle denendi (frontend'de test çalıştırıcısı yok).

## Sonraki
PDF otomatik balonlama (vektör PDF'te tarayıcıda ölçü yazılarını bulup balon önerme; resim sunucuya gitmez), sonra DÖF (CAPA). Açık: firmanın Excel sütun
örneği (ayrıştırıcı başlıklardan tahmin ediyor), STEP dosyalarının türü (AP242 PMI var mı).
