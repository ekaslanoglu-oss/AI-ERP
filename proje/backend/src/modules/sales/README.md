# Müşteri teklif sipariş sevkiyat

Durum: PLANLANDI. Dosyalar kodlama yerlerini ve sözleşmelerini tanımlar. Canlı endpoint yoktur.

Schema: `sales`. Faz: `V1` (kaynakların kendi fazları farklı olabilir).

Kaynaklar: `customers`, `customer-requirements`, `quotes`, `orders`, `shipments`, `returns`.

İş kuralları için docs/v3/module-guide.md; eylem/izinler için contract.json; tablo alan ve FK için docs/v3/catalogs/tables.json; ekranlar için docs/v3/catalogs/screens.json.

Diğer modüle yalnız index.js servis kapısından eriş. Çapraz transaction workflow tarafından yönetilir. Model erişimi yalnız sahibi repository'de. İzin kontrolü bitmeden route mount edilmez. Tamamlanma: gerçek model+migration+service+API+ekran+yetki+audit/outbox+bağımlı etkiler+kabul testi.
