# Değişiklik ve hassas okuma izi

Durum: UYGULANDI (30 Ekim 2026, Adım 03). Ayrıntı: `docs/implementation/003-audit.md`.

Schema: `core`. Faz: `V1`. Tablolar: `core.audit_logs`, `core.access_logs` (migration `20261030000100-create-core-audit.js`).

## Yazma (diğer modüller)
Veri değiştiren her işlem, kendi transaction'ında `appendAudit(transaction, {...})` çağırır (`index.js` üzerinden). Hassas okuma için `appendAccess`. Transaction'sız çağrı reddedilir; parola/belirteç/özet/PIN/OTP alanları `[MASKED]` yazılır; geçersiz veya 64 KB üstü veri işi de durdurur.

## Okuma (HTTP)
| Yöntem ve adres | İzin |
|---|---|
| GET /api/v1/audit/audit-logs | audit.audit-logs.read |
| GET /api/v1/audit/audit-logs/:id | audit.audit-logs.read |
| GET /api/v1/audit/access-logs | audit.access-logs.read |
| GET /api/v1/audit/access-logs/:id | audit.access-logs.read |

Değiştiren/silen uç yoktur (404). Tablolar DB trigger'ıyla salt-eklemedir (UPDATE/DELETE/TRUNCATE → 42501).

`subscribers.js` ve `events.js` taslak/katalogdur; outbox uygulanınca bağlanacak.
