# Adım 42 — Şüpheli malzeme (K-128)
24 Aralık 2026 • Durum: **uygulandı**. Canlı Neon'a migration `20261224000100-suspect-material` gönderimden önce uygulanır.
(Adım 40–41 ve K-126 / K-127 numaraları `ekim-calisma` dalında kullanılıyor.)

## Kararlar (kullanıcı)
- Kayıt depodaki malzeme partisi ve dışarıdan hazır gelen parça için açılır (1b).
- Kayıt açılınca malzeme kendiliğinden kilitlenir (2a).
- Malzemenin gittiği iş emirleri listelenir ve sevkiyatları durur (3b).
- "Sahte" çıkan malzeme hurdaya ayrılıp imha edilir; tedarikçiye iade seçeneği yoktur (4a).
- Müşteri / tedarikçi bildirimi elle yazılır (5a).

## Kurallar
- `SML-YYYY-NNNN`; inceleniyor → gerçek / sahte. Hedef başına tek geçerli kayıt; "gerçek" çıkandan sonra yenisi açılabilir.
- Parti her durumda seçilebilir (GKK bekleyen, tamamı kullanılmış, reddedilmiş). Hazır parça: yarı mamul depoya alınmış, "Parça siparişi" adımından gelen parça. GKK bekleyen hazır parça için kayıt açılmaz (GKK reddeder).
- Kilit kalite blokajıdır (K-121). Hedefte blokaj varsa o kullanılır ve "gerçek" kararında sürer. Açık kaydın blokajına blokaj ekranından karar verilemez (`HOLD_IN_SUSPECT_CASE`).
- Etkilenen iş emirleri her seferinde hesaplanır: partide çıkışı iadesinden fazla olanlar, hazır parçada üretime verilen adet varsa kendi iş emri. Malzemenin tamamı iade edilirse iş emri listeden düşer.
- Sevk engeli kalite onayında ve sevkte (`SUSPECT_MATERIAL`). Sevkiyat hazırlanabilir. Sevk edilmiş olanlar ayrıntıda gösterilir.
- Gerçek: kilit kalkar, parti önceki durumuna döner (GKK bekliyorsa yine bekler). Sahte: parti reddedilir, kalan hurdaya ayrılır (K-125; hurda alanı ve imha Hurda ekranında); hazır parçada kalan için UYG açılır ve hurda kararı aynı işlemde verilir. Açık ayırma (`LOT_RESERVED`) ya da zimmet (`LOT_ON_LOAN`) önce kaldırılır. Kararı kaliteye bağlı personel verir.
- **Varsayım:** "sahte" kararından sonra engel kendiliğinden kalkmaz; kalite her iş emri için gerekçeyle kaldırır (`clear-work-order`). Aksi hâlde iş emri bir daha sevk edilemezdi.
- Bildirim: müşteri / tedarikçi / diğer, ad, gün (ileri olamaz), not; silinmez.
- İzinler: `quality.suspect-material.read`, `.create` (kayıt + bildirim), `.decide` (karar + engel kaldırma).

## Birlikte düzeltilen hata
Hazır gelen parçada depodayken reddedilen adet (K-121 blokaj reddi) üretime verilmiş gibi sayılıyor, sonraki adıma ve sevk edilebilir adede giriyordu (100 gelen, 60 verilen, 40 reddedilen → 100). `computeFlow` artık reddedileni düşer.

## Testler
`tests/integration/suspect-material.test.js` (izin, doğrulama, eşzamanlı açma, tekrar istek, kilit, sevk engeli, iade, gerçek / sahte, hurda, engel kaldırma, bildirim, GKK öncesi parti, var olan blokaj, ayırma, hazır parça, audit) ve birim `suspect-material`.
