# Tedarik satın alma ve mal kabul

Durum: **UYGULANDI**. Talep, sipariş, tedarikçi, teklif, değerlendirme, sertifika ve proses onayı. Mal kabul stock modülündedir (`/stock/lots/receive`); buradaki bağımsız mal kabul ucu 501 döner.

Schema: `purchasing`. Faz: `V2` (kaynakların kendi fazları farklı olabilir).

Kaynaklar: `suppliers`, `supplier-approvals`, `evaluations`, `requests`, `supplier-quotes`, `orders`, `goods-receipts`.

İş kuralları için docs/v3/module-guide.md; eylem/izinler için contract.json; tablo alan ve FK için docs/v3/catalogs/tables.json; ekranlar için docs/v3/catalogs/screens.json.

Diğer modüle yalnız index.js servis kapısından eriş. Çapraz transaction workflow tarafından yönetilir. Model erişimi yalnız sahibi repository'de. İzin kontrolü bitmeden route mount edilmez. Tamamlanma: gerçek model+migration+service+API+ekran+yetki+audit/outbox+bağımlı etkiler+kabul testi.
