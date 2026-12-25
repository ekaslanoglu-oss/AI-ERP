# Stok lot hareket rezerv ve cihaz

Durum: **UYGULANDI**. Stok kartları, türler, lot / GKK, rezervasyon, çıkış ve hareketler `stock.js`; depo, sayım, transfer `documents.js`; ölçü birimi, kalibrasyon, takım zimmeti ve ömrü `tools.js`; yarı mamul `semi-finished.js`; bitmiş ürün `finished-goods.js`.

Schema: `stock`. Faz: `V1` (kaynakların kendi fazları farklı olabilir).

Kaynaklar: `items`, `units`, `warehouses`, `locations`, `lots`, `movements`, `reservations`, `material-issues`, `stocktakes`, `transfers`, `instruments`, `calibrations`, `tool-loans`, `tool-life`.

İş kuralları için docs/v3/module-guide.md; eylem/izinler için contract.json; tablo alan ve FK için docs/v3/catalogs/tables.json; ekranlar için docs/v3/catalogs/screens.json.

Diğer modüle yalnız index.js servis kapısından eriş. Çapraz transaction workflow tarafından yönetilir. Model erişimi yalnız sahibi repository'de. İzin kontrolü bitmeden route mount edilmez. Tamamlanma: gerçek model+migration+service+API+ekran+yetki+audit/outbox+bağımlı etkiler+kabul testi.
