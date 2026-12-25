# Adım 45 — Kalite hedefleri (K-133)
## Akış
1. **Hedef:** yıl, ölçü, hedef değer, sorumlu. Programın hesapladığı ölçüden yılda tek geçerli hedef olur. Yıl, ölçü ve birim sonradan değişmez; yanlışsa iptal edilip yenisi açılır.
2. **Hesap:** sevk komutu, sevk yılının etkin hedeflerini aynı transaction'da yeniden hesaplar (`objective_checks`, değiştirilemez). Hedef eklenince, hedef değer değişince ve "Şimdi hesapla" ile de yazılır. Veri yoksa sonuç boştur; tuttu / tutmadı denmez.
3. **Tutmazsa:** `objective_misses` kaydı açılır ve Kalite ana ekranına düşer. Neden ve yapılacak zorunludur; açıklanmadan hedef kapatılamaz ve DÖF açılamaz. Hedef yeniden tutunca kayıt biter, sonraki tutmamada yenisi açılır.
4. **Kapanış:** yıl sonunda notla kapatılır; iptal edilen hedef YGG'de sayılmaz.

## Ölçüler (yıl başından itibaren)
- Zamanında teslim: termininde giden / termini olan sevkiyat.
- Hatalı parça: UYG adedi (müşteri iadesi hariç) / işlenen parça. İş emri başına en yüksek adımın adedi alınır, parça her adımda yeniden sayılmaz; reddedilen ilk parça eklenir.
- Müşteri iadesi: iade adedi / sevk edilen adet.
- Tedarikçi puanı: yılın tamamlanan değerlendirmelerinin ortalaması.

## Uçlar (`/api/v1/quality/objectives`)
`GET /`, `/staff`, `/:id` (`quality.objectives.read`); `POST /`, `/:id/actions/update|record-result|recalculate|close|cancel` (`manage`); `/:id/actions/explain` (`explain`).

## Sınırlar
- Tedarikçi değerlendirmesi, iade ve uygunsuzluk sonucu hemen değil, sonraki sevkiyatta ya da "Şimdi hesapla" ile yansır.
- DÖF kapanınca hedef kaydı kendiliğinden değişmez; hedef yalnız sonucuyla tutar.
