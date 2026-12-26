# Adım 53 — Eğitim kayıtları (K-140, 26 Aralık 2026; AS9100 7.2, 7.3)

Kullanıcı dört öneriyi kabul etti: eğitim açılır ve katılanlar listeden seçilir; tekrar isteğe bağlıdır ve yaklaşınca zilde görünür; 30 gün sonra "etkili / etkili değil" zorunludur, etkili değilse yeniden planlanır; eksik eğitim tablette yalnız uyarıdır.

- Ekran: Kalite → Eğitimler (Eğitim listesi, Kişi durumu, Konular). Migration `20261226000300-trainings`: `system.training_topics`, `system.trainings` (`EGT-YYYY-NNNN`), `system.training_participants`.
- Konu: tür, tekrar süresi (ay, isteğe bağlı), "herkes almalı". Farkındalık (7.3: kalite politikası, ürün güvenliği, etik) "herkes almalı" konudur.
- Eğitim: planlandı → yapıldı (gün + kim katıldı) → değerlendirildi. Katılım, değerlendirilmediyse gerekçeyle geri alınır; planlanan eğitim gerekçeyle iptal edilir. Kayıt silinmez.
- Değerlendirme: eğitim günü + `training_evaluation_days` (30) dolmadan yapılamaz. Eğitimin sorumlusu (hesabı bağlıysa) ya da `users.trainings.manage` izni olan yapar. "Etkili değil" neden ve yeni gün ister; yalnız o kişilerle yeni eğitim kendiliğinden açılır.
- Kişi durumu son eğitime göredir: etkili olmadı → süresi geçti → yaklaşıyor (`training_due_days`, 30) → tamam; "herkes almalı" konuyu almayan: almadı. Pasif personel ve pasif konu sayılmaz.
- Zil: değerlendirme ve günü geçen plan (sorumlu + yöneten); tekrar yaklaşan / geçen ve zorunlu eğitimi almayanlar (yöneten; konu başına tek uyarı, ileri güne planlananlar sayılmaz).
- Tablet: kişi seçilince eksik, süresi geçen veya etkili olmayan eğitimleri yazar; iş durmaz.
- İzinler: `users.trainings.read`, `users.trainings.manage`. Uçlar `/api/v1/users/trainings` altında.

## Eğitimin belgesi (K-141, aynı gün)

Kullanıcı sordu: "eğitim aldığına dair belge olmak zorunda değil mi?" 7.2 yeterliliğin kanıtını saklamayı ister. Migration `20261226000400-training-documents`.

- Eğitim açılırken iç / dış seçilir (`delivery`; önceki kayıtlar iç).
- İç: **Katılım formu yazdır** (konu, gün, eğitmen, kişiler, imza alanları; form kodu yok). İmzalı kâğıdın yeri `document_place`.
- Dış: katılan her kişi için sertifika no + yeri (birlikte), isteğe bağlı geçerlilik. Kişi durumunda konunun tekrar süresi ile sertifika bitişinden erken olanı geçerlidir.
- Belgesi yazılmamış yapılmış eğitim "belge eksik" görünür ve süzülür; iş durmaz, zil uyarmaz. Belge değerlendirmeden sonra da düzeltilebilir; denetim kaydı eskisini tutar. Katılım geri alınınca belge bilgisi silinir.
- Uç: `POST /users/trainings/:id/actions/documents` (`users.trainings.manage`).

Varsayımlar: konu listesi ve "herkes almalı" işareti; değerlendirmenin kişi kişi yapılması; süre dolmadan değerlendirilememesi. Yapılmadı: taranmış belgenin yüklenmesi (yerel sunucuya geçince); görevi değişen kişide tekrarın kişi bazında kapatılması; yetkinlik kaydıyla otomatik bağ.
Testler: `tests/integration/trainings.test.js`.
