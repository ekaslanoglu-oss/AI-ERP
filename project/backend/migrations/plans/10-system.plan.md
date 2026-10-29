# system migration tasarımı

Bu .md dosyası çalıştırılmaz. Gerçek tarihli .cjs migration incelemeden sonra yazılacak.

- `users`: V1 — Kullanıcı ve operatör kimliği
- `roles`: V1 — Rol tanımları
- `permissions`: V1 — Eylem ve alan izinleri
- `user_roles`: V1 — Kullanıcı rol ataması
- `role_permissions`: V1 — Rol izin eşleştirmesi
- `sessions`: V1 — Ofis ve tablet oturumu
- `refresh_tokens`: V1 — Hash ve rotation ailesi
- `login_attempts`: V1 — Giriş denemesi ve sınırlama
- `password_reset_tokens`: V1 — Tek kullanımlık parola sıfırlama
- `mfa_credentials`: V1 — Şifrelenmiş TOTP kaydı ve etkinleştirme
- `mfa_recovery_codes`: V1 — Tek kullanımlık kurtarma kodu
- `machine_groups`: V1 — Tezgah ve istasyon grupları
- `machines`: V1 — CNC veya manuel istasyon
- `operator_skills`: V1 — Operatörün süreli makine grubu yetkinliği
- `work_calendars`: V1 — Çalışma takvimi
- `calendar_shifts`: V1 — Haftalık takvim çalışma aralıkları
- `holidays`: V1 — Tatil ve istisnai çalışma günleri
- `maintenance_plans`: V2 — Periyodik bakım planı
- `maintenance_orders`: V2 — Planlı bakım ve arıza emri

Önce tablolar/kolonlar, sonra çapraz FK ve indeksler. Constraints docs/v3/constraints.md ile birlikte. Faz sınırını geçen zorunlu FKlar için ilgili temel tablo erken kurulur veya işlev ertelenir; nullable yapmak iş kuralı kararıdır. ENUM/CHECK genişletmeleri eski uygulamayla uyumlu olmalı. Çevrimli FKlar ayrı migrationda eklenir.
