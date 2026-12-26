# Adım 50 — Raporlar (K-137, 26 Aralık 2026)

- Menü: Raporlar → Termin, Üretim, Kalite, Tedarikçi, Stok. Açılışta içinde bulunulan ay gelir; hazır dönemler ve elle tarih seçimi var.
- `GET /api/v1/reports/standard/:rapor?from=&to=` → `{report,from,to,generated_at,summary,tables:{ad:{rows,truncated}}}`. İki gün de dahildir (İstanbul). Tek anlık görüntüden okunur.
- İzinler: `reports.standard.read`; kişi dökümü için ayrıca `reports.production-people.read` (izin yoksa sorgu çalışmaz, yanıtta tablo olmaz).
- Hesaplar her modülün `report.js` dosyasında, ortak parçalar `core/report.js`'te. Kalite hedeflerinin formülleri yıl yerine dönem alır oldu (`periodFigure`); sonuçları değişmedi.
- Excel gerçek `.xlsx`'tir (`features/reports/xlsx.js`, yeni bağımlılık yok); özet ve her tablo ayrı sayfadadır. Yazdırma yatay A4.
- Sütun ve başlık değişikliği yalnız `features/reports/definitions.js` içinde yapılır; yeni alan gerekiyorsa ilgili `report.js`'e de eklenir.

Bekleyen: elle hazırlanan raporlar (29 Aralık) gelince sütunların karşılaştırılması. Yapılmadı: zamanlanmış / e-postayla giden rapor.
