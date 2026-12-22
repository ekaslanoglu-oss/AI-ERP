# Adım 36 — Müşteri / denetçi muayenesi (K-122)
21 Aralık 2026 • Durum: **uygulandı**. Canlı Neon'a migration `20261221000100-customer-inspection` gönderimden önce uygulanır.

## Kararlar (kullanıcı)
- Yalnız müşteri / denetçi muayenesi; GKK, kontrol adımı ve FAI yeterli (19 Aralık).
- İş emrine bağlı; özet + örnek parça başına balon ölçüleri; reddedilen adet için UYG kendiliğinden.
- Şart sipariş kaleminde işaretlenir; her sevkiyat için ayrı kabul gerekir.
- Ayrı kayıt değil, sevkiyattaki mevcut "ana yüklenici denetimi" adımı genişler; kalemde şart yoksa adım atlanır (21 Aralık).

## Kurallar
- `sales.order_lines.customer_inspection_required` (varsayılan `false`): taslak güncellemede ve onaylı kalemin "Bilgiler" formunda değişir; değişiklik audit'e yazılır. Tekliften gelen kalemde yok.
- Sevk: kalite onaylı (`approved`) sevkiyat, kalemde şart yoksa doğrudan sevk edilir; şart varsa `INSPECTION_REQUIRED` (409). Şart sevk anında kalemden okunur.
- Denetim (`/sales/shipments/:id/actions/inspect`, izin `quality.inspections.decide`): sonuç kabul / ret, isteğe bağlı `rejected_quantity` ve `measurements` (en çok 2000; `{characteristic_id, piece_no, value | attribute_ok}`; balon + parça tekil, `DUPLICATE_MEASUREMENT`). Ölçü iş emrinin ölçüsü ve türüne uygun olmalı (`INVALID_CHARACTERISTIC`, hiçbir şey kaydedilmez). Sonuç (geçti / kaldı) DB'de limitlerle hesaplanır; tolerans dışı değer de saklanır.
- Reddedilen adet ≤ sunulan (`REJECTED_QUANTITY_EXCEEDS`); kabulde hepsi reddedilemez (`ALL_REJECTED_USE_REJECT`). Ret veya reddedilen adet gerekçe ister (`REASON_REQUIRED`).
- Reddedilen adet: UYG (kaynak `customer_inspection`, tespit eden kaydedenin personeli; yoksa `STAFF_ACCOUNT_REQUIRED`) iade adımına açılır, `computeFlow` sağlamdan düşer. Kabulde `quantity` = sunulan − reddedilen (`presented_quantity` sunulanı tutar); retle kayıt kapanır. İki durumda da kalan sevk edilebilir adet doğru kalır (çift düşüm yok).
- Kilit sırası: iş emri → sevkiyat (sevk ve atölye ile aynı).
- Ekran: Siparişler (kalemde "Müşteri muayenesi" kutusu), Sevkiyat (muayene formu: reddedilen adet, parça × balon tablosu, anlık geçti/kaldı rengi; ayrıntıda ölçüler ve UYG numarası). UYG ekranlarında kaynak "Müşteri muayenesi".

## Testler
`tests/integration/customer-inspection.test.js`: migration, kalem şartı (taslak / onaylı, geçersiz değer, audit), şartlı sevk engeli, form balonları, hatalı girdi (hiçbir şey yazılmaz), personel kaydı, yetki, kabul + kısmi red (UYG, adım sayıları, sevk edilebilir, ölçüler, audit), tekrar istek, eşzamanlı ikinci denetim, ret + kısmi red, şartsız kalemde doğrudan sevk. `shop-floor.test.js` sevk engeli şartlı kaleme göre güncellendi. Birim: `customer-inspection` (girdi, kalem bayrağı, `computeFlow`).
