# Adım 49 — Adım atlama (K-136, 25 Aralık 2026)

- Tablo `production.operation_skip_requests` (bekliyor → onaylandı / reddedildi / geri alındı); `work_order_operations.skipped`.
- Atölye: `POST /production/shop-floor/operations/:id/actions/request-skip`, `/shop-floor/skip-requests/:id/actions/withdraw` (PIN).
- Ofis: `GET /production/skip-requests`, `POST /production/skip-requests/:id/actions/decide`. Kararı iş emrinin proje yöneticisi (personel kaydına bağlı hesap) veya `production.operations.approve-skip` izni verir; `NOT_PROJECT_MANAGER` 403. Proje yöneticisinin iş emri okuma izni olmalı.
- Zil: hesabı olan proje yöneticisi seçiliyse yalnız ona; yoksa onay izni olanlara. Tıklayınca iş emri açılır.
- Adet akışı (`computeFlow`): atlanan adım yok sayılır, önceki sağlam adet sonraki adıma geçer. İlk ürünlerin katılacağı adım atlanırsa sonraki seri adımda katılırlar.
- Bekleyen istek varken adım başlamaz, dış prosese gönderilmez, işlem sırası değiştirilemez. Onayda koşullar yeniden denetlenir.
- İlk talaşlı adım atlansa da malzeme çıkışı denetimi sıradaki talaşlı adımda yapılır. Yalnız atlanan adımı olan iş emri iptal edilebilir.
- Atlanamaz: kontrol, ilk ürün ve sevkiyat adımları; tek üretim adımı; satın alma siparişi bağlı adım.
- İş emri kapağına ve FRM-10'a Proje yöneticisi geri kondu (18 Kasım'da kaldırılmıştı; değerler duruyordu).

Testler: `tests/integration/operation-skips.test.js`, `tests/unit/shop-floor.test.js`.
