# Adım 35 — Kalite blokajı (K-121)
19 Aralık 2026 • Durum: **uygulandı**. Canlı Neon'a migration `20261219000400-quality-holds` gönderimden önce uygulanır.

## Kararlar (kullanıcı)
- Kilitlenenler: depodaki malzeme lotu, yarı mamul depo, sevk edilecek parçalar (iş emri / atölye değil).
- Kilidi kalite açar, kararıyla: serbest / red.
- Red: lot reddedilir; parçada hatalı adet için UYG açılır, o adet sevk edilebilirden düşer, kalan serbest.
- Kilitte neden zorunlu; kilitleyen ve zaman kendiliğinden; son tarih yok (kullanıcı "bilmiyorum" dedi, öneri kabul edildi).

## Kurallar
- `BLK-YYYY-NNNN`; hedef başına tek etkin blokaj (`HOLD_EXISTS`, eşzamanlı istekte de).
- Lot: yalnız serbest lot kilitlenir (`LOT_NOT_RELEASED`). Lot durumu `held` olur → mevcut "serbest değil" denetimleri (ayırma, çıkış, belge, takım) kendiliğinden durdurur; stok kartında karantina sütununda görünür. Serbest → `released`; red → `rejected` (açık ayırma varsa `LOT_RESERVED`). Hareket defterinde GKK kararı serbest olarak kalır.
- Yarı mamul: raftaki kalanın tamamı kilitlenir; üretime verme `QUALITY_HOLD`. Red adedi ≤ kalan; `wip_lots.rejected_quantity` artar (raftan düşer, depoda bekleyenden çıkar), UYG dış proses adımına açılır (sağlamdan düşer), adımlar yeniden değerlendirilir.
- Sevk: adet ≤ sevk edilebilir − sevkiyata ayrılan (`QUANTITY_EXCEEDS_SHIPPABLE`); etkin blokaj adedi production `shippableTotals`'ta düşer (sevkiyat ve iade aynı hesabı kullanır). Red adedi ≤ blokaj adedi; UYG iade adımına (sevkiyattan önceki miktarlı adım) açılır, sağlamdan düşer; UYG'de "olduğu gibi kullan / yeniden işlem" kurtarılan adedi geri getirir.
- UYG için kullanıcıya bağlı kalite personeli gerekir (`QUALITY_STAFF_ACCOUNT_REQUIRED` / `QUALITY_STAFF_REQUIRED`).
- Karar notu zorunlu; sürüm denetimi; karar bir kez (`HOLD_NOT_ACTIVE`).
- Kilit sırası: iş emri → blokaj → hedef (yarı mamul çıkışı ve sevkiyatla aynı).
- İzinler: `quality.holds.read`, `quality.holds.create` (adaylar ucu dahil), `quality.holds.release`.

## Testler
`tests/integration/quality-holds.test.js`: migration, lot (eşzamanlı kilit, tekrar istek, ayırma engeli, serbest, ikinci kilit, ayırma varken red engeli, red), yarı mamul (üretime verme engeli, hatalı adet, UYG kaynağı, adım sayıları, kalanın verilmesi), sevk (adet sınırı, sevk edilebilirden düşme, kısmi red, serbest), yetki, audit sırası. Birim: `quality-holds` (girdi, `computeFlow` red / kurtarma).
