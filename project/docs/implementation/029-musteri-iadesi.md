# Adım 29 — Müşteri iadesi (K-115)
18 Aralık 2026 • Durum: **uygulandı** (kod + `neondb_test` entegrasyon testi). Canlı Neon'a migration `20261218000400-sales-returns` gönderimden önce uygulanır.

Kaynak: ADMASOL kod ve modül incelemesi, Bölüm 4 / Satış: `/sales/returns` 501 idi.

## Kararlar (18 Aralık 2026, kullanıcı)
- Akış: **kayıt → teslim al → kalite kararı**.
- Kalite kararı: **uygunsuzluk raporu açılsın** (mevcut UYG akışı, K-049).
- İade edilen adet: **yeniden sevk edilebilir**; sipariş tamamlandıysa yeniden açılır.
- Yetki: **giriş kalite açar ve teslim alır, kararı kalite verir**.

## Kurallar
- Kayıt yalnız **sevk edilmiş** sevkiyattan (`SHIPMENT_NOT_SHIPPED`). Sevkiyatın iptal edilmemiş iadelerinin toplamı sevk adedini aşamaz (`RETURN_QUANTITY_EXCEEDS`).
  Gerekçe zorunlu, müşteri iade no (RMA) isteğe bağlı. Numara `IAD-YYYY-NNNN`. Sevkiyat kalemsiz olduğundan iade başına tek sevkiyat.
- Teslim alma: hesaba bağlı **kalite bölümü personeli** (`QUALITY_STAFF_ACCOUNT_REQUIRED` / `QUALITY_STAFF_REQUIRED`); tarih sevk tarihinden önce olamaz.
  - İş emrinin **iade adımına** (sevkiyat adımından önceki, yoksa son miktarlı ve yan olmayan adım) `customer_return` kaynaklı UYG açılır (ayar / adet kaydı yok).
  - Sipariş satırı `completed` ise `open`, sipariş `completed` ise `confirmed` olur (audit'te `order_line_reopened`, `order_reopened`).
- Karar: Uygunsuzluklar / atölye kalite uçları (PIN'li kalite personeli, `quality.inspections.decide`): hurda / yeniden işlem (kontrol sonrası kabul adedi) / olduğu gibi kullan (sapma no).
  Kurtarılan adet iade adımının sağlamına eklenir → sevkiyat hesabında yeniden sevk edilebilir (Sevkiyat → hazır listesi).
- Kapatma: UYG kapanmadan olmaz (`NONCONFORMANCE_NOT_CLOSED`). İş emri tamamlanmışsa, açık sevkiyat / iade yoksa ve sevk edilecek adet kalmadıysa satır (bütün satırlar bittiyse sipariş) yeniden tamamlanır.
  Kurtarılan adet sevk edilince satır sevkiyat akışında kapanır.
- İptal: yalnız teslim alınmamış (`registered`) kayıt, gerekçeli.
- Hurdaya ayrılan adedin yerine yeni üretim bu akışta yok (yeni sipariş / iş emri).

## Uçlar (`/api/v1/sales/returns`)
| Uç | İzin |
|---|---|
| `GET /` (`status`: open / closed / cancelled / all, `q`, `shipment_id`, sayfalı), `GET /:id` | `sales.returns.read` |
| `GET /shipments?q` (iade edilebilir sevk edilmiş sevkiyatlar, en çok 50) | `sales.returns.create` |
| `POST /` `{shipment_id, quantity, reason, customer_reference}`, `POST /:id/actions/cancel` `{version, reason}` | `sales.returns.create` |
| `POST /:id/actions/receive` `{version, received_on, note}`, `POST /:id/actions/close` `{version}` | `sales.returns.receive` |

Audit: `sales.return.registered|received|closed|cancelled`; UYG `quality.nonconformance.opened` (kaynak `customer_return`).

## Ekran
Kalite → **Müşteri iadeleri**: liste (durum, arama), "+ İade kaydı" (iade edilebilir sevkiyat arama → adet, gerekçe, RMA), ayrıntı (UYG durumu ve kararı,
"Uygunsuzluklara git"), Teslim al / İadeyi kapat / İptal. UYG listelerinde kaynak "Müşteri iadesi".

## Testler
`tests/integration/shop-floor.test.js` → "Customer returns": izinler; kayıt kuralları (sevk edilmemiş, olmayan sevkiyat, adet aşımı, gerekçe, bilinmeyen alan), tekrar istek;
iptal adedi serbest bırakır; teslim almada personel / tarih / sürüm denetimi, UYG (kaynak, adım, adet), satır ve siparişin yeniden açılması; UYG kapanmadan kapatma reddi;
yeniden işlemle 2 adet kurtarma → yeniden sevk → satır ve sipariş tamamlanır; hurda kararında kapatma satırı yeniden tamamlar; süzgeçler ve audit.
