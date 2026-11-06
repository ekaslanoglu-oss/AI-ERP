# Önerilen veri sözlüğü

Bütün tablolar TASARIM_ADAYI. Bu dosya tamamlanmış DDL değildir. İş sahibinin açık Q kararları uygulanmadan şema dondurulmaz. Her FK hedefi paket doğrulayıcısıyla kontrol edilir.

Toplam 183 aday tablo, 292 FK bağı. Bu sayı kodlanmış tablo sayısı değildir.

## Tip ve ortak kolon sözleşmesi

text: PostgreSQL text; bool: boolean; int: integer; bigint: bigint; uuid: uuid; json: jsonb; time: timestamptz UTC; date: DATE; money: NUMERIC(18,4); decimal: alanın ölçü birimine göre hassasiyet kararı (miktar 18,4 başlangıç adayı; ölçüm toleransı ayrıca).

Ortak id/created_at/created_by; değişebilir tablolarda updated_at/updated_by/version. Append-only tabloda updated_at/version zorunlu değildir. Sistem aktörü created_by null olabilir; actor_kind/request_id audit sözleşmesine göre ayrıca uygulanır. Makine events partition anahtarı ve yardımcı dedup tablosu bir migration tasarımında birlikte doğrulanır. Teknik eşleme tablolarında id yerine composite PK seçimi migration öncesi netleşir.

## system.users

Kullanıcı ve operatör kimliği. Faz: V1. Sahip: users. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| email | text | Hayır |
| password_hash | text | Hayır |
| full_name | text | Hayır |
| employee_no | text | Evet |
| active | bool | Hayır |
| locked_until | time | Evet |
| pin_hash | text | Evet |
| permission_version | int | Hayır |
| notice_version | text | Evet |
| notice_read_at | time | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## system.roles

Rol tanımları. Faz: V1. Sahip: users. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| code | text | Hayır |
| name | text | Hayır |
| active | bool | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## system.permissions

Eylem ve alan izinleri. Faz: V1. Sahip: users. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| code | text | Hayır |
| description | text | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## system.user_roles

Kullanıcı rol ataması. Faz: V1. Sahip: users. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| user_id | FK → system.users | Hayır |
| role_id | FK → system.roles | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## system.role_permissions

Rol izin eşleştirmesi. Faz: V1. Sahip: users. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| role_id | FK → system.roles | Hayır |
| permission_id | FK → system.permissions | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## system.sessions

Ofis ve tablet oturumu. Faz: V1. Sahip: auth. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| device_id | text | Evet |
| revoked_at | time | Evet |
| expires_at | time | Hayır |
| user_id | FK → system.users | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## system.refresh_tokens

Hash ve rotation ailesi. Faz: V1. Sahip: auth. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| token_hash | text | Hayır |
| family_id | uuid | Hayır |
| expires_at | time | Hayır |
| revoked_at | time | Evet |
| session_id | FK → system.sessions | Hayır |
| replaced_by_id | FK → system.refresh_tokens | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## system.login_attempts

Giriş denemesi ve sınırlama. Faz: V1. Sahip: auth. Append-only: True.

| Alan | Tip | Null |
|---|---|---|
| subject_hash | text | Hayır |
| occurred_at | time | Hayır |
| outcome | text | Hayır |
| ip_hash | text | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## system.password_reset_tokens

Tek kullanımlık parola sıfırlama. Faz: V1. Sahip: auth. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| token_hash | text | Hayır |
| expires_at | time | Hayır |
| used_at | time | Evet |
| user_id | FK → system.users | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## system.mfa_credentials

Şifrelenmiş TOTP kaydı ve etkinleştirme. Faz: V1. Sahip: auth. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| encrypted_secret | text | Hayır |
| enabled_at | time | Evet |
| user_id | FK → system.users | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## system.mfa_recovery_codes

Tek kullanımlık kurtarma kodu. Faz: V1. Sahip: auth. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| code_hash | text | Hayır |
| used_at | time | Evet |
| user_id | FK → system.users | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## system.machine_groups

Tezgah ve istasyon grupları. Faz: V1. Sahip: machines. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| code | text | Hayır |
| name | text | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## system.machines

CNC veya manuel istasyon. Faz: V1. Sahip: machines. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| code | text | Hayır |
| name | text | Hayır |
| kind | text | Hayır |
| control_type | text | Evet |
| active | bool | Hayır |
| metadata | json | Hayır |
| group_id | FK → system.machine_groups | Hayır |
| calendar_id | FK → system.work_calendars | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## system.operator_skills

Operatörün süreli makine grubu yetkinliği. Faz: V1. Sahip: users. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| level | text | Hayır |
| valid_until | date | Evet |
| user_id | FK → system.users | Hayır |
| machine_group_id | FK → system.machine_groups | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## system.work_calendars

Çalışma takvimi. Faz: V1. Sahip: machines. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| name | text | Hayır |
| timezone | text | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## system.calendar_shifts

Haftalık takvim çalışma aralıkları. Faz: V1. Sahip: machines. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| weekday | int | Hayır |
| start_local | text | Hayır |
| end_local | text | Hayır |
| calendar_id | FK → system.work_calendars | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## system.holidays

Tatil ve istisnai çalışma günleri. Faz: V1. Sahip: machines. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| day | date | Hayır |
| is_working | bool | Hayır |
| reason | text | Hayır |
| calendar_id | FK → system.work_calendars | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## system.maintenance_plans

Periyodik bakım planı. Faz: V2. Sahip: machines. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| name | text | Hayır |
| interval_days | int | Evet |
| interval_run_minutes | decimal | Evet |
| next_due_at | time | Evet |
| active | bool | Hayır |
| machine_id | FK → system.machines | Evet |
| group_id | FK → system.machine_groups | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## system.maintenance_orders

Planlı bakım ve arıza emri. Faz: V2. Sahip: machines. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| kind | text | Hayır |
| status | text | Hayır |
| opened_at | time | Hayır |
| closed_at | time | Evet |
| description | text | Hayır |
| machine_id | FK → system.machines | Hayır |
| plan_id | FK → system.maintenance_plans | Evet |
| done_by | FK → system.users | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## core.audit_logs

Kullanıcı değişiklik denetim izi. Faz: V1. Sahip: audit. Append-only: True.

| Alan | Tip | Null |
|---|---|---|
| action | text | Hayır |
| entity_type | text | Hayır |
| entity_id | text | Hayır |
| before | json | Evet |
| after | json | Evet |
| request_id | text | Hayır |
| occurred_at | time | Hayır |
| reason | text | Evet |
| actor_id | FK → system.users | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## core.access_logs

Hassas veri ve dosya okuma izi. Faz: V1. Sahip: audit. Append-only: True.

| Alan | Tip | Null |
|---|---|---|
| resource_type | text | Hayır |
| resource_id | text | Hayır |
| purpose | text | Evet |
| occurred_at | time | Hayır |
| user_id | FK → system.users | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## core.outbox_events

İş verisiyle atomik yazılan olay. Faz: V1. Sahip: platform. Append-only: True.

| Alan | Tip | Null |
|---|---|---|
| event_name | text | Hayır |
| schema_version | int | Hayır |
| aggregate_type | text | Hayır |
| aggregate_id | text | Hayır |
| aggregate_version | int | Hayır |
| payload | json | Hayır |
| correlation_id | text | Hayır |
| occurred_at | time | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## core.event_deliveries

Abone başına kalıcı teslim ve retry. Faz: V1. Sahip: platform. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| subscriber | text | Hayır |
| status | text | Hayır |
| attempts | int | Hayır |
| next_attempt_at | time | Evet |
| lease_until | time | Evet |
| last_error_code | text | Evet |
| event_id | FK → core.outbox_events | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## core.processed_events

Abonenin atomik işlenme kanıtı. Faz: V1. Sahip: platform. Append-only: True.

| Alan | Tip | Null |
|---|---|---|
| subscriber | text | Hayır |
| processed_at | time | Hayır |
| event_id | FK → core.outbox_events | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## core.external_deliveries

Kuyruk kaybında yeniden kurulabilen dış iş. Faz: V1. Sahip: platform. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| provider | text | Hayır |
| idempotency_key | text | Hayır |
| payload_snapshot | json | Hayır |
| status | text | Hayır |
| provider_reference | text | Evet |
| last_error_code | text | Evet |
| event_id | FK → core.outbox_events | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## core.idempotency_records

HTTP ve offline komut tekrar koruması. Faz: V1. Sahip: platform. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| scope | text | Hayır |
| key | text | Hayır |
| request_hash | text | Hayır |
| status | text | Hayır |
| response_status | int | Evet |
| response_body | json | Evet |
| expires_at | time | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## core.files

Belge kimliği ve erişim sınıfı. Faz: V1. Sahip: files. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| name | text | Hayır |
| area | text | Hayır |
| classification | text | Hayır |
| status | text | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## core.file_versions

İçerik sürümü ve özel depo anahtarı. Faz: V1. Sahip: files. Append-only: True.

| Alan | Tip | Null |
|---|---|---|
| version_no | int | Hayır |
| driver | text | Hayır |
| storage_key | text | Hayır |
| sha256 | text | Hayır |
| mime | text | Hayır |
| size | bigint | Hayır |
| scan_status | text | Hayır |
| file_id | FK → core.files | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## core.file_links

Belgenin iş kaydına bağlantısı. Faz: V1. Sahip: files. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| entity_type | text | Hayır |
| entity_id | text | Hayır |
| relation | text | Hayır |
| file_version_id | FK → core.file_versions | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## core.file_scans

Dosya tarama sonucu. Faz: V1. Sahip: files. Append-only: True.

| Alan | Tip | Null |
|---|---|---|
| scanner | text | Hayır |
| result | text | Hayır |
| scanned_at | time | Hayır |
| file_version_id | FK → core.file_versions | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## core.company_profile

Teklif çıktısındaki yüklenici firma bilgileri (tek satır). Faz: V1. Sahip: settings. Append-only: False. Migration: 20261105000100-quotes.js (Adım 08). Tek satır (id = 1).

| Alan | Tip | Null |
|---|---|---|
| legal_name | text | Hayır |
| short_name | text | Hayır |
| address | text | Hayır |
| tax_office | text | Evet |
| tax_id | text | Evet |
| email | text | Evet |
| phone | text | Evet |
| form_code | text | Evet |
| form_published_on | date | Evet |
| form_revision | text | Evet |
| default_quote_notes | text | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## core.company_bank_accounts

Para birimi başına firma banka hesabı. Faz: V1. Sahip: settings. Append-only: False. Migration: 20261105000100-quotes.js (Adım 08). Para birimi başına bir hesap.

| Alan | Tip | Null |
|---|---|---|
| currency | text | Hayır |
| bank_name | text | Hayır |
| branch | text | Evet |
| iban | text | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## core.number_counters

Belge türü ve yıl sayacı. Faz: V1. Sahip: platform. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| kind | text | Hayır |
| year | int | Hayır |
| last_value | bigint | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## core.settings

Doğrulanmış uygulama ayarı. Faz: V1. Sahip: settings. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| key | text | Hayır |
| value | json | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## core.definition_lists

Duruş ve neden gibi katalog grubu. Faz: V1. Sahip: settings. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| code | text | Hayır |
| name | text | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## core.definition_values

Katalog değeri. Faz: V1. Sahip: settings. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| code | text | Hayır |
| name | text | Hayır |
| active | bool | Hayır |
| sort_order | int | Hayır |
| list_id | FK → core.definition_lists | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## core.notifications

Kullanıcıya kalıcı bildirim. Faz: V1. Sahip: notifications. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| type | text | Hayır |
| title | text | Hayır |
| body | text | Hayır |
| link | text | Evet |
| read_at | time | Evet |
| recipient_id | FK → system.users | Hayır |
| event_id | FK → core.outbox_events | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## core.notification_preferences

Bildirim kanalı tercihi. Faz: V1. Sahip: notifications. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| event_type | text | Hayır |
| channel | text | Hayır |
| enabled | bool | Hayır |
| user_id | FK → system.users | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## core.tasks

Atama ve tamamlanma yaşam döngüsü. Faz: V1. Sahip: notifications. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| title | text | Hayır |
| status | text | Hayır |
| due_at | time | Evet |
| ref_type | text | Evet |
| ref_id | text | Evet |
| assignee_id | FK → system.users | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## core.internal_requests

Departman iç talebi. Faz: V1. Sahip: notifications. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| kind | text | Hayır |
| department | text | Hayır |
| description | text | Hayır |
| status | text | Hayır |
| requester_id | FK → system.users | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## core.retention_policies

Onaylı saklama ve imha politikası. Faz: V2. Sahip: settings. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| record_type | text | Hayır |
| keep_years | int | Hayır |
| action | text | Hayır |
| policy_version | text | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## core.report_jobs

Rapor üretimi ve çıktı erişimi. Faz: V1. Sahip: reports. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| report_code | text | Hayır |
| filters | json | Hayır |
| status | text | Hayır |
| progress | int | Hayır |
| requester_id | FK → system.users | Hayır |
| output_file_id | FK → core.files | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## core.saved_filters

Kullanıcı liste görünümü. Faz: V1. Sahip: search. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| resource | text | Hayır |
| name | text | Hayır |
| filters | json | Hayır |
| user_id | FK → system.users | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## core.dashboard_preferences

Kart sırası ve görünürlük. Faz: V1. Sahip: dashboard. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| layout | json | Hayır |
| user_id | FK → system.users | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## production.parts

Ürün/parça kartı. Faz: V1. Sahip: production. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| code | text | Hayır |
| name | text | Hayır |
| customer_part_no | text | Evet |
| customer_id | FK → sales.customers | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## production.part_revisions

Yayınlanabilir parça revizyonu. Faz: V1. Sahip: production. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| revision | text | Hayır |
| status | text | Hayır |
| released_at | time | Evet |
| part_id | FK → production.parts | Hayır |
| drawing_version_id | FK → core.file_versions | Evet |
| released_by | FK → system.users | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## production.routings

Revizyona bağlı rota. Faz: V1. Sahip: production. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| name | text | Hayır |
| status | text | Hayır |
| part_revision_id | FK → production.part_revisions | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## production.routing_steps

Operasyon sırası ve süre hedefi. Faz: V1. Sahip: production. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| step_no | int | Hayır |
| operation_type | text | Hayır |
| is_external | bool | Hayır |
| setup_minutes | decimal | Hayır |
| cycle_minutes | decimal | Hayır |
| fai_required | bool | Hayır |
| routing_id | FK → production.routings | Hayır |
| machine_group_id | FK → system.machine_groups | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## production.routing_step_tools

Rota takım/tutucu listesi. Faz: V1. Sahip: production. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| quantity | decimal | Hayır |
| step_id | FK → production.routing_steps | Hayır |
| item_id | FK → stock.items | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## production.boms

Revizyon malzeme reçetesi. Faz: V1. Sahip: production. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| quantity_per_unit | decimal | Hayır |
| allowance | decimal | Hayır |
| part_revision_id | FK → production.part_revisions | Hayır |
| item_id | FK → stock.items | Hayır |
| unit_id | FK → stock.units | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## production.work_orders

Sipariş kalemi veya stok üretim emri. Faz: V1. Sahip: production. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| number | text | Hayır |
| quantity | decimal | Hayır |
| due_date | date | Hayır |
| status | text | Hayır |
| is_urgent | bool | Hayır |
| priority | int | Hayır |
| order_line_id | FK → sales.order_lines | Evet |
| parent_id | FK → production.work_orders | Evet |
| part_revision_id | FK → production.part_revisions | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## production.work_order_operations

Rota snapshot operasyonu. Faz: V1. Sahip: production. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| step_no | int | Hayır |
| operation_type | text | Hayır |
| status | text | Hayır |
| setup_minutes | decimal | Hayır |
| cycle_minutes | decimal | Hayır |
| quantity_good | decimal | Hayır |
| quantity_scrap | decimal | Hayır |
| quantity_rework | decimal | Hayır |
| work_order_id | FK → production.work_orders | Hayır |
| machine_id | FK → system.machines | Evet |
| assigned_operator_id | FK → system.users | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## production.work_order_materials

Reçete snapshot ihtiyacı. Faz: V1. Sahip: production. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| required_qty | decimal | Hayır |
| issued_qty | decimal | Hayır |
| work_order_id | FK → production.work_orders | Hayır |
| item_id | FK → stock.items | Hayır |
| unit_id | FK → stock.units | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## production.work_order_operation_tools

Takım gereksinimi snapshot. Faz: V1. Sahip: production. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| quantity | decimal | Hayır |
| operation_id | FK → production.work_order_operations | Hayır |
| item_id | FK → stock.items | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## production.work_order_characteristics

Kontrol karakteristiği snapshot. Faz: V1. Sahip: production. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| balloon_no | text | Hayır |
| nominal | decimal | Hayır |
| tolerance_low | decimal | Hayır |
| tolerance_high | decimal | Hayır |
| required | bool | Hayır |
| operation_id | FK → production.work_order_operations | Hayır |
| source_characteristic_id | FK → quality.characteristics | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## production.operation_transfers

Kısmi iyi ürün aktarımı. Faz: V1. Sahip: production. Append-only: True.

| Alan | Tip | Null |
|---|---|---|
| quantity | decimal | Hayır |
| transferred_at | time | Hayır |
| from_operation_id | FK → production.work_order_operations | Hayır |
| to_operation_id | FK → production.work_order_operations | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## production.work_order_status_history

İş emri durum geçmişi. Faz: V1. Sahip: production. Append-only: True.

| Alan | Tip | Null |
|---|---|---|
| from_status | text | Evet |
| to_status | text | Hayır |
| reason | text | Hayır |
| changed_at | time | Hayır |
| work_order_id | FK → production.work_orders | Hayır |
| actor_id | FK → system.users | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## production.schedule_slots

Tezgah ve operasyon zaman aralığı. Faz: V3. Sahip: planning. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| starts_at | time | Hayır |
| ends_at | time | Hayır |
| locked | bool | Hayır |
| operation_id | FK → production.work_order_operations | Hayır |
| machine_id | FK → system.machines | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## mes.shift_templates

Vardiya saat şablonu. Faz: V1. Sahip: mes. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| name | text | Hayır |
| start_local | text | Hayır |
| end_local | text | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## mes.shifts

Takvim günündeki vardiya. Faz: V1. Sahip: mes. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| day | date | Hayır |
| starts_at | time | Hayır |
| ends_at | time | Hayır |
| status | text | Hayır |
| template_id | FK → mes.shift_templates | Hayır |
| supervisor_id | FK → system.users | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## mes.shift_breaks

Planlı mola aralığı. Faz: V1. Sahip: mes. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| starts_at | time | Hayır |
| ends_at | time | Hayır |
| shift_id | FK → mes.shifts | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## mes.shift_assignments

Vardiya operatör istasyon ataması. Faz: V1. Sahip: mes. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| shift_id | FK → mes.shifts | Hayır |
| user_id | FK → system.users | Hayır |
| machine_id | FK → system.machines | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## mes.shift_handovers

Tamamlanmayan işin devir kaydı. Faz: V1. Sahip: mes. Append-only: True.

| Alan | Tip | Null |
|---|---|---|
| note | text | Hayır |
| handed_at | time | Hayır |
| operation_id | FK → production.work_order_operations | Hayır |
| from_shift_id | FK → mes.shifts | Hayır |
| to_shift_id | FK → mes.shifts | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## mes.attendance

Vardiya giriş çıkış kaydı. Faz: V1. Sahip: mes. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| arrived_at | time | Hayır |
| left_at | time | Evet |
| shift_id | FK → mes.shifts | Hayır |
| user_id | FK → system.users | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## mes.operation_runs

Hazırlık veya çalışma oturumu. Faz: V1. Sahip: mes. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| kind | text | Hayır |
| started_at | time | Hayır |
| ended_at | time | Evet |
| operation_id | FK → production.work_order_operations | Hayır |
| machine_id | FK → system.machines | Hayır |
| operator_id | FK → system.users | Hayır |
| shift_id | FK → mes.shifts | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## mes.production_reports

Artımlı iyi/hurda/rework bildirimi. Faz: V1. Sahip: mes. Append-only: True.

| Alan | Tip | Null |
|---|---|---|
| good_qty | decimal | Hayır |
| scrap_qty | decimal | Hayır |
| rework_qty | decimal | Hayır |
| client_mutation_id | uuid | Hayır |
| occurred_at | time | Hayır |
| run_id | FK → mes.operation_runs | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## mes.downtime_reasons

Planlı/plansız duruş nedenleri. Faz: V1. Sahip: mes. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| code | text | Hayır |
| name | text | Hayır |
| category | text | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## mes.downtime_logs

Duruş aralığı ve nedeni. Faz: V1. Sahip: mes. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| started_at | time | Hayır |
| ended_at | time | Evet |
| source | text | Hayır |
| machine_id | FK → system.machines | Hayır |
| reason_id | FK → mes.downtime_reasons | Evet |
| maintenance_order_id | FK → system.maintenance_orders | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## mes.edge_devices

Edge kimliği ve anahtar hash. Faz: V2. Sahip: ingest. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| code | text | Hayır |
| key_hash | text | Hayır |
| status | text | Hayır |
| last_seen_at | time | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## mes.edge_streams

Cihaz yeniden kurulum nesli. Faz: V2. Sahip: ingest. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| stream_id | uuid | Hayır |
| last_contiguous_seq | bigint | Hayır |
| device_id | FK → mes.edge_devices | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## mes.machine_connections

Tezgah bağlayıcı erişim ayarı. Faz: V2. Sahip: ingest. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| connector | text | Hayır |
| address | json | Hayır |
| poll_ms | int | Hayır |
| enabled | bool | Hayır |
| machine_id | FK → system.machines | Hayır |
| device_id | FK → mes.edge_devices | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## mes.ingest_receipts

Partition dışı kalıcı olay tekilleştirme. Faz: V2. Sahip: ingest. Append-only: True.

| Alan | Tip | Null |
|---|---|---|
| seq | bigint | Hayır |
| event_hash | text | Hayır |
| committed_at | time | Hayır |
| stream_id | FK → mes.edge_streams | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## mes.machine_events

Aylık bölümlü ham tezgah olayları. Faz: V2. Sahip: ingest. Append-only: True.

| Alan | Tip | Null |
|---|---|---|
| event_id | uuid | Hayır |
| seq | bigint | Hayır |
| occurred_at | time | Hayır |
| received_at | time | Hayır |
| type | text | Hayır |
| payload | json | Hayır |
| machine_id | FK → system.machines | Hayır |
| stream_id | FK → mes.edge_streams | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## mes.machine_state

Son kabul edilen makine durumu. Faz: V2. Sahip: mes. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| state | text | Hayır |
| since | time | Hayır |
| last_event_at | time | Hayır |
| last_seq | bigint | Hayır |
| machine_id | FK → system.machines | Hayır |
| operation_id | FK → production.work_order_operations | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## mes.machine_oee_daily

Günlük vardiya bazlı OEE özeti. Faz: V2. Sahip: mes. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| day | date | Hayır |
| availability | decimal | Hayır |
| performance | decimal | Hayır |
| quality | decimal | Hayır |
| oee | decimal | Hayır |
| calculation_version | int | Hayır |
| machine_id | FK → system.machines | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## mes.sync_conflicts

Offline komut çözüm kuyruğu. Faz: V1. Sahip: mes. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| client_mutation_id | uuid | Hayır |
| reason_code | text | Hayır |
| submitted_payload | json | Hayır |
| status | text | Hayır |
| user_id | FK → system.users | Hayır |
| operation_id | FK → production.work_order_operations | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## stock.units

Temel ölçü birimleri. Faz: V1. Sahip: stock. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| code | text | Hayır |
| name | text | Hayır |
| dimension | text | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## stock.items

Hammadde takım tutucu ölçü aleti mamul kartı. Faz: V1. Sahip: stock. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| code | text | Hayır |
| name | text | Hayır |
| kind | text | Hayır |
| min_qty | decimal | Hayır |
| density | decimal | Evet |
| properties | json | Hayır |
| base_unit_id | FK → stock.units | Hayır |
| part_id | FK → production.parts | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## stock.unit_conversions

Ürüne özgü birim dönüşümü. Faz: V1. Sahip: stock. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| factor | decimal | Hayır |
| rounding_scale | int | Hayır |
| item_id | FK → stock.items | Evet |
| from_unit_id | FK → stock.units | Hayır |
| to_unit_id | FK → stock.units | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## stock.warehouses

Depolar. Faz: V1. Sahip: stock. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| code | text | Hayır |
| name | text | Hayır |
| allow_negative | bool | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## stock.locations

Depo raf ve karantina lokasyonu. Faz: V1. Sahip: stock. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| code | text | Hayır |
| kind | text | Hayır |
| warehouse_id | FK → stock.warehouses | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## stock.lots

Hammadde ve mamul partisi. Faz: V1. Sahip: stock. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| lot_no | text | Hayır |
| heat_no | text | Evet |
| status | text | Hayır |
| received_at | time | Evet |
| item_id | FK → stock.items | Hayır |
| supplier_id | FK → purchasing.suppliers | Evet |
| certificate_version_id | FK → core.file_versions | Evet |
| produced_by_work_order_id | FK → production.work_orders | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## stock.lot_genealogy

Mamul ile tüketilen lot miktar bağı. Faz: V1. Sahip: stock. Append-only: True.

| Alan | Tip | Null |
|---|---|---|
| quantity | decimal | Hayır |
| input_lot_id | FK → stock.lots | Hayır |
| output_lot_id | FK → stock.lots | Hayır |
| work_order_id | FK → production.work_orders | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## stock.movements

Eklemeli stok hareket defteri. Faz: V1. Sahip: stock. Append-only: True.

| Alan | Tip | Null |
|---|---|---|
| kind | text | Hayır |
| quantity | decimal | Hayır |
| unit_cost | money | Evet |
| source_type | text | Hayır |
| source_id | text | Hayır |
| source_line_id | text | Evet |
| operation_key | text | Hayır |
| item_id | FK → stock.items | Hayır |
| lot_id | FK → stock.lots | Evet |
| from_location_id | FK → stock.locations | Evet |
| to_location_id | FK → stock.locations | Evet |
| unit_id | FK → stock.units | Hayır |
| reversal_of_id | FK → stock.movements | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## stock.reservations

İş emrine ayrılmış kullanılabilir stok. Faz: V1. Sahip: stock. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| quantity | decimal | Hayır |
| consumed_qty | decimal | Hayır |
| status | text | Hayır |
| work_order_id | FK → production.work_orders | Hayır |
| item_id | FK → stock.items | Hayır |
| lot_id | FK → stock.lots | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## stock.material_issues

Malzeme çıkış belgesi. Faz: V1. Sahip: stock. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| number | text | Hayır |
| status | text | Hayır |
| issued_at | time | Hayır |
| work_order_id | FK → production.work_orders | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## stock.material_issue_lines

Fiili çıkış miktarı. Faz: V1. Sahip: stock. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| quantity | decimal | Hayır |
| issue_id | FK → stock.material_issues | Hayır |
| lot_id | FK → stock.lots | Hayır |
| operation_id | FK → production.work_order_operations | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## stock.stocktakes

Sayım başlığı. Faz: V1. Sahip: stock. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| number | text | Hayır |
| status | text | Hayır |
| counted_at | time | Evet |
| warehouse_id | FK → stock.warehouses | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## stock.stocktake_lines

Sayım miktarı ve farkı. Faz: V1. Sahip: stock. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| system_qty | decimal | Hayır |
| counted_qty | decimal | Hayır |
| stocktake_id | FK → stock.stocktakes | Hayır |
| item_id | FK → stock.items | Hayır |
| lot_id | FK → stock.lots | Evet |
| location_id | FK → stock.locations | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## stock.transfers

Depolar arası transfer. Faz: V1. Sahip: stock. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| number | text | Hayır |
| status | text | Hayır |
| from_warehouse_id | FK → stock.warehouses | Hayır |
| to_warehouse_id | FK → stock.warehouses | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## stock.transfer_lines

Transfer kalem miktarı. Faz: V1. Sahip: stock. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| quantity | decimal | Hayır |
| transfer_id | FK → stock.transfers | Hayır |
| lot_id | FK → stock.lots | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## stock.serialized_assets

Seri numaralı tutucu veya cihaz. Faz: V1. Sahip: stock. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| serial_no | text | Hayır |
| status | text | Hayır |
| item_id | FK → stock.items | Hayır |
| location_id | FK → stock.locations | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## stock.instruments

Ölçüm cihazı ve kalibrasyon dönemi. Faz: V1. Sahip: stock. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| interval_days | int | Hayır |
| status | text | Hayır |
| asset_id | FK → stock.serialized_assets | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## stock.calibrations

Kalibrasyon kanıtı. Faz: V1. Sahip: stock. Append-only: True.

| Alan | Tip | Null |
|---|---|---|
| done_at | time | Hayır |
| due_date | date | Hayır |
| result | text | Hayır |
| instrument_id | FK → stock.instruments | Hayır |
| certificate_version_id | FK → core.file_versions | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## stock.tool_loans

Operatöre takım zimmeti. Faz: V1. Sahip: stock. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| number | text | Hayır |
| status | text | Hayır |
| issued_at | time | Hayır |
| returned_at | time | Evet |
| user_id | FK → system.users | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## stock.tool_loan_lines

Zimmet takım kalemi. Faz: V1. Sahip: stock. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| quantity | decimal | Hayır |
| return_condition | text | Evet |
| loan_id | FK → stock.tool_loans | Hayır |
| item_id | FK → stock.items | Hayır |
| asset_id | FK → stock.serialized_assets | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## stock.tool_life_events

Takım ömür kullanım bileme geçmişi. Faz: V1. Sahip: stock. Append-only: True.

| Alan | Tip | Null |
|---|---|---|
| kind | text | Hayır |
| minutes | decimal | Hayır |
| occurred_at | time | Hayır |
| item_id | FK → stock.items | Hayır |
| machine_id | FK → system.machines | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## stock.item_suppliers

Stok kartı tedarik eşlemesi. Faz: V2. Sahip: stock. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| supplier_code | text | Evet |
| lead_days | int | Hayır |
| item_id | FK → stock.items | Hayır |
| supplier_id | FK → purchasing.suppliers | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## quality.control_plans

Revizyona bağlı kalite planı. Faz: V1. Sahip: quality. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| name | text | Hayır |
| status | text | Hayır |
| part_revision_id | FK → production.part_revisions | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## quality.characteristics

Balonlu ölçüm gereksinimi. Faz: V1. Sahip: quality. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| balloon_no | text | Hayır |
| name | text | Hayır |
| nominal | decimal | Hayır |
| tolerance_low | decimal | Hayır |
| tolerance_high | decimal | Hayır |
| unit | text | Hayır |
| is_key | bool | Hayır |
| method | text | Hayır |
| sampling_rule | json | Hayır |
| plan_id | FK → quality.control_plans | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## quality.inspections

GKK FAI proses final kontrol. Faz: V1. Sahip: quality. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| number | text | Hayır |
| type | text | Hayır |
| status | text | Hayır |
| result | text | Evet |
| accepted_qty | decimal | Hayır |
| rejected_qty | decimal | Hayır |
| work_order_id | FK → production.work_orders | Evet |
| operation_id | FK → production.work_order_operations | Evet |
| lot_id | FK → stock.lots | Evet |
| receipt_line_id | FK → purchasing.goods_receipt_lines | Evet |
| inspector_id | FK → system.users | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## quality.inspection_samples

Muayene örnek parça numarası. Faz: V1. Sahip: quality. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| sample_no | text | Hayır |
| inspection_id | FK → quality.inspections | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## quality.measurements

Ham ölçüm delili; düzeltme yeni kayıt. Faz: V1. Sahip: quality. Append-only: True.

| Alan | Tip | Null |
|---|---|---|
| value | decimal | Hayır |
| in_tolerance | bool | Hayır |
| measured_at | time | Hayır |
| sample_id | FK → quality.inspection_samples | Hayır |
| characteristic_id | FK → quality.characteristics | Hayır |
| snapshot_id | FK → production.work_order_characteristics | Evet |
| instrument_id | FK → stock.instruments | Hayır |
| correction_of_id | FK → quality.measurements | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## quality.fai_reports

FAI rapor kimliği ve durumu. Faz: V1. Sahip: quality. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| fair_identifier | text | Hayır |
| kind | text | Hayır |
| reason | text | Hayır |
| status | text | Hayır |
| form1 | json | Hayır |
| form2 | json | Hayır |
| form3 | json | Hayır |
| inspection_id | FK → quality.inspections | Hayır |
| part_revision_id | FK → production.part_revisions | Hayır |
| prepared_by | FK → system.users | Hayır |
| reviewed_by | FK → system.users | Evet |
| approved_by | FK → system.users | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## quality.nonconformances

Etkilenen lot ve miktarın uygunsuzluğu. Faz: V1. Sahip: quality. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| number | text | Hayır |
| source | text | Hayır |
| description | text | Hayır |
| quantity | decimal | Hayır |
| status | text | Hayır |
| work_order_id | FK → production.work_orders | Evet |
| operation_id | FK → production.work_order_operations | Evet |
| lot_id | FK → stock.lots | Evet |
| supplier_id | FK → purchasing.suppliers | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## quality.nonconformance_decisions

Onaylı disposition ve müşteri sapması. Faz: V1. Sahip: quality. Append-only: True.

| Alan | Tip | Null |
|---|---|---|
| disposition | text | Hayır |
| reason | text | Hayır |
| customer_approval_reference | text | Evet |
| decided_at | time | Hayır |
| ncr_id | FK → quality.nonconformances | Hayır |
| approver_id | FK → system.users | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## quality.quality_holds

Sevkiyat veya kullanım blokajı. Faz: V1. Sahip: quality. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| quantity | decimal | Hayır |
| reason | text | Hayır |
| status | text | Hayır |
| lot_id | FK → stock.lots | Evet |
| work_order_id | FK → production.work_orders | Evet |
| ncr_id | FK → quality.nonconformances | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## quality.scrap_records

Hurda bildirimi ve onayı. Faz: V1. Sahip: quality. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| quantity | decimal | Hayır |
| reason | text | Hayır |
| status | text | Hayır |
| operation_id | FK → production.work_order_operations | Hayır |
| ncr_id | FK → quality.nonconformances | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## quality.corrective_actions

CAPA kök neden ve etkinlik. Faz: V2. Sahip: quality. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| root_cause | text | Hayır |
| action | text | Hayır |
| due_date | date | Hayır |
| status | text | Hayır |
| effectiveness_result | text | Evet |
| ncr_id | FK → quality.nonconformances | Evet |
| owner_id | FK → system.users | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## quality.capa_evidence

Faaliyet ve etkinlik delili. Faz: V2. Sahip: quality. Append-only: True.

| Alan | Tip | Null |
|---|---|---|
| kind | text | Hayır |
| note | text | Hayır |
| action_id | FK → quality.corrective_actions | Hayır |
| file_version_id | FK → core.file_versions | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## quality.reports

CMM manuel rapor ve kanıt. Faz: V1. Sahip: quality. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| type | text | Hayır |
| status | text | Hayır |
| inspection_id | FK → quality.inspections | Evet |
| file_version_id | FK → core.file_versions | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## quality.cmm_programs

Revizyonlu CMM programı. Faz: V2. Sahip: quality. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| name | text | Hayır |
| revision | text | Hayır |
| status | text | Hayır |
| part_revision_id | FK → production.part_revisions | Hayır |
| file_version_id | FK → core.file_versions | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## quality.column_mappings

CMM sütun eşleme şablonu. Faz: V2. Sahip: quality. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| name | text | Hayır |
| format | text | Hayır |
| mapping | json | Hayır |
| part_revision_id | FK → production.part_revisions | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## quality.documents

Kontrollü doküman kimliği. Faz: V2. Sahip: quality. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| code | text | Hayır |
| title | text | Hayır |
| category | text | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## quality.document_revisions

Doküman yayın ve yürürlük. Faz: V2. Sahip: quality. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| revision | text | Hayır |
| status | text | Hayır |
| effective_at | time | Evet |
| document_id | FK → quality.documents | Hayır |
| file_version_id | FK → core.file_versions | Hayır |
| approved_by | FK → system.users | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## quality.certificates

Sertifika tür ve geçerlilik. Faz: V2. Sahip: quality. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| type | text | Hayır |
| number | text | Hayır |
| valid_until | date | Evet |
| ref_type | text | Hayır |
| ref_id | text | Hayır |
| file_version_id | FK → core.file_versions | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## quality.audits

İç dış kalite denetimi. Faz: V2. Sahip: quality. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| type | text | Hayır |
| scope | text | Hayır |
| planned_at | date | Hayır |
| done_at | date | Evet |
| status | text | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## quality.audit_findings

Denetim maddesi ve bulgu. Faz: V2. Sahip: quality. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| clause | text | Hayır |
| description | text | Hayır |
| status | text | Hayır |
| audit_id | FK → quality.audits | Hayır |
| action_id | FK → quality.corrective_actions | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## quality.signatures

Onaylanmış kayıt sürümünün delili. Faz: V1. Sahip: quality. Append-only: True.

| Alan | Tip | Null |
|---|---|---|
| entity_type | text | Hayır |
| entity_id | text | Hayır |
| entity_version | int | Hayır |
| meaning | text | Hayır |
| record_hash | text | Hayır |
| signed_at | time | Hayır |
| user_id | FK → system.users | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## quality.risks

Risk ve azaltıcı eylem. Faz: V2. Sahip: quality. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| title | text | Hayır |
| description | text | Hayır |
| likelihood | int | Hayır |
| impact | int | Hayır |
| action | text | Hayır |
| status | text | Hayır |
| review_date | date | Hayır |
| owner_id | FK → system.users | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## quality.management_reviews

Yönetim gözden geçirmesi. Faz: V2. Sahip: quality. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| meeting_date | date | Hayır |
| agenda | json | Hayır |
| decisions | json | Hayır |
| status | text | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## quality.suspect_material_cases

Şüpheli sahte malzeme incelemesi. Faz: V2. Sahip: quality. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| description | text | Hayır |
| status | text | Hayır |
| disposition | text | Evet |
| lot_id | FK → stock.lots | Hayır |
| ncr_id | FK → quality.nonconformances | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## sales.customers

Ortak tarafın müşteri profili. Faz: V1. Sahip: sales. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| code | text | Hayır |
| payment_term_days | int | Hayır |
| party_id | FK → accounting.parties | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## sales.customer_requirements

Müşteri kalite ve belge şartları. Faz: V1. Sahip: sales. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| code | text | Hayır |
| description | text | Hayır |
| required | bool | Hayır |
| customer_id | FK → sales.customers | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## sales.quotes

Revizyonlu müşteri teklifi (revizyon aynı kayıt üzerinde). Faz: V1. Sahip: sales. Append-only: False. Migration: 20261105000100-quotes.js (Adım 08).

| Alan | Tip | Null |
|---|---|---|
| number | text | Hayır |
| year | int | Hayır |
| sequence | int | Hayır |
| revision | int | Hayır |
| status | text | Hayır |
| currency | text | Hayır |
| vat_rate | decimal | Hayır |
| validity_days | int | Hayır |
| quote_date | date | Evet |
| valid_until | date | Evet |
| lead_time_value | int | Evet |
| lead_time_unit | text | Evet |
| delivery_place | text | Evet |
| freight_by | text | Evet |
| payment_terms | text | Evet |
| customer_rfq_no | text | Evet |
| contact_name | text | Evet |
| contact_email | text | Evet |
| notes | text | Evet |
| decided_at | timestamptz | Evet |
| decision_reference | text | Evet |
| decision_reason | text | Evet |
| customer_id | FK → sales.customers | Hayır |
| prepared_by | FK → system.users | Hayır |
| decided_by | FK → system.users | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## sales.quote_lines

Teklif kalemi (serbest metin parça; parça revizyonu bağı sonraki adımda). Faz: V1. Sahip: sales. Append-only: False. Migration: 20261105000100-quotes.js (Adım 08). Parça revizyonu bağı (`part_revision_id`) parça adımında eklenir.

| Alan | Tip | Null |
|---|---|---|
| line_no | int | Hayır |
| part_no | text | Hayır |
| description | text | Evet |
| drawing_revision | text | Evet |
| quantity | decimal | Hayır |
| unit_price | money | Hayır |
| price_source | text | Hayır |
| margin_percent | decimal | Evet |
| quote_id | FK → sales.quotes | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## sales.quote_cost_components

Teklif kalemi fiyat oluşturma satırı (isteğe bağlı). Faz: V1. Sahip: sales. Append-only: False. Migration: 20261105000100-quotes.js (Adım 08).

| Alan | Tip | Null |
|---|---|---|
| sort_order | int | Hayır |
| kind | text | Hayır |
| description | text | Evet |
| basis | text | Hayır |
| quantity | decimal | Hayır |
| unit_cost | money | Hayır |
| quote_line_id | FK → sales.quote_lines | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## sales.quote_revisions

Müşteriye gönderilen teklif sürümünün değiştirilemez kopyası. Faz: V1. Sahip: sales. Append-only: True. Migration: 20261105000100-quotes.js (Adım 08). UPDATE/DELETE/TRUNCATE trigger ile reddedilir.

| Alan | Tip | Null |
|---|---|---|
| revision | int | Hayır |
| sent_at | timestamptz | Hayır |
| currency | text | Hayır |
| subtotal | money | Hayır |
| vat_amount | money | Hayır |
| total | money | Hayır |
| snapshot | json | Hayır |
| quote_id | FK → sales.quotes | Hayır |
| sent_by | FK → system.users | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## sales.quote_price_tiers

Adet kademeli fiyat. **Gerekmez** (5 Kasım 2026, Adım 08): tablo kurulmaz. Faz: —. Sahip: sales. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| min_quantity | decimal | Hayır |
| unit_price | money | Hayır |
| quote_line_id | FK → sales.quote_lines | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## sales.orders

Müşteri siparişi başlığı. Faz: V1. Sahip: sales. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| number | text | Hayır |
| customer_po | text | Evet |
| order_date | date | Hayır |
| currency | text | Hayır |
| status | text | Hayır |
| customer_id | FK → sales.customers | Hayır |
| quote_id | FK → sales.quotes | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## sales.order_lines

Termin ve revizyonu bağımsız sipariş kalemi. Faz: V1. Sahip: sales. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| quantity | decimal | Hayır |
| unit_price | money | Hayır |
| original_due_date | date | Hayır |
| due_date | date | Hayır |
| delivered_qty | decimal | Hayır |
| status | text | Hayır |
| order_id | FK → sales.orders | Hayır |
| part_revision_id | FK → production.part_revisions | Hayır |
| quote_line_id | FK → sales.quote_lines | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## sales.delivery_date_changes

Orijinal termini koruyan değişiklik izi. Faz: V1. Sahip: sales. Append-only: True.

| Alan | Tip | Null |
|---|---|---|
| old_date | date | Hayır |
| new_date | date | Hayır |
| reason | text | Hayır |
| order_line_id | FK → sales.order_lines | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## sales.shipments

Fiziksel sevkiyat başlığı. Faz: V1. Sahip: sales. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| number | text | Hayır |
| status | text | Hayır |
| shipped_at | time | Evet |
| currency | text | Hayır |
| customer_id | FK → sales.customers | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## sales.shipment_lines

Sipariş kalemine teslim miktarı. Faz: V1. Sahip: sales. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| quantity | decimal | Hayır |
| shipment_id | FK → sales.shipments | Hayır |
| order_line_id | FK → sales.order_lines | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## sales.shipment_allocations

Sevk kaleminin mamul lot tahsisi. Faz: V1. Sahip: sales. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| quantity | decimal | Hayır |
| shipment_line_id | FK → sales.shipment_lines | Hayır |
| lot_id | FK → stock.lots | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## sales.shipment_packages

Paket etiketi ve içeriği. Faz: V1. Sahip: sales. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| package_no | text | Hayır |
| contents | json | Hayır |
| shipment_id | FK → sales.shipments | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## sales.returns

Müşteri iade belgesi. Faz: V1. Sahip: sales. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| number | text | Hayır |
| status | text | Hayır |
| received_at | time | Evet |
| reason | text | Hayır |
| customer_id | FK → sales.customers | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## sales.return_lines

İade kaynak sevk ve lot. Faz: V1. Sahip: sales. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| quantity | decimal | Hayır |
| disposition | text | Evet |
| return_id | FK → sales.returns | Hayır |
| shipment_line_id | FK → sales.shipment_lines | Hayır |
| lot_id | FK → stock.lots | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## purchasing.suppliers

Ortak tarafın tedarikçi profili. Faz: V2. Sahip: purchasing. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| code | text | Hayır |
| active | bool | Hayır |
| party_id | FK → accounting.parties | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## purchasing.supplier_approvals

Özel proses onayı. Faz: V2. Sahip: purchasing. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| process_code | text | Hayır |
| valid_from | date | Hayır |
| valid_until | date | Hayır |
| status | text | Hayır |
| supplier_id | FK → purchasing.suppliers | Hayır |
| certificate_version_id | FK → core.file_versions | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## purchasing.supplier_evaluations

Dönemsel tedarikçi puanı. Faz: V2. Sahip: purchasing. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| period | text | Hayır |
| score | decimal | Hayır |
| criteria | json | Hayır |
| supplier_id | FK → purchasing.suppliers | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## purchasing.requests

Eksik malzeme satın alma talebi. Faz: V2. Sahip: purchasing. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| number | text | Hayır |
| quantity | decimal | Hayır |
| needed_on | date | Hayır |
| status | text | Hayır |
| item_id | FK → stock.items | Hayır |
| work_order_id | FK → production.work_orders | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## purchasing.supplier_quotes

Tedarikçi fiyat teklif başlığı. Faz: V2. Sahip: purchasing. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| number | text | Hayır |
| currency | text | Hayır |
| valid_until | date | Hayır |
| supplier_id | FK → purchasing.suppliers | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## purchasing.supplier_quote_lines

Teklif malzeme fiyatı. Faz: V2. Sahip: purchasing. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| quantity | decimal | Hayır |
| unit_price | money | Hayır |
| lead_days | int | Hayır |
| quote_id | FK → purchasing.supplier_quotes | Hayır |
| item_id | FK → stock.items | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## purchasing.orders

Satın alma veya fason hizmet siparişi. Faz: V2. Sahip: purchasing. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| number | text | Hayır |
| status | text | Hayır |
| currency | text | Hayır |
| due_date | date | Hayır |
| supplier_id | FK → purchasing.suppliers | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## purchasing.order_lines

Satın alma malzeme/hizmet kalemi. Faz: V2. Sahip: purchasing. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| kind | text | Hayır |
| description | text | Hayır |
| quantity | decimal | Hayır |
| unit_price | money | Hayır |
| received_qty | decimal | Hayır |
| order_id | FK → purchasing.orders | Hayır |
| item_id | FK → stock.items | Evet |
| request_id | FK → purchasing.requests | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## purchasing.goods_receipts

Mal kabul başlığı. Faz: V1. Sahip: purchasing. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| number | text | Hayır |
| received_at | time | Hayır |
| status | text | Hayır |
| supplier_id | FK → purchasing.suppliers | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## purchasing.goods_receipt_lines

Kısmi mal kabul ve oluşan lot. Faz: V1. Sahip: purchasing. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| quantity | decimal | Hayır |
| accepted_qty | decimal | Hayır |
| rejected_qty | decimal | Hayır |
| receipt_id | FK → purchasing.goods_receipts | Hayır |
| order_line_id | FK → purchasing.order_lines | Evet |
| lot_id | FK → stock.lots | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## external.process_types

Fason proses şartı. Faz: V1. Sahip: external. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| code | text | Hayır |
| name | text | Hayır |
| phase | text | Hayır |
| requires_certificate | bool | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## external.orders

Fason süreç emri. Faz: V1. Sahip: external. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| number | text | Hayır |
| status | text | Hayır |
| due_at | time | Hayır |
| reported_due_at | time | Evet |
| supplier_id | FK → purchasing.suppliers | Hayır |
| process_type_id | FK → external.process_types | Hayır |
| purchase_order_id | FK → purchasing.orders | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## external.order_items

Fason operasyon ve miktar. Faz: V1. Sahip: external. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| quantity | decimal | Hayır |
| order_id | FK → external.orders | Hayır |
| operation_id | FK → production.work_order_operations | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## external.dispatches

Fiziksel fason sevki. Faz: V1. Sahip: external. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| number | text | Hayır |
| dispatched_at | time | Hayır |
| status | text | Hayır |
| order_id | FK → external.orders | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## external.dispatch_lines

Gönderilen parti ve miktar. Faz: V1. Sahip: external. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| quantity | decimal | Hayır |
| dispatch_id | FK → external.dispatches | Hayır |
| order_item_id | FK → external.order_items | Hayır |
| lot_id | FK → stock.lots | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## external.receipts

Fason dönüş mal kabulü. Faz: V1. Sahip: external. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| number | text | Hayır |
| received_at | time | Hayır |
| status | text | Hayır |
| order_id | FK → external.orders | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## external.receipt_lines

Dönüş ve kalite karar miktarları. Faz: V1. Sahip: external. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| received_qty | decimal | Hayır |
| accepted_qty | decimal | Hayır |
| rejected_qty | decimal | Hayır |
| lost_qty | decimal | Hayır |
| receipt_id | FK → external.receipts | Hayır |
| dispatch_line_id | FK → external.dispatch_lines | Hayır |
| inspection_id | FK → quality.inspections | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## external.process_emails

Gelen giden mesaj delili. Faz: V2. Sahip: external. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| direction | text | Hayır |
| message_id | text | Evet |
| mailbox_uid | text | Evet |
| subject_key | text | Evet |
| status | text | Hayır |
| order_id | FK → external.orders | Evet |
| body_version_id | FK → core.file_versions | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## external.unmatched_emails

İnceleme gerektiren mesaj. Faz: V2. Sahip: external. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| reason | text | Hayır |
| status | text | Hayır |
| email_id | FK → external.process_emails | Hayır |
| resolved_by | FK → system.users | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## external.mailbox_checkpoints

IMAP kalıcı okuma sınırı. Faz: V2. Sahip: external. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| mailbox | text | Hayır |
| uid_validity | text | Hayır |
| last_uid | bigint | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## accounting.parties

Ortak ticari taraf kimliği; V1 ana veri. Faz: V1. Sahip: accounting. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| kind | text | Hayır |
| legal_name | text | Hayır |
| country_code | text | Hayır |
| tax_id | text | Evet |
| tax_office | text | Evet |
| active | bool | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## accounting.party_addresses

Ticari taraf adresi. Faz: V1. Sahip: accounting. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| kind | text | Hayır |
| address | text | Hayır |
| city | text | Hayır |
| country_code | text | Hayır |
| party_id | FK → accounting.parties | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## accounting.party_contacts

Ticari yetkili kişisel iletişim. Faz: V1. Sahip: accounting. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| name | text | Hayır |
| email | text | Evet |
| phone | text | Evet |
| party_id | FK → accounting.parties | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## accounting.accounts

Hesap planı. Faz: V3. Sahip: accounting. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| code | text | Hayır |
| name | text | Hayır |
| kind | text | Hayır |
| active | bool | Hayır |
| parent_id | FK → accounting.accounts | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## accounting.periods

Dönem ve kilit. Faz: V3. Sahip: accounting. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| year | int | Hayır |
| month | int | Hayır |
| status | text | Hayır |
| locked_at | time | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## accounting.journal_entries

Yevmiye fiş başlığı. Faz: V3. Sahip: accounting. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| number | text | Hayır |
| date | date | Hayır |
| status | text | Hayır |
| source_type | text | Hayır |
| source_id | text | Hayır |
| posting_kind | text | Hayır |
| mapping_version | int | Hayır |
| period_id | FK → accounting.periods | Hayır |
| reversal_of_id | FK → accounting.journal_entries | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## accounting.journal_lines

Borç alacak satırı. Faz: V3. Sahip: accounting. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| debit | money | Hayır |
| credit | money | Hayır |
| currency | text | Hayır |
| base_debit | money | Hayır |
| base_credit | money | Hayır |
| entry_id | FK → accounting.journal_entries | Hayır |
| account_id | FK → accounting.accounts | Hayır |
| party_id | FK → accounting.parties | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## accounting.account_mappings

Onaylı sürümlü muhasebe eşleme. Faz: V3. Sahip: accounting. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| event_name | text | Hayır |
| posting_kind | text | Hayır |
| revision | int | Hayır |
| valid_from | date | Hayır |
| rule | json | Hayır |
| debit_account_id | FK → accounting.accounts | Hayır |
| credit_account_id | FK → accounting.accounts | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## accounting.opening_balances

Eski sistem açılış aktarımı. Faz: V3. Sahip: accounting. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| date | date | Hayır |
| debit | money | Hayır |
| credit | money | Hayır |
| import_batch | text | Hayır |
| account_id | FK → accounting.accounts | Hayır |
| party_id | FK → accounting.parties | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## accounting.invoices

Alış satış iade faturası. Faz: V3. Sahip: accounting. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| number | text | Hayır |
| type | text | Hayır |
| currency | text | Hayır |
| exchange_rate | decimal | Hayır |
| date | date | Hayır |
| due_date | date | Hayır |
| status | text | Hayır |
| party_id | FK → accounting.parties | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## accounting.invoice_lines

Fatura miktar vergi fiyat satırı. Faz: V3. Sahip: accounting. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| description | text | Hayır |
| quantity | decimal | Hayır |
| unit_price | money | Hayır |
| tax_rate | decimal | Hayır |
| invoice_id | FK → accounting.invoices | Hayır |
| shipment_line_id | FK → sales.shipment_lines | Evet |
| purchase_order_line_id | FK → purchasing.order_lines | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## accounting.invoice_matches

Sipariş kabul fatura üçlü eşleşme. Faz: V3. Sahip: accounting. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| quantity | decimal | Hayır |
| amount | money | Hayır |
| status | text | Hayır |
| invoice_line_id | FK → accounting.invoice_lines | Hayır |
| receipt_line_id | FK → purchasing.goods_receipt_lines | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## accounting.waybills

Resmi sevk belgesi durumu. Faz: V3. Sahip: accounting. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| number | text | Hayır |
| status | text | Hayır |
| issued_at | time | Hayır |
| shipment_id | FK → sales.shipments | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## accounting.payments

Tahsilat veya ödeme. Faz: V3. Sahip: accounting. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| number | text | Hayır |
| amount | money | Hayır |
| currency | text | Hayır |
| paid_at | time | Hayır |
| method | text | Hayır |
| party_id | FK → accounting.parties | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## accounting.payment_allocations

Ödemenin faturalara dağılımı. Faz: V3. Sahip: accounting. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| amount | money | Hayır |
| payment_id | FK → accounting.payments | Hayır |
| invoice_id | FK → accounting.invoices | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## accounting.bank_accounts

Kasa veya banka hesabı. Faz: V3. Sahip: accounting. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| kind | text | Hayır |
| name | text | Hayır |
| currency | text | Hayır |
| iban | text | Evet |
| account_id | FK → accounting.accounts | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## accounting.bank_transactions

Banka/kasa hareketi. Faz: V3. Sahip: accounting. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| amount | money | Hayır |
| direction | text | Hayır |
| occurred_at | time | Hayır |
| external_reference | text | Evet |
| bank_account_id | FK → accounting.bank_accounts | Hayır |
| payment_id | FK → accounting.payments | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## accounting.cheques_notes

Çek senet durum ve vade. Faz: V3. Sahip: accounting. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| kind | text | Hayır |
| number | text | Hayır |
| amount | money | Hayır |
| due_date | date | Hayır |
| status | text | Hayır |
| party_id | FK → accounting.parties | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## accounting.reconciliations

Cari veya banka mutabakatı. Faz: V3. Sahip: accounting. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| type | text | Hayır |
| period | text | Hayır |
| status | text | Hayır |
| difference | money | Hayır |
| party_id | FK → accounting.parties | Evet |
| bank_account_id | FK → accounting.bank_accounts | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## accounting.cost_rates

Tarihe bağlı işçilik ve makine oranı. Faz: V3. Sahip: accounting. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| kind | text | Hayır |
| hourly_rate | money | Hayır |
| valid_from | date | Hayır |
| valid_until | date | Evet |
| machine_group_id | FK → system.machine_groups | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## accounting.cost_entries

İş emri gerçek maliyet bileşeni. Faz: V3. Sahip: accounting. Append-only: True.

| Alan | Tip | Null |
|---|---|---|
| kind | text | Hayır |
| amount | money | Hayır |
| source_type | text | Hayır |
| source_id | text | Hayır |
| work_order_id | FK → production.work_orders | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## accounting.cost_parameters

Teklif maliyet politika sürümü. Faz: V3. Sahip: accounting. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| key | text | Hayır |
| value | decimal | Hayır |
| valid_from | date | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## accounting.fixed_assets

Sabit kıymet kartı. Faz: V3. Sahip: accounting. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| code | text | Hayır |
| name | text | Hayır |
| acquired_on | date | Hayır |
| purchase_value | money | Hayır |
| method | text | Hayır |
| useful_life_months | int | Hayır |
| account_id | FK → accounting.accounts | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## accounting.depreciation_runs

Dönem amortisman çalıştırması. Faz: V3. Sahip: accounting. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| amount | money | Hayır |
| status | text | Hayır |
| asset_id | FK → accounting.fixed_assets | Hayır |
| period_id | FK → accounting.periods | Hayır |
| journal_id | FK → accounting.journal_entries | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## accounting.vat_returns

Vergi hazırlık raporu snapshot. Faz: V3. Sahip: accounting. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| status | text | Hayır |
| totals | json | Hayır |
| period_id | FK → accounting.periods | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## accounting.exchange_rates

Kaynak ve güne bağlı döviz kuru. Faz: V3. Sahip: accounting. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| day | date | Hayır |
| currency | text | Hayır |
| rate | decimal | Hayır |
| source | text | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## accounting.e_documents

E-belge gönderim ve mutabakat. Faz: V3. Sahip: accounting. Append-only: False.

| Alan | Tip | Null |
|---|---|---|
| type | text | Hayır |
| uuid | uuid | Hayır |
| status | text | Hayır |
| provider | text | Hayır |
| provider_reference | text | Evet |
| invoice_id | FK → accounting.invoices | Evet |
| waybill_id | FK → accounting.waybills | Evet |
| xml_version_id | FK → core.file_versions | Evet |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.

## accounting.e_document_status_history

Sağlayıcı durum geçmişi. Faz: V3. Sahip: accounting. Append-only: True.

| Alan | Tip | Null |
|---|---|---|
| status | text | Hayır |
| occurred_at | time | Hayır |
| response_code | text | Evet |
| document_id | FK → accounting.e_documents | Hayır |

Ortak kolonlar yukarıdaki sözleşmeden gelir. FK davranışı RESTRICT başlangıç adayıdır; kanıt/history silinmez. Unique/check/indeks planı constraints.md ile birlikte uygulanır.
