# Genel arama

Uygulanan (K-135): `GET /search/search?q=`. Üst çubuktaki kutu kayıtları numara, kod, parça, müşteri ve benzeri alanlardan bulur.

- Büyük / küçük ve Türkçe harf farkı yoktur (`ORNEK` = `örnek`); birden çok kelimede hepsi geçmelidir. En az 2 harf.
- Ayrı izin yoktur: kişi, açabildiği kayıt türlerinde arar. Fiyat ve vergi / kimlik numarası aranmaz.
- Yeni kayıt türü: modülün `search.js` dosyasına okuyucu, `sources.js`'e izinleriyle satır, ekranda `frontend/src/features/search/index.js` listesine ad ve ekran.

Planlanan: kayıtlı süzgeçler (`contract.json`).
