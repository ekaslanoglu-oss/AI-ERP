# Adım 30 — Parça revizyonu, standart rota, reçete (K-116)
18 Aralık 2026 • Durum: **uygulandı** (kod + `neondb_test` entegrasyon testi). Canlı Neon'a migration `20261218000500-part-revisions-routings-boms` gönderimden önce uygulanır.

Kaynak: ADMASOL kod ve modül incelemesi, Bölüm 4 / Üretim: `/production/part-revisions` (komutlar), `/routings`, `/boms` 501 idi.

## Kararlar (18 Aralık 2026, kullanıcı)
- Revizyon: **taslak → yayında → geçersiz**; yeni revizyon yayınlanınca eskisi geçersiz olur; geçersiz revizyonla yeni sipariş / iş emri açılamaz (engel).
- Rota: **revizyona bağlı standart rota**; iş emri hazırlığında şablon kaynağı, "önceki iş emri" kopyası da kalır.
- Reçete: **revizyon başına malzeme satırları** (stok kartı + parça başı miktar); iş emrinde ihtiyaç ve malzeme isteğine öneri.
- Adım atla / aktar: kullanıcı "bilmiyorum" dedi → uygulanmadı, **Q15** açık; uç 501.

## Varsayım (kullanıcıya bildirildi)
- Siparişte yazılan yeni revizyon (K-032) kendiliğinden **yayında** açılır ve eski revizyonu geçersiz **kılmaz**; geçersiz kılma yalnız elle yayınla / geçersiz kıl ile olur.
  Mevcut (migration öncesi) bütün revizyonlar `released` sayılır.

## Kurallar
- Revizyon açma: etkin parça, aynı revizyon olamaz (`DUPLICATE_REVISION`; boş = revizyonsuz). Yalnız taslak düzenlenir / yayınlanır (`REVISION_NOT_DRAFT`).
- Yayın: parça satırı kilitlenir; yayındaki diğer revizyonlar `obsolete` (gerekçe "X revizyonu yayınlandı.", audit `production.part-revision.obsoleted`).
- Geçersiz kılma: taslak veya yayında, gerekçe zorunlu. Açık iş emirleri sürer (planda uyarı). Sipariş onayında taslak → `PART_REVISION_NOT_RELEASED`, geçersiz → `PART_REVISION_OBSOLETE`.
- Rota: revizyon başına tek (`ROUTING_EXISTS`). Kaynak iş emri aynı revizyonda (`ROUTING_SOURCE_MISMATCH`) ve kayıtlı işlem sırası olmalı (`ROUTING_SOURCE_EMPTY`).
  Kopyada durum / zaman / ilk parça muafiyeti ve ölçü kimlikleri yok. Şablon (`source=routing`) "önceki iş emri" ile aynı süzgeçten geçer (pasif tür / tezgâh, takım, dış proses uyarıları).
- Reçete: revizyon başına tek (`BOM_EXISTS`), 1–100 satır, aynı malzeme iki kez olamaz, parça başı miktar > 0 (en çok 4 ondalık), takım türü malzeme olamaz;
  yeni eklenen malzeme etkin olmalı, listede olan pasifleşmiş malzeme kalabilir (`INVALID_BOM_ITEM`). Güncelleme tam listedir.
- Geçersiz revizyonun rotası / reçetesi değiştirilemez (`PART_REVISION_OBSOLETE`).
- Malzeme ihtiyacı: gereken = parça başı × iş emri adedi; istenen = iptal edilmemiş malzeme istekleri (`stock.requests`); kalan için iş emri ekranından istek açılır.

## Uçlar (`/api/v1/production`)
| Uç | İzin |
|---|---|
| `GET /part-revisions` (`part_id`, `status`, `q`), `GET /part-revisions/:id`, `GET /routings`, `GET /routings/:id`, `GET /boms`, `GET /boms/:id` | `production.parts.read` |
| `POST /part-revisions`, `…/:id/actions/update|release|obsolete` | `production.part-revisions.manage` |
| `POST /routings`, `…/:id/actions/update` | `production.routings.manage` |
| `POST /boms`, `…/:id/actions/update` | `production.boms.manage` |
| `GET /work-orders/:id/material-requirements` | `production.work-orders.read` |
| `GET /work-orders/:id/plan-template?source=routing` | `production.work-orders.update` |

Plan yanıtına `part_revision {id, status, bom_id}` ve `routing {id, version, source_work_order_number, steps}` eklendi.

## Ekran
- Tanımlar → **Revizyon, rota, reçete**: liste (durum, arama), yeni revizyon (parça arama), düzenle / yayınla / geçersiz kıl, standart rota görünümü, reçete düzenleme (stok kartı arama).
- İş emri planı: "Standart rotayı uygula", "Standart rota olarak kaydet" (kayıtlı plan), geçersiz revizyon uyarısı, "Malzeme ihtiyacı (reçete)" ve "Malzeme isteği aç".

## Testler
- `tests/unit/part-engineering.test.js`: şemalar, rota kopyası, uç izinleri, 501 / 404.
- `tests/integration/shop-floor.test.js` → "Part revisions, standard routing and BOM (K-116)": yetki, taslak / tekrar istek / sürüm, taslakla onay reddi, yayında eskisinin geçersiz olması,
  geçersizle onay reddi, rota kaynağı kuralları ve şablon, rota güncelleme, reçete kuralları ve ihtiyaç hesabı, pasif malzeme, geçersiz kılma sonrası kilit, audit.
