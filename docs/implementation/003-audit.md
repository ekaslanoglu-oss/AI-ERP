# Adım 03 — Değişmez denetim izi (audit)
30 Ekim 2026 • Plan kararları: actor_kind eklendi; başarılı giriş/çıkış yazılır; okuma izinleri geçici olarak system_admin'e verilir (Q13); salt okuma frontend ekranı.

## Kapsam
- Migration `20261030000100-create-core-audit.js`: `core` şeması, `core.audit_logs`, `core.access_logs`, indeksler, UPDATE/DELETE/TRUNCATE'i reddeden trigger'lar (SQLSTATE 42501). `system_admin` rolü varsa `audit.audit-logs.read` ve `audit.access-logs.read` izinlerini ekleyip bu role bağlar ve bunu da audit'e yazar; boş DB'de hiçbir şey eklemez.
- `src/core/audit/append.js`: `appendAudit` / `appendAccess`. Etkin transaction zorunlu; hassas anahtarlar (`password`, `token`, `hash`, `secret`, `pin`, `otp`, `mfa`, `cookie`, `authorization`, `api_key`…) `[MASKED]`; yalnız düz nesne; 64 KB sınırı; biçim hatası iş transaction'ını durdurur.
- Auth entegrasyonu: ilk yönetici kurulumu her adımı `system` aktörü ve `cli:<uuid>` istek kimliğiyle yazar; başarılı giriş `auth.session.created`, çıkış ve yeni girişte eski oturum `auth.session.revoked`. Tekrar çıkış ikinci kayıt üretmez. Başarısız giriş audit'e yazılmaz (e-posta düz metin girmesin; `login_attempts` özetli tutar).
- Okuma API'si: `GET /api/v1/audit/audit-logs[/:id]`, `GET /api/v1/audit/access-logs[/:id]`. Süzgeç allowlist'i, sabit sıralama (en yeni önce), en çok 100 kayıt, `before_id` ile sayfalama. Değiştiren/silen uç yok (404).
- Ortak `HttpError` (`src/core/http-error.js`); `AuthError` bundan türer. Auth'un `requestGuard` ve `buildAuthenticator` ara katmanları diğer modüllere açıldı.
- Frontend: çalışma alanında izne göre "Denetim kayıtları" ve "Hassas okumalar" sekmeleri.

## Testler
- `npm test`: 21/21 (7 yeni audit birim testi).
- `npm run test:integration`: 25/25, Neon `test` branch'indeki `neondb_test` üzerinde (10 yeni audit testi: kurulum kaydı, atomiklik, trigger, DB kısıtları, 20 eşzamanlı yazma, istek kimliği izlenebilirliği, tekrar çıkış, sayfalama/süzgeç, 401/403/CSRF, okuma izi).
- Entegrasyon testleri artık başlangıçta yalnız `*_test` DB'sindeki `core`/`system` şemalarını sıfırlar (`tests/integration/test-db.js`). Neden: audit satırları silinemez ve kullanıcılara FK ile bağlıdır; testler sonda kullanıcı silerek temizlik yapamaz.

## Canlıya alma sırası
1. Neon'a migration: `npm run db:migrate` (önce `db:migrate:status`). Eski kod yeni tablolarla sorunsuz çalışır.
2. Ardından push (Render backend, Netlify frontend). Ters sırada yeni kod tablo bulamaz ve giriş 500 döner; `/health/ready` de 503 olur.

## Sınırlar ve açık işler
- B18: uygulama ve migration aynı DB hesabını (`neondb_owner`) kullanıyor; tablo sahibi trigger'ı kapatabilir. "Mutlak değişmezlik" iddia edilmez. Ayrı uygulama rolü (UPDATE/DELETE/TRIGGER yetkisi olmayan) ayrı altyapı işidir.
- Q13: audit okuma izinlerinin system_admin'e verilmesi geçicidir.
- Q12: saklama/imha politikası tanımlı değil; tablolar süresiz büyür. Partition/arşiv kararı açık.
- Audit kayıtlarını görüntülemek şu an access_logs'a yazılmıyor.
- Migration'ın "system_admin varsa izin ver" dalı test DB'de değil, canlı Neon'da migration sonrası salt okunur kontrolle doğrulanacak.
- Outbox henüz yok; audit yalnız DB içi kayıttır, bildirim üretmez.
