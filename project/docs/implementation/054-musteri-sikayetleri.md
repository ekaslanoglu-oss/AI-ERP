# Adım 54 — Müşteri şikâyetleri (K-142, 26 Aralık 2026; AS9100 9.1.2, 8.2.1)

Kullanıcı beş öneriyi "şimdilik" kabul etti: kayıt (müşteri, tarih, nasıl geldi; sevkiyat / parça isteğe bağlı), sorumlu ve cevap günü (7 gün, ayarlanabilir), haklı / haklı değil kararı, isteğe bağlı DÖF (aynı konuda ikinci şikâyette öneri), müşteriye verilen cevabın yazılması.

- Ekran: Kalite → Müşteri şikâyetleri. Migration `20261226000500-customer-complaints`: `quality.customer_complaints` (`SKY-YYYY-NNNN`), `quality.corrective_actions.customer_complaint_id`.
- Kayıt: sevkiyat seçilirse o müşterinin sevk edilmiş sevkiyatı olmalı, parça ondan gelir. Sorumlu, `quality.complaints.read` izni olan etkin kullanıcıdır.
- Karar, yapılan, cevap ve kapanış: şikâyetin sorumlusu ya da `quality.complaints.manage` izni olan. Kayıt, düzeltme ve iptal yalnız `manage`.
- Kapanış: karar + müşteriye verilen cevap; haklıysa ne yapıldığı da zorunlu (DB kısıtı da var). Kapanana kadar karar değiştirilebilir. DÖF'ü olan şikâyet "haklı değil" yapılamaz ve iptal edilemez.
- DÖF: yalnız haklı şikâyetten, iptal edilmemiş tek DÖF. D2 şikâyetin metniyle başlar.
- Tekrar: aynı müşteri + aynı konu, iptal edilmemiş önceki şikâyet. "Diğer" konusu eşleştirilmez.
- Zil: cevap yazılmamışsa son güne `complaint_due_days` (3) gün kala ve geçince; sorumlu + yöneten. Yeni kayıtta önerilen süre `complaint_response_days` (7).
- Ayrıca: Kalite ana ekranı, genel arama, YGG "müşteri memnuniyeti" rakamları.

Varsayımlar: konu listesi (8 seçenek); cevap yazılmadan kapanmaması; uyarının 3 gün önce çıkması; tekrar için süre sınırı olmaması. E-posta gönderilmez.
Yapılmadı: müşteri puanı / anketi (9.1.2'nin kalan kısmı), şikâyete dosya ekleme.
Testler: `tests/integration/complaints.test.js`.
