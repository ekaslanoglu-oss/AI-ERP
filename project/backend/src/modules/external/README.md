# Fason sevk dönüş ve e-posta

Durum: **UYGULANDI** (`unmatched-emails` hariç). Gönderim, dönüş, GKK ve kayıp kapatma `dispatches.js`; dış proses siparişleri ve tedarikçiye giden e-posta K-114. Gelen e-posta eşleştirme karar bekliyor (Q11); ucu 501 döner.

Schema: `external`. Faz: `V1_KOSULLU` (kaynakların kendi fazları farklı olabilir).

Kaynaklar: `process-types`, `orders`, `dispatches`, `receipts`, `emails`, `unmatched-emails`.

İş kuralları için docs/v3/module-guide.md; eylem/izinler için contract.json; tablo alan ve FK için docs/v3/catalogs/tables.json; ekranlar için docs/v3/catalogs/screens.json.

Diğer modüle yalnız index.js servis kapısından eriş. Çapraz transaction workflow tarafından yönetilir. Model erişimi yalnız sahibi repository'de. İzin kontrolü bitmeden route mount edilmez. Tamamlanma: gerçek model+migration+service+API+ekran+yetki+audit/outbox+bağımlı etkiler+kabul testi.
