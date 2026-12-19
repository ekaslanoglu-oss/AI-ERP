# Adım 34 — CMM sütun eşleme (K-120)
19 Aralık 2026 • Durum: **uygulandı**. Canlı Neon'a migration `20261219000300-column-mappings` gönderimden önce uygulanır.

## Kararlar (kullanıcı)
- CMM raporundaki değerler atölyede tek tek yazılmasın; rapordan ölçü alanlarına dolsun.
- Rapor dosya seçerek **ve** yapıştırarak girer; dosya saklanmaz (Q08 bekliyor).
- Şablon rapor biçimine göre (parçaya göre değil).
- Eşleşme balon no sütunuyla. Her rapor tek parça.
- .xlsx doğrudan seçme: kullanıcı "bilmiyorum" dedi → şimdilik yok (CSV / TXT dosyası ya da Excel'den kopyala-yapıştır). Gerekirse SheetJS eklenir.

## Kurallar
- Şablon: ad (tekil, büyük/küçük harf farkı sayılmaz), yazılım, ayırıcı (otomatik / sekme / noktalı virgül / virgül), ondalık (virgül / nokta), başlık satırı (1–50 ya da yok), balon no ve değer sütunu, balon öneki, not, etkin.
- Başlık satırı varsa sütunlar başlık adıyla (büyük/küçük harf farkı sayılmaz), yoksa 1–99 numarayla (`COLUMN_NUMBER_REQUIRED`). İki sütun aynı olamaz (`SAME_COLUMN`).
- Silinmez, pasife alınır. Tablet yalnız etkin şablonları görür (atölye personel listesi `cmm_mappings`).
- Tablette: şablon seç → dosya (en çok 2 MB) ya da yapıştır → eşleşen, raporda olmayan, adımda olmayan, nitel, sayı olmayan ve tekrarlı balonlar gösterilir → "Değerleri forma yaz". İlk parça ölçümünde forma yazar; adet kaydında yeni parça satırı ekler (parça no düzeltilebilir). Kayıt olağan atölye komutuyla gider, sunucu ölçümleri yine doğrular.
- İzinler: `quality.column-mappings.read`, `quality.column-mappings.manage`.

## Testler
`tests/integration/column-mappings.test.js`: migration ve izinler, doğrulama, tekrar istek, ad çakışması (eşzamanlı da), DB kısıtı, liste / ayrıntı / filtre, sürüm çakışması, pasife alma, audit, atölye listesinde yalnız etkin şablon. Birim: `column-mappings`. Frontend: `tests/cmm-import.test.js` (ayırıcı, tırnak, ondalık, önek, başlık / numara, eşleşme özetleri).
