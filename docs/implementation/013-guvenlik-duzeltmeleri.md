# Güvenlik ve hata düzeltmeleri (inceleme sonrası)
19 Kasım 2026 • Durum: **uygulandı** (kod); Neon migration `20261119000100-staff-pin-lockouts` canlıya alınırken uygulanır.

18 Kasım 2026'daki tam proje incelemesinin bulguları kullanıcı onayıyla sırayla düzeltildi. Kararlar: K-071 (PIN), K-072 (yetki yükseltme).

## 1. Atölye komutları 64 KB sınırını aşıyordu (hata)
- Sorun: atölye komutları (başlat, adet kaydı, ilk parça, kontrol onayı, bitir, UYG kararı, kayıt iptali) yanıt olarak adımın bütün ayrıntısını
  (tüm ölçümler) dönüyordu. Yanıt idempotency kaydına yazılır ve en çok 64 KB olabilir; ~220 ölçümden sonra adımdaki her komut 500 alıp geri
  alınıyordu, adım bitirilemiyordu (adım başına 100 karakteristik, kayıt başına 2000 ölçüme izin vardı).
- Düzeltme: komut yanıtı yalnız `{item: {operation_id, work_order_id}}`; ekran adımı `GET /production/shop-floor/operations/:id` ile yeniden
  okur (tekliflerdeki kural). Dosyalar: `production/shop-floor.service.js`, `frontend/.../shop-floor.page.jsx`.

## 2. Kısmi sevkiyat kalemi erken kapatıyordu (hata)
- Sorun: planında Sevkiyat adımı olmayan (veya önceden tamamlanmış) iş emrinde ilk sevk, bekleyen başka sevkiyat yoksa sipariş kalemini ve
  siparişi kapatıyordu; kalan adet "sevke hazır" listesinden kayboluyordu.
- Düzeltme: kalem ancak sevk edilebilir adedin tamamı sevk edilince kapanır (`sales/shipments.js`).

## 3. Birkaç eşzamanlı istekle API kilitlenebiliyordu
- Parola ve PIN doğrulaması (yavaş scrypt) artık DB transaction'ı ve satır kilidi DIŞINDA yapılır; doğrulamadan sonra kısa transaction'da
  özetin değişmediği denetlenir. PIN'de personel deneme hakkı doğrulamadan önce ayrılır (eşzamanlı istekler sınırı aşamaz).
- scrypt tek modülde: `core/security/kdf.js` (aynı anda en çok 2 hesap; fazlası bellekte sırada bekler, bağlantı tutmaz).
- İmzasız sağlık uçları (`/api/health/db`, `/api/v1/health/ready`) sonucu 5 sn önbellekte tutar.
- JSON gövde ayrıştırma imza denetiminden sonraya alındı (imzasız istek gövdesi okunmaz).

## 4. Yetki yükseltme (K-072)
- Sahip olunmayan izin/rol verilemez (`PERMISSION_NOT_HELD`), kendinden fazla yetkili hesap veya rol yönetilemez (`TARGET_MORE_PRIVILEGED`),
  kişi kendi rollerini değiştiremez (`SELF_ROLE_CHANGE`). Etkin system_admin ilk iki kurala takılmaz (kendi rolünden çıkardığı
  izni geri verebilsin). Dosyalar: `users/policies.js`, `users/service.js`, `users/repository.js`.

## 5. Kilitlerin kötüye kullanımı
- Giriş: hesap sınırı hesap+IP çiftine göre (10); hesap başına toplam 100, IP başına 50 (`auth/attempts.js`). Başkasının e-postasını bilen
  biri kendi IP'sinden o kişinin girişini kapatamaz.
- PIN (K-071): yeni PIN 6 hane (eski kısa PIN doğruysa değiştirilmesi istenir); personel kilidi 15 → 30 → 60 dk; terminal oturumu başına 10,
  IP başına 30 deneme sınırı. Yeni sütun: `system.staff.pin_lockouts`.

## 6–13. Sertleştirme
- Netlify güvenlik başlıkları: CSP (yalnız aynı köken; çerçeveye alınamaz), X-Frame-Options, Referrer-Policy, Permissions-Policy.
- Proxy imzası: `deploy_context` varsa yalnız `production` (deploy preview canlı backend'e erişemez).
- 500 logu: hata sınıfı, SQLSTATE, kısıt adı, yöntem ve yol (mesaj ve değer yazılmaz).
- Temizlik: süresi dolmuş idempotency kayıtları ve 30 günden eski deneme kayıtları saatte bir silinir (`core/maintenance/cleanup.js`).
  Varsayım: 30 gün olay incelemesi için yeterli; saklama politikası Q12 kesinleşince gözden geçirilir.
- Outbox çalıştırıcısı kayıtlı abone yokken başlamaz (5 sn'de bir boşa sorgu yok; Neon uykuya geçebilir).
- KVKK: şahıs carinin/müşterinin kimlik numarası (TCKN) ayrıntıda okununca "Hassas okumalar"a (`core.access_logs`) yazılır.
- İlk kurulum (`admin:create`) atölye terminali rolünü de oluşturur.
- Kalite modülünde tanımsız adres 404, planlanan kaynaklar 501 (diğer modüllerle aynı).

## Temizlik
- Ortak yardımcılar: `core/http.js` (asyncHandler, komut bağlamı, yanıt), `core/format.js` (iso, ondalık, adet BigInt). Kopyalar kaldırıldı;
  sevkiyattaki farklı davranan adet yardımcısı atölyedekiyle birleşti. Kullanıcı modülü ortak `runCommand`'ı kullanır.
- `app.js`: modül router'ları tek bağımlılık setiyle kurulur. Atölye yanıtından kullanılmayan `method` alanı çıktı.
- Birim testleri yerel `.env`'e bağlı değil (DB adresi olmadan da geçer).

## Bilinçli olarak değiştirilmeyenler
- Denetim kaydındaki kişisel veri (yetkili e-posta/telefon): veri sınıfı ve saklama iş sahibinin kararı (AGENTS.md, Q12).
- Bağımlılık uyarıları: üretimdeki `uuid` (sequelize üzerinden) etkilenen fonksiyonu kullanmıyor; düzeltme yalnız kırıcı sürümle mümkün.
- `/auth/permissions` ile `/users/permissions` ayrı ekranlara hizmet ediyor; kaldırmak izin migration'ı ve çekirdek auth testinin yeniden yazımını
  gerektiriyor.
- PLANLANDI taslakları, `contract.json` katalogları ve kökteki mimari paket araçları: mimari yol haritasının parçası; silinmeleri ayrı karar.
- Yerel `.env`: yinelenen `DB_SSL` satırı ve frontend'deki kullanılmayan imza anahtarı kaldırıldı; kullanılmayan AWS anahtarlarına dokunulmadı.

## Testler
- Birim: `npm test` (DB'siz). Yeni: yetki yükseltme, PIN kuralları, kilit süresi, temizlik, sağlık önbelleği, güvenli hata logu, deploy_context.
- Entegrasyon: atölye kısa yanıtı ve sevkiyat adımı olmayan kısmi sevk; giriş sınırının IP'ye göre ayrılması ve hesap toplam sınırı; PIN
  sıkılaştırması (eski PIN, 15/30 dk kilit, oturum sınırı); TCKN okumasının hassas okuma kaydı; ilk kurulumda terminal rolü; K-072.
