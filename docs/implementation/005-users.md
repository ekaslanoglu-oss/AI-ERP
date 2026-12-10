# Adım 05 — Kullanıcı, rol ve izin yönetimi
2 Kasım 2026 • Plan kararları: operatör yetkinlikleri (skills) ertelendi; yeni kullanıcıya geçici parola + ilk girişte zorunlu değişiklik; ortak Idempotency-Key altyapısı bu adımda kuruldu.

(Adım 04 imzalı Netlify proxy'sidir: `004-proxy-signature.md`.)

## Kapsam
- Migration `20261102000100-users-admin.js`:
  - `system.users.must_change_password BOOLEAN NOT NULL DEFAULT FALSE` (mevcut kullanıcılar etkilenmez).
  - `core.idempotency_records`: `UNIQUE (scope, key)`, anahtar/özet biçim CHECK'leri, yanıt en çok 64 KB.
  - 10 `users.*` izni yalnız `system_admin` rolü varsa eklenir ve bu role bağlanır; her ekleme audit'e yazılır. Boş DB'de hiçbir şey eklemez; `bootstrapAdmin` aynı izinleri kendisi ekler.
- `src/core/idempotency/execute.js`: `executeIdempotent`, `idempotencyKey`, `requestHash`. Kayıt iş transaction'ının başında eklenir. Aynı anahtarlı eşzamanlı ikinci istek birincinin bitmesini bekler. Başarısız komut saklanmaz. Kayıt 24 saat geçerlidir.
- Auth:
  - `POST /api/v1/auth/password/change`: mevcut parola zorunlu; deneme sınırı vardır; diğer oturumlar kapanır; işlem audit'e yazılır.
  - `requirePermission`, `must_change_password` açıkça `false` değilse 403 `PASSWORD_CHANGE_REQUIRED` döner (fail-closed).
  - `/auth/me` ve giriş yanıtı `must_change_password` alanını taşır.
- `users` modülü:
  - Kullanıcı listeleme, detay, oluşturma, güncelleme, pasife alma, yeniden etkinleştirme ve geçici parola verme.
  - Rol listeleme, detay, oluşturma, güncelleme ve izin atama; izin kataloğu.
  - Kurallar ve uç listesi: `backend/src/modules/users/README.md`.
- Frontend:
  - "Kullanıcılar" ve "Roller" sekmeleri.
  - Geçici parolayla girişte tam ekran zorunlu parola değiştirme.
  - "Hesap & erişim" sekmesinde isteğe bağlı parola değiştirme.
  - `lib/api.js` `Idempotency-Key` gönderir ve yeni hata kodlarının Türkçe karşılıklarını içerir.

## Plandan farklar ve varsayımlar
- **Farklı içerikle tekrar kullanılan anahtar:** Planda 422 yazıyordu. `api-and-security.md` bunun için 409 diyor; belgeye uyuldu.
- **Planda olmayan iki komut eklendi:**
  - `reactivate`: `users.users.deactivate` izniyle çalışır.
  - `reset-password`: yeni `users.users.reset-password` izniyle çalışır. E-posta sağlayıcısı belli olmadığından (Q11), parolasını unutan kullanıcı için tek yol budur.
- **Bu adımda değiştirilemeyenler:** E-posta, rol kodu ve kullanıcı etkinliği update ucundan değiştirilmez. Etkinlik ayrı komutlarla yönetilir.
- **"Sistem yöneticisi" tanımı:** Etkin kullanıcı ve etkin `system_admin` rolü.
- **Audit'teki bayrak adı:** `must_change_password` bayrağı audit'e `change_on_next_login` adıyla yazılır. Sebep: adında `password` geçen anahtarların değerini audit maskeleyicisi `[MASKED]` yapar.

## Testler
- `npm test`: 36/36. Bunların 11'i yeni: users/idempotency birim testleri ve auth parola kuralları.
- `npm run test:integration`: 37/37, Neon `test` branch'indeki `neondb_test` üzerinde. Yeni `users.test.js` 12 test içerir:
  - migration ve ilk yönetici izinleri;
  - korunan yönetici rolü;
  - kitlesel atama reddi;
  - parolanın audit'te ve tekrar kaydında yer almaması;
  - aynı anahtarla tekrar, farklı içerikte 409, 5 eşzamanlı aynı istekte tek kullanıcı, başarısız komutun saklanmaması, süresi dolan anahtar;
  - zorunlu parola değişikliği ve diğer oturumların kapanması;
  - B17 (rol izni/etkinliği değişince üye oturumlarının düşmesi, yöneticinin kendi oturumunun kalması);
  - iyimser kilit ve eşzamanlı düzenlemede tek kazanan;
  - son yönetici kuralı ve iki yöneticinin eşzamanlı karşılıklı pasife alma yarışı;
  - pasife alma, yeniden etkinleştirme ve geçici parola;
  - liste süzgeçleri ve gizli alan sızmaması.
- Frontend: `npm run build` hatasız. Ekranlar tarayıcıda elle denenmedi.
- Testler `NODE_ENV=test` ile çalıştırılır. Yerel `backend/.env` dosyası `NODE_ENV=production` içerdiği ve `PROXY_SIGNING_SECRET` bu adla tanımlı olmadığı için ortam değişkeni verilmezse birim testleri yapılandırma hatasıyla durur.

## Canlıya alma sırası
1. Neon'a migration: önce `npm run db:migrate:status`, sonra `npm run db:migrate`. Eski kod yeni sütun ve tabloyla sorunsuz çalışır.
2. Ardından push (Render, Netlify). Ters sırada yeni kod `must_change_password` sütununu bulamaz ve giriş 500 döner; `/health/ready` de 503 olur.
3. Mevcut yönetici yeniden giriş yapmalı. Migration izin eklediği hâlde `permission_version` artırmaz; izinler zaten her istekte DB'den okunur, bu yüzden yeni sekmeler "Bilgileri yenile" ile de görünür.

## Sınırlar ve açık işler
- **Süresi dolan idempotency kayıtları:** Yalnız aynı anahtar tekrar gelince silinir. Toplu temizlik işi (worker) yok; tablo yavaş büyür.
- **Outbox:** Henüz yok. Kullanıcı/rol değişiklikleri bildirim veya e-posta üretmez.
- **Q13 (rol matrisi):** Açık. Hazır rol yok; `users.*` izinlerinin `system_admin`'e verilmesi geçicidir.
- **Q11 (e-posta):** Açık. Davet ve "parolamı unuttum" e-postası yok; yönetici geçici parola verir.
- **Hesap kilidi:** `locked_until` (süreli kilit) bu adımda yönetilmiyor.
- **MFA (B17 notu):** Yönetici TOTP'si uygulanmadı.
- **Erişim kaydı:** Kullanıcı listesi okumaları `access_logs`'a yazılmıyor.
- **Rol listesi:** Rol seçimi ekranı en çok 100 rol yükler.
