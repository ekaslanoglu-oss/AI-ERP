# Adım 41 — OEE raporu (K-127)
22 Aralık 2026 • Durum: **uygulandı** (dal `ekim-calisma`). Canlı Neon'a migration `20261222000500-oee-permission` (yalnız izin) gönderimden önce uygulanır.

## Kararlar (kullanıcı, 22 Aralık)
- Planlı duruş kayıp sayılır (kullanılabilirliği düşürür; raporda plansızdan ayrı).
- Planlanan süre günün tamamı (24 saat); firma takvimi kullanılmaz.
- Ne iş ne duruş kaydı olan saatler performans kaybıdır (kullanıcıya iki seçeneğin etkisi örnekle gösterildi; "boşta" kaybı kullanılabilirliğe yazılmadı).
- Ayar: föydeki ayar süresi ideal süreye eklenir, föyü aşan ayar kayıptır.
- Görünüm: tezgâh, tezgâh grubu, firma toplamı, günlük eğilim.

## Hesap (`mes/oee.js`, saf `computeOee`)
- Planlanan: gün başına 24 saat; tezgâhın `created_at` anından ve şimdiden kırpılır.
- Duruş: `mes.downtime_logs` aralıkları, gün ve dönemle kırpılır; neden türüne göre planlı / plansız. Açık duruş şimdiye kadar.
- Çalışma = planlanan − duruş. Kullanılabilirlik = çalışma ÷ planlanan.
- İdeal: adet kaydı (iptal hariç) × föy `cycle_minutes` (adet ayarın tezgâhına, `recorded_at` gününe) + ayar başına föy `setup_minutes` (ayarın başladığı gün). Föyünde çevrim süresi olmayan adet `missing_cycle_quantity`.
- Performans = ideal ÷ çalışma (gerçek değer; %100'ü aşabilir). Kalite = sağlam ÷ (sağlam + hatalı). OEE = kullanılabilirlik × min(performans, 1) × kalite.
- Grup / firma / gün: süre ve adetler toplanır, oranlar toplamdan hesaplanır. Adetler 1/10000 birim BigInt.
- Yalnız etkin tezgâhlar (pasife alma anı kayıtlı değil).

## Uç ve ekran
- `GET /api/v1/mes/oee?from&to&machine_group_id` (İstanbul günü; varsayılan son 7 gün; gelecek / ters aralık `INVALID_FILTER`, 92 günden uzun `PERIOD_TOO_LONG`). Tek transaction'da dört okuma sorgusu; komut, audit, tablo yok.
- Üretim → OEE: firma kartları (OEE, üç oran, duruş kaybı), uyarılar (boş saat performansta, föy süresi eksik adet, kayıt günü), günlük eğilim çizgisi (artı imleç + ipucu, tablo görünümü), grup ve tezgâh tabloları.

## Bilinen sınırlar
- Adet kaydın girildiği güne yazılır (gece üretilip sabah girilen adet sabaha düşer).
- Föy süresi olmayan adımın adedi performansa girmez.
- Pasife alınmış tezgâh geçmiş dönemlerde de raporda görünmez.

## Testler
Birim `tests/unit/oee.test.js` (süzgeç, örnek gün, gece yarısını aşan duruş, şimdiye kırpma, sonradan tanımlanan tezgâh, föysüz adet, %100 üstü performans, grup / firma toplamı, izin). Entegrasyon: `tests/integration/downtime.test.js` içinde OEE adımı (izin, süzgeçler, pasif tezgâh, ayarın tezgâhına yazılan adet, duruş dakikalarının kayıtlarla eşleşmesi, toplamlar, grup süzgeci, audit yok).
