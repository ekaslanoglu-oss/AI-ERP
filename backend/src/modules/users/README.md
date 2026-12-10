# Kullanıcı, rol ve izin yönetimi

Durum: UYGULANDI — `users`, `roles`, `permissions` (2 Kasım 2026, Adım 05). `skills` (operatör yetkinlikleri) PLANLANDI; `/api/v1/users/skills*` 501 döner. Ayrıntı: `docs/implementation/005-users.md`.

Personel ve görevler (Adım 10, 12 Kasım 2026): `/api/v1/users/staff` ve `/api/v1/users/job-titles` (liste, ekle, `/:id/actions/update`; izinler `users.staff.read/update`, korunan yönetici izinlerine dahil değil). Personel kaydı giriş hesabından bağımsızdır (`user_id` isteğe bağlı, tekil); diğer modüller `buildStaffReader` ile okur. Ayrıntı: `docs/implementation/010-rota.md`.

Schema: `system` (sahibi bu modül). Yazma komutları `core.idempotency_records` ve `core.audit_logs`'u aynı transaction'da kullanır. Migration: `20261102000100-users-admin.js`.

## HTTP

| Yöntem ve adres | İzin |
|---|---|
| GET /api/v1/users/users | users.users.read |
| GET /api/v1/users/users/:id | users.users.read |
| POST /api/v1/users/users | users.users.create |
| POST /api/v1/users/users/:id/actions/update | users.users.update |
| POST /api/v1/users/users/:id/actions/deactivate | users.users.deactivate |
| POST /api/v1/users/users/:id/actions/reactivate | users.users.deactivate |
| POST /api/v1/users/users/:id/actions/reset-password | users.users.reset-password |
| GET /api/v1/users/roles | users.roles.read |
| GET /api/v1/users/roles/:id | users.roles.read |
| POST /api/v1/users/roles | users.roles.create |
| POST /api/v1/users/roles/:id/actions/update | users.roles.update |
| POST /api/v1/users/roles/:id/actions/assign-permissions | users.roles.assign-permissions |
| GET /api/v1/users/permissions | users.permissions.read |
| GET /api/v1/users/permissions/:id | users.permissions.read |

Bütün POST komutları `Idempotency-Key` başlığı ister (16–128 karakter, ör. UUID). Aynı anahtar + aynı içerik → ilk yanıt (`Idempotency-Replayed: true`); aynı anahtar + farklı içerik → 409. Güncelleme komutları istemcinin gördüğü `version` değerini ister; farklıysa 409 `VERSION_CONFLICT`. DELETE yoktur: kullanıcı ve rol silinmez, pasife alınır.

## Kurallar
- Yeni kullanıcı ve parolası sıfırlanan kullanıcı geçici parolayla `must_change_password=true` olur; parolasını değiştirene kadar izinli bütün uçlar 403 `PASSWORD_CHANGE_REQUIRED` döner (`/auth/me` ve `/auth/password/change` açık).
- Kişi kendini pasife alamaz ve kendine geçici parola veremez.
- Son etkin sistem yöneticisi pasife alınamaz, `system_admin` rolü ondan kaldırılamaz (`LAST_ADMIN`). Komutlar danışma kilidiyle sıraya girdiği için iki yönetici aynı anda birbirini pasife alamaz.
- `system_admin` rolü pasife alınamaz; kullanıcı/rol yönetimi izinleri bu rolden kaldırılamaz.
- Rol bağı, rol etkinliği veya rol izinleri değişince etkilenen kullanıcıların `permission_version`'ı artar ve açık oturumları bir sonraki istekte düşer (B17). Pasife alma ve parola sıfırlama oturumları doğrudan kapatır. İşlemi yapan yöneticinin kendi oturumu açık kalır.
- Her değişiklik `core.audit_logs`'a yazılır; parola ve özet yazılmaz.

Rol matrisi (Q13) açık olduğundan hazır rol tanımlanmaz; rolleri yönetici oluşturur. Diğer modüle yalnız `index.js` üzerinden erişilir.
