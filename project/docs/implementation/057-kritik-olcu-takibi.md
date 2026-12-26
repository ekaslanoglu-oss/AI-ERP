# Adım 57 — Kritik ölçü takibi ve kritik parça (K-145, 26 Aralık 2026; AS9100 8.1.3, 8.5.1)

Kullanıcı "her parçada" ölçümü istemedi; "kaç parçada bir" kuralı ve sıklığın değiştirilebilir olması istendi.

- Sıklık üç yerde: sistem ayarı `critical_measure_interval` (varsayılan 5, 1–1000), balon listesi satırı ve iş emri ölçüsü (`key_interval`). Boş bırakılan sıklık iş emri kaydedilirken ayardaki değerle yazılır; ayar sonradan değişse de iş emri değişmez.
- Kural (`production/key-measurements.js`): adımda kaydedilen her "sıklık" kadar sağlam parça için (başlayan grup dahil) en az bir geçer ölçüm. Fazla ölçüm sonraki kayda sayılır; tolerans dışı ölçüm ve iptal edilen kaydın ölçümü sayılmaz; bir kayıt kendi sağlam adedinden fazlasını istemez. Eksikse adet kaydı yapılmaz (`KEY_MEASUREMENTS_MISSING`). Yalnız hatalı parça girilirse ölçüm istenmez.
- Tablet kaç parça ölçüleceğini yazar, satırları açar; eksikken Kaydet kapalıdır. Kritik ölçü ★ ile görünür (tablet, kumpas ölçüm formu).
- Balon listesindeki kritik ölçü hiçbir adımda kritik olarak yoksa üretime açarken uyarılır, engellenmez.
- `production.parts.is_critical`: parça kartında kutu; iş emirleri, atölye ve sevkiyatta kırmızı etiket. Engel koymaz.
- Migration `20261226000700-critical-measurements`: yalnız sütun ekler. Var olan iş emri ölçüleri işaretsiz kalır, eski kuralla biter.

Kalan: Excel'den yapıştırmada sıklık sütunu okunmaz (kritik işareti okunur, sıklık varsayılan olur). İlk parça ölçümü sıklık hesabına katılmaz.
Testler: `tests/integration/critical-measurements.test.js`, `tests/unit/key-measurements.test.js`, `frontend/tests/key-measurements.test.js`.
