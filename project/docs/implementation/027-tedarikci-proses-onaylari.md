# Adım 27 — Tedarikçi proses onay kayıtları (K-113)
18 Aralık 2026 • Durum: **uygulandı** (kod + `neondb_test` entegrasyon testi). Canlı Neon'a migration `20261218000200-supplier-approvals` gönderimden önce uygulanır.

Kaynak: ADMASOL kod ve modül incelemesi, Bölüm 4 / Satın alma "Bağımsız tedarikçi onay kayıtları" (`/purchasing/supplier-approvals` 501 idi; tasarım adayı "özel proses onayı").

## Kararlar (18 Aralık 2026, kullanıcı)
- Akış: **talep → onay → geri alma** (açan ve onaylayan ayrı izinler).
- Kanıt: **belge no + veren kurum** (sertifikalarla aynı; dosya eki dosya modülü gelince, Q08).
- Gönderimi engellesin mi: kullanıcı karar vermedi → **yalnız uyarı**, açık soru **Q14**. Dış proses gönderimi tedarikçinin genel onayına (K-075) bakmaya devam eder.

## Kurallar
- Kayıt: tedarikçi + **tedarikçi kartında seçili** dış proses türü (`PROCESS_TYPE_NOT_ON_SUPPLIER`), belge no (zorunlu), veren kurum, geçerlilik başlangıç ≤ bitiş, not.
- Durum: `pending` → `approved` (not isteğe bağlı) | `rejected` (gerekçe zorunlu); `approved` → `revoked` (gerekçe zorunlu). Kayıt içeriği değişmez; yenileme yeni taleptir.
- Onaylı kaydın günlük durumu: henüz başlamadı / geçerli / 30 gün içinde bitiyor / süresi geçti.
- Tedarikçi kartı (`process_types[].approval`): bugünü kapsayan onaylı kayıtların en geç bitişi → `approved` veya `expiring` (≤ 30 gün), yoksa `missing`; bekleyen talep sayısı.
- Varsayım: talebi açan kişi `approve` iznine sahipse kendi talebini onaylayabilir.
- Aynı anda onay ve ret: satır kilidi + sürüm; yalnız biri kazanır.

## Uçlar (`/api/v1/purchasing/supplier-approvals`)
| Uç | İzin |
|---|---|
| `GET /` (`status`, `supplier_id`, `process_type_id`, sayfalı), `GET /:id` | `purchasing.supplier-approvals.read` |
| `POST /` `{supplier_id, process_type_id, document_no, issuer, valid_from, valid_until, notes}` | `purchasing.supplier-approvals.create` |
| `POST /:id/actions/approve` `{version, note}` / `reject` `{version, reason}` | `purchasing.supplier-approvals.approve` |
| `POST /:id/actions/revoke` `{version, reason}` | `purchasing.supplier-approvals.revoke` |

Audit: `purchasing.supplier-approval.requested|approved|rejected|revoked`.

## Ekran
Satın alma → Tedarikçiler → ayrıntı: proses türü çiplerinde "onaylı (bitiş) / onay bitiyor / proses onayı yok" ve bekleyen talep; "Proses onayları" bölümünde liste,
"+ Proses onayı talebi", Onayla / Reddet / Geri al (izne göre).

## Testler
`tests/integration/supplier-approvals.test.js`: migration / izin / foundation; talep kuralları (tedarikçide olmayan tür, tarihler, belge no, bilinmeyen alan), tekrar istek;
izinlerin ayrılığı; eşzamanlı onay + ret; onay / ret / geri alma, kart uyarısı (geçerli → bitiyor), durum filtresi, audit; gönderim kararını değiştirmez.
