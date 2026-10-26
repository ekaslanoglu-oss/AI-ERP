# Operatör vardiya ve canlı üretim

Durum: PLANLANDI. Dosyalar kodlama yerlerini ve sözleşmelerini tanımlar. Canlı endpoint yoktur.

Schema: `mes`. Faz: `V1` (kaynakların kendi fazları farklı olabilir).

Kaynaklar: `shifts`, `assignments`, `operation-runs`, `production-reports`, `downtime`, `machine-state`, `oee`, `sync-conflicts`.

İş kuralları için docs/v3/module-guide.md; eylem/izinler için contract.json; tablo alan ve FK için docs/v3/catalogs/tables.json; ekranlar için docs/v3/catalogs/screens.json.

Diğer modüle yalnız index.js servis kapısından eriş. Çapraz transaction workflow tarafından yönetilir. Model erişimi yalnız sahibi repository'de. İzin kontrolü bitmeden route mount edilmez. Tamamlanma: gerçek model+migration+service+API+ekran+yetki+audit/outbox+bağımlı etkiler+kabul testi.
