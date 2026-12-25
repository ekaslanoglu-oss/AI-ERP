# Kontrol uygunsuzluk ve kalite yönetimi

Durum: **UYGULANDI** (`inspections` hariç). Bağımsız `/quality/inspections` ucu 501 döner; muayene sevkiyat ekranında yapılır (K-122). `documents` için dosya yükleme `FILE_STORAGE_DIR` tanımlıysa açıktır (K-130). Ayrıca kalite hedefleri (`objectives.js`, K-133).

Schema: `quality`. Faz: `V1` (kaynakların kendi fazları farklı olabilir).

Kaynaklar: `control-plans`, `inspections`, `fai-reports`, `nonconformances`, `holds`, `scrap`, `corrective-actions`, `cmm-programs`, `column-mappings`, `documents`, `audits`, `risks`, `management-reviews`, `suspect-material`.

İş kuralları için docs/v3/module-guide.md; eylem/izinler için contract.json; tablo alan ve FK için docs/v3/catalogs/tables.json; ekranlar için docs/v3/catalogs/screens.json.

Diğer modüle yalnız index.js servis kapısından eriş. Çapraz transaction workflow tarafından yönetilir. Model erişimi yalnız sahibi repository'de. İzin kontrolü bitmeden route mount edilmez. Tamamlanma: gerçek model+migration+service+API+ekran+yetki+audit/outbox+bağımlı etkiler+kabul testi.
