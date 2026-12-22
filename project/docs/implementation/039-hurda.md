# Adım 39 — Hurda (K-125)
22 Aralık 2026 • Durum: **uygulandı**. Canlı Neon'a migration `20261222000300-scrap` gönderimden önce uygulanır.

## Kararlar (kullanıcı)
- Kayıt UYG'de "hurda" kararıyla kendiliğinden açılır; depodaki malzeme elle de hurdaya ayrılabilir (1a).
- Adımlar: hurdaya ayrıldı → hurda alanına konuldu → imha edildi (kim, ne zaman, nasıl); imha edilmeden kayıt kapanmaz (2a; AS9100 8.7.1).
- Stoktan hurdaya ayrılan parti stoktan kendiliğinden düşer (3a).
- Hurda satışı kaydedilir: gün, hurdacı, kilo, metal (4a).
- Rapor: ay ay adet ve tutar; nedene, tezgâha ve parçaya göre (5a).

## Kurallar
- UYG kaynaklı kayıt: hurda kararında raporun bütün adedi; yeniden işlem kapanışında kabul edilmeyen adet (**varsayım**: kurtarılamayan adet hurdadır). Rapora tek kayıt. Neden UYG'den. Bu migration'dan önceki hurda kararları için geriye dönük kayıt açılmaz.
- Stok kaynaklı kayıt: parti (her durumda), adet, isteğe bağlı neden (hurda nedenleri listesi), açıklama zorunlu. Parti kilitlenir; adet bakiyeyi aşamaz (`INSUFFICIENT_STOCK`), serbest partide tahsisli (rezervasyon + zimmet) adedin altına inilmez (`STOCK_RESERVED`). `stock.movements` 'scrap' (eksi) hareketi yazılır; hareket defterinde "Hurda".
- Hurda alanı: yer + koyan etkin personel; yalnız "hurdaya ayrıldı"dan (`SCRAP_NOT_SEGREGATED`). İmha: gün (bugünden ileri ve kayıttan önce olamaz), yöntem (kesildi / ezildi / boyandı / diğer; diğer not ister), yapan etkin personel; yalnız hurda alanındaki kayıt (`SCRAP_NOT_QUARANTINED`). İmha edilen kayıt değişmez (maliyet hariç). Kayıt iptal edilmez (**varsayım**; yanlış stok hurdası sayım düzeltmesiyle geri alınır).
- Maliyet (adet başı): stok partisinde satın alma sipariş kaleminin fiyatı; UYG'de iş emrine çıkılan malzemenin satın alma fiyatı / iş emri adedi (bütün hareketlerin fiyatı biliniyor ve tek para birimiyse). Bilinmiyorsa boş; elle girilir / düzeltilir (`cost_source` manual).
- Hurda satışı (`HST-YYYY-NNNN`): gün (ileri olamaz), alıcı, metal (alüminyum, çelik, paslanmaz, titanyum, bakır / pirinç, diğer), biçim (talaş / parça / karışık), kilo, isteğe bağlı tutar + para birimi, belge no, not. Silinmez; gerekçeyle iptal.
- Rapor: kaydın açıldığı ay (İstanbul); varsayılan son 12 ay, en çok 36. Toplam, aylar, kaynak, neden, tezgâh (UYG'nin ayarı ya da adet kaydının ayarı), parça / stok kalemi (en çok 20); tutar para birimine göre ayrı, maliyeti bilinmeyen kayıt ayrıca sayılır. Satışlar ay ve metale göre.
- İzinler: `quality.scrap.read`, `quality.scrap.manage` (stoktan hurda, hurda alanı, imha, maliyet), `quality.scrap.sales`.

## Testler
`tests/integration/scrap.test.js`: migration (tablolar, izinler, foundation, kaynak kısıtı), UYG hurda kararı / yeniden işlem reddi kayıt açar, diğer kararlar açmaz, rapora tek kayıt; stoktan hurda (hatalı girdi, yetersiz bakiye, tekrar istek, kısa yanıt, 'scrap' hareketi ve defter, eşzamanlı iki hurda bakiyeyi aşamaz), akış (sıra, pasif personel, sürüm, ileri / önceki gün, diğer yöntem notu, yetki), elle maliyet, satış (hatalı girdi, yetki, iptal), rapor (aylar, kaynak, neden, tezgâh, parça, para birimine göre tutar, satış özeti, aralık denetimi) ve audit izi. Birim: `scrap`. Satın alma fiyatından otomatik maliyet yolu entegrasyon testinde yalnız "fiyat yok → boş" durumuyla denendi.
