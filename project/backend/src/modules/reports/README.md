# Raporlar

Uygulanan (K-137): `GET /reports/standard/:rapor?from=&to=` (`delivery`, `production`, `quality`, `suppliers`, `stock`). Salt okunur; Excel ve yazdırma tarayıcıda hazırlanır.

- İzin: beşi için `reports.standard.read`. Üretim raporunda kişi dökümü ayrıca `reports.production-people.read` ister.
- Hesap kaydın sahibi olan modülün `report.js` dosyasındadır. Kalite sayıları YGG'nin, oranlar kalite hedeflerinin, tedarikçi oranları yıllık değerlendirmenin hesabıdır.
- Sütun adları ve sırası tek yerdedir: `frontend/src/features/reports/definitions.js`.
- Tablo başına en çok 5000 satır; fazlası varsa ekranda yazar.

Planlanan: saklanan rapor işleri (`contract.json`).
